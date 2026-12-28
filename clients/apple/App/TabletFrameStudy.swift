import SwiftUI
import AVKit
import PencilKit

private struct NativeInk: Codable {
    let drawing: Data
    let width: Double
    let height: Double
    let ids: [String]
    let revisions: [String:Int]?
}
private struct FrameLayer: Decodable, Identifiable {
    let id: String
    let angle: String
    let timeMs: Int
    let note: String
    let revision: Int
}
private struct InkSurface: UIViewRepresentable {
    let canvas: PKCanvasView
    let finger: Bool
    let updated: () -> Void
    final class Delegate: NSObject, PKCanvasViewDelegate {
        var changed: () -> Void
        init(_ changed:@escaping () -> Void){self.changed=changed}
        func canvasViewDrawingDidChange(_ canvasView:PKCanvasView){changed()}
    }
    func makeCoordinator()->Delegate { Delegate(updated) }
    func makeUIView(context:Context)->PKCanvasView {
        canvas.delegate=context.coordinator;canvas.backgroundColor = .clear;canvas.isOpaque=false
        canvas.tool=PKInkingTool(.pen,color:.systemYellow,width:4)
        canvas.isScrollEnabled=false;return canvas
    }
    func updateUIView(_ view:PKCanvasView,context:Context){
        context.coordinator.changed=updated
        view.drawingPolicy=finger ? .anyInput : .pencilOnly
    }
}

struct TabletFrameStudy: View {
    @ObservedObject var store: Notebook
    let lesson: DecisionDetail
    let angle: String
    @State private var canvas=PKCanvasView()
    @State private var image: UIImage?
    @State private var restored: NativeInk?
    @State private var ids: [String]=[]
    @State private var revisions: [String:Int]=[:]
    @State private var layers: [FrameLayer]=[]
    @State private var timeMs=0
    @State private var caption=""
    @State private var finger=false
    @State private var presenting=false
    @Environment(\.scenePhase) private var scene

    var body: some View {
        VStack(alignment:.leading,spacing:12) {
            Text("Frame study").font(.title2.bold())
            Button("Freeze frame for Pencil") { store.perform { try await freeze() } }
            if let image {
                ZStack {
                    Image(uiImage:image).resizable()
                    InkSurface(canvas:canvas,finger:finger,updated:saveDraft)
                }.aspectRatio(image.size.width / image.size.height,contentMode:.fit)
                .onGeometryChange(for:CGSize.self) { $0.size } action: { size in
                    if let original=restored,size.width>0,size.height>0,
                       let drawing=try? PKDrawing(data:original.drawing){
                        restored=nil
                        canvas.drawing=drawing.transformed(using:CGAffineTransform(scaleX:size.width/original.width,y:size.height/original.height))
                    }
                }
                Toggle("Allow finger drawing",isOn:$finger)
                HStack {
                    Button("Pen") { canvas.tool=PKInkingTool(.pen,color:.systemYellow,width:4) }
                    Button("Lasso") { canvas.tool=PKLassoTool() }
                    Button("Undo") { canvas.undoManager?.undo() }.keyboardShortcut("z")
                }
                TextField("Drawing description",text:$caption)
                Button("Save frame drawing") { store.perform { try await saveLayers() } }
                Button("Save strokes as separate copies") { store.perform { ids=[]; revisions=[:]; try await saveLayers() } }
            }
            ForEach(layers.filter { $0.angle == camera }) { l in
                Button(String(format:"%.2f s",Double(l.timeMs)/1000) + " · " + l.note) { store.perform {
                    guard let player=store.player else {return}
                    await player.seek(to:CMTime(value:Int64(l.timeMs),timescale:1000),toleranceBefore:.zero,toleranceAfter:.zero)
                    caption=l.note;try await freeze()
                }}
            }
            Button("Present permitted film") { presenting=true }
        }.task(id:angle) { image=nil; await reload() }
         .onChange(of:scene) { _,s in if s != .active { saveDraft(); presenting=false;store.player?.pause() } }
         .fullScreenCover(isPresented:$presenting) {
             ZStack(alignment:.topTrailing){
                 Color.black.ignoresSafeArea()
                 if let player=store.player { VideoPlayer(player:player).accessibilityLabel("Audience film") }
                 Button("End presentation"){presenting=false}.padding().buttonStyle(.borderedProminent)
             }
         }
    }
    private var camera:String { angle == "opposite" ? "B" : "A" }
    private func journal() throws -> URL { try store.draftURL("ink-"+lesson.id+"-"+camera+"-"+String(timeMs)) }
    private func reload() async {
        do { layers=try await store.read("lessons/"+lesson.id+"/drawings",as:[FrameLayer].self) }
        catch { store.message=error.localizedDescription }
    }
    private func freeze() async throws {
        guard let player=store.player,let asset=player.currentItem?.asset else {return}
        player.pause()
        let generator=AVAssetImageGenerator(asset:asset)
        generator.appliesPreferredTrackTransform=true;generator.requestedTimeToleranceAfter = .zero;generator.requestedTimeToleranceBefore = .zero
        let frame=try await generator.image(at:player.currentTime())
        let stamp=Int((frame.actualTime.seconds*1000).rounded())
        saveDraft();image=nil;timeMs=max(0,stamp);ids=[];revisions=[:];canvas=PKCanvasView()
        if let data=try? Data(contentsOf:journal()),let ink=try? JSONDecoder().decode(NativeInk.self,from:data){
            restored=ink;ids=ink.ids;revisions=ink.revisions ?? [:]
        }else{restored=nil}
        image=UIImage(cgImage:frame.image)
    }
    private func saveDraft(){
        guard image != nil,restored == nil,canvas.bounds.width>0,canvas.bounds.height>0 else{return}
        let ink=NativeInk(drawing:canvas.drawing.dataRepresentation(),width:canvas.bounds.width,height:canvas.bounds.height,ids:ids,revisions:revisions)
        do{try JSONEncoder().encode(ink).write(to:journal(),options:[.atomic,.completeFileProtection])}catch{store.message=error.localizedDescription}
    }
    private func saveLayers() async throws {
        let bounds=canvas.bounds
        guard bounds.width>0,bounds.height>0 else{return}
        let strokes=canvas.drawing.strokes
        while ids.count<strokes.count { ids.append(UUID().uuidString) }
        saveDraft()
        for (index,stroke) in strokes.enumerated() {
            let path=stroke.path
            guard path.count>=2 else{continue}
            let count=min(512,path.count)
            let points=(0..<count).map { at -> [Double] in
                let p=path[at*(path.count-1)/(count-1)].location.applying(stroke.transform)
                return [min(1,max(0,p.x/bounds.width)),min(1,max(0,p.y/bounds.height))]
            }
            let key=ids[index]
            let input:[String:Any]=["id":key,"angle":camera,"timeMs":timeMs,"points":points,"note":caption,"revision":revisions[key] ?? 0]
            let result=try await store.bytes("lessons/"+lesson.id+"/drawings","POST",JSONSerialization.data(withJSONObject:input))
            layers=try JSONDecoder().decode([FrameLayer].self,from:result)
            revisions[key]=layers.first(where:{ $0.id.caseInsensitiveCompare(key) == .orderedSame })?.revision
            saveDraft()
        }
        await reload();store.message="Frame drawing saved."
    }
}
