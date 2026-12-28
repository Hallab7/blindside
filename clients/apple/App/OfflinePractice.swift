import SwiftUI
import AVKit

private struct PortableLesson: Codable, Identifiable {
    let id: String
    let owner: String
    let question: String
    let outcome: String
    var reflection: String
    let expires: Double
    let approach: Data
    let reveal: Data
    var pending: OfflineEdit?
}
private struct OfflineEdit: Codable {
    let operationId: String
    let original: String
    let edited: String
}
struct OfflinePractice: View {
    @ObservedObject var store: Notebook
    var download: String? = nil
    @State private var packs: [PortableLesson]=[]
    @State private var selection: String?
    @State private var note=""
    @State private var message=""
    @Environment(\.scenePhase) private var scene

    var body: some View {
        List {
            if let download {
                Button("Download personal rehearsal") { store.perform {
                    let pack=try await store.read("lessons/"+download+"/pack",as:PortableLesson.self)
                    guard pack.owner==store.grant?.accountId else {throw ServiceFailure.expired}
                    if packs.first(where:{$0.id==pack.id})?.pending != nil {throw ServiceFailure.conflict}
                    try persist(pack);try refresh();message="Rehearsal downloaded."
                }}
            }
            if packs.isEmpty { Text("No offline rehearsals on this device.") }
            ForEach(packs) { pack in
                VStack(alignment:.leading,spacing:10) {
                    Text(pack.question).font(.headline)
                    Text("Expires " + Date(timeIntervalSince1970:pack.expires/1000).formatted())
                    Button("Play approach"){play(pack,reveal:false)}
                    Button("Review outcome"){play(pack,reveal:true)}
                    if selection==pack.id {
                        if let player=store.player {VideoPlayer(player:player).aspectRatio(16/9,contentMode:.fit)}
                        Text(pack.outcome)
                        TextField("Rehearsal reflection",text:$note,axis:.vertical)
                        Button("Keep on device"){do{
                            var changed=pack;changed.pending=OfflineEdit(operationId:UUID().uuidString,original:pack.reflection,edited:note)
                            try persist(changed);try refresh();message="Saved on device."
                        }catch{message=error.localizedDescription}}.disabled(note.isEmpty || note.count>2400)
                    }
                    if let pending=pack.pending {
                        Text("Pending reflection").font(.caption)
                        Button("Sync reflection"){store.perform{
                            do{
                                try await store.send("lessons/"+pack.id+"/sync-reflection",["operationId":pending.operationId,"original":pending.original,"edited":pending.edited])
                                var changed=pack;changed.reflection=pending.edited;changed.pending=nil
                                try persist(changed);try refresh();message="Reflection synced."
                            }catch ServiceFailure.conflict {
                                let latest=try await store.read("lessons/"+pack.id,as:DecisionDetail.self)
                                var changed=pack;changed.reflection=latest.reflection ?? "";try persist(changed);try refresh()
                                message="Another device saved: "+changed.reflection+". Edit and keep your local note to merge."
                            }
                        }}
                    }else{
                        Button("Remove downloaded copy",role:.destructive){do{
                            if selection==pack.id {store.clearPlayback();selection=nil}
                            try FileManager.default.removeItem(at:url(pack.id));try refresh()
                        }catch{message=error.localizedDescription}}
                    }
                }
            }
            if !message.isEmpty {Text(message)}
            if !store.message.isEmpty {Text(store.message)}
        }.navigationTitle("Offline rehearsal")
         .onAppear{do{try refresh()}catch{message=error.localizedDescription}}
         .onDisappear{store.clearPlayback()}
         .onChange(of:scene){_,value in if value == .active {do{try refresh()}catch{message=error.localizedDescription}} else {store.clearPlayback()}}
         .task {while !Task.isCancelled {try? await Task.sleep(for:.seconds(5));if !Task.isCancelled{pruneVisible()}}}
    }
    private func directory() throws -> URL {
        let folder=try store.draftURL("offline")
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.protectionKey:FileProtectionType.complete])
        return folder
    }
    private func url(_ id:String)throws->URL {try directory().appendingPathComponent(id+".json")}
    private func persist(_ pack:PortableLesson)throws{
        guard pack.owner==store.grant?.accountId && pack.expires>Date().timeIntervalSince1970*1000 else{throw ServiceFailure.expired}
        try JSONEncoder().encode(pack).write(to:url(pack.id),options:[.atomic,.completeFileProtection])
    }
    private func refresh()throws{
        let files=try FileManager.default.contentsOfDirectory(at:directory(),includingPropertiesForKeys:nil)
        var current:[PortableLesson]=[]
        for file in files where file.pathExtension=="json"{
            let pack=try JSONDecoder().decode(PortableLesson.self,from:Data(contentsOf:file))
            if pack.owner==store.grant?.accountId && pack.expires>Date().timeIntervalSince1970*1000{current.append(pack)}
            else{try FileManager.default.removeItem(at:file)}
        }
        packs=current.sorted{$0.question<$1.question}
        if let selection,!packs.contains(where:{$0.id==selection}){store.clearPlayback();self.selection=nil;note=""}
    }
    private func pruneVisible(){
        if packs.contains(where:{$0.expires<=Date().timeIntervalSince1970*1000}){do{try refresh()}catch{store.clearPlayback();message=error.localizedDescription}}
    }
    private func play(_ pack:PortableLesson,reveal:Bool){
        guard pack.expires>Date().timeIntervalSince1970*1000,pack.owner==store.grant?.accountId else{pruneVisible();return}
        do{
            store.clearPlayback()
            let file=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".mp4")
            try (reveal ? pack.reveal : pack.approach).write(to:file,options:[.atomic,.completeFileProtection])
            store.setDecisionMovie(file);selection=pack.id;note=pack.pending?.edited ?? pack.reflection
        }catch{message=error.localizedDescription}
    }
}
