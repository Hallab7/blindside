import SwiftUI
import AVKit
import CryptoKit

private struct PlaybackCheckpoint: Decodable {
    let revision: Int
    let phase: String
    let positionMs: Int
}

struct DecisionRow: Decodable, Identifiable {
    let id: String
    let question: String
    let author: Bool
    let attemptId: String?
}
struct DecisionDetail: Decodable, Identifiable {
    struct Answer: Decodable { let choice: String; let reason: String; let confidence: Int }
    let id: String
    let question: String
    let options: [String]
    let outcome: String?
    let response: Answer?
    let reflection: String?
    let author: Bool
    let paired: Bool
}
struct FieldCue: Decodable, Identifiable {
    let id: String
    let instruction: String
    let exercise: String
    let retired: Bool
}
private struct PracticeHome: Decodable { let cues: [FieldCue] }

extension Notebook {
    func read<Value: Decodable>(_ path: String, as type: Value.Type) async throws -> Value {
        try JSONDecoder().decode(type, from: await bytes(path))
    }
    func send(_ path: String, _ input: [String: Any]) async throws {
        _ = try await bytes(path, "POST", JSONSerialization.data(withJSONObject: input))
    }
    func playDecision(_ id: String, phase: String) async throws {
        clearPlayback()
        let data = try await bytes("lessons/" + id + "/" + phase)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        try data.write(to: url, options: [.atomic,.completeFileProtection])
        setDecisionMovie(url)
    }
    func importMatch(_ url: URL, record: SessionRecord, size: Int) async throws {
        struct Transfer: Decodable { let id: String; let partSize: Int }
        struct Part: Decodable { let ordinal: Int; let digest: String }
        struct Status: Decodable { let parts: [Part] }
        let identity = [record.id,url.lastPathComponent,String(size)].joined(separator:"|")
        let key = SHA256.hash(data: Data(identity.utf8)).map { String(format:"%02x",$0) }.joined()
        let journal = try draftURL("upload-" + key)
        let operation = (try? String(contentsOf:journal,encoding:.utf8)) ?? UUID().uuidString
        try Data(operation.utf8).write(to:journal,options:[.atomic,.completeFileProtection])
        let command: [String:Any] = ["sessionId":record.id,"operationId":operation,"name":url.lastPathComponent,"bytes":size,"privateReview":true]
        let transfer = try JSONDecoder().decode(Transfer.self,from: await bytes("uploads","POST",JSONSerialization.data(withJSONObject:command)))
        let path = "uploads/" + transfer.id
        let status = try await read(path,as:Status.self)
        let known = Dictionary(uniqueKeysWithValues:status.parts.map { ($0.ordinal,$0.digest) })
        let file = try FileHandle(forReadingFrom:url)
        defer { try? file.close() }
        var index = 0
        while let chunk = try file.read(upToCount:transfer.partSize), !chunk.isEmpty {
            let hash = SHA256.hash(data:chunk).map { String(format:"%02x",$0) }.joined()
            if let old = known[index], old != hash { throw ServiceFailure.conflict }
            if known[index] == nil {
                _ = try await SessionService().request(path + "/parts/" + String(index), method:"PUT", token:grant?.token,body:chunk,
                    headers:["Content-Type":"application/octet-stream","X-Part-Sha256":hash])
            }
            index += 1
        }
        try await send(path + "/complete",[:])
        try? FileManager.default.removeItem(at:journal)
        try await open(record.id)
    }
}

struct TrainingView: View {
    @ObservedObject var store: Notebook
    @State private var rows: [DecisionRow] = []
    @State private var cues: [FieldCue] = []
    @State private var detail: DecisionDetail?
    @State private var choice = ""
    @State private var reason = ""
    @State private var confidence = 3
    @State private var reflection = ""
    @State private var fieldNote = ""
    @State private var outcome = "tried"
    @State private var newCue = ""
    @State private var operation = UUID().uuidString
    @State private var angle = "reveal"
    @State private var checkpoint: PlaybackCheckpoint?
    @Environment(\.horizontalSizeClass) private var width

    var body: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:18) {
                if let lesson = detail {
                    Button("Back to training") { store.clearPlayback(); detail=nil }
                    Text(lesson.question).font(.title.bold())
                    Text(lesson.outcome == nil ? "Approach" : "Review").font(.caption)
                    if let player = store.player { VideoPlayer(player:player).aspectRatio(16/9,contentMode:.fit) }
                    if let player = store.player, let current = checkpoint {
                        Button("Save position for another device") {
                            store.perform {
                                let seconds = player.currentTime().seconds
                                guard seconds.isFinite else { return }
                                let input: [String:Any] = ["operationId":UUID().uuidString,
                                    "positionMs":Int((min(90,max(0,seconds)) * 1000).rounded()),
                                    "revision":current.revision,"phase":current.phase]
                                let path = "lessons/" + lesson.id + "/checkpoint"
                                try await store.send(path,input)
                                checkpoint = try await store.read(path,as:PlaybackCheckpoint.self)
                                store.message = "Position saved."
                            }
                        }
                    }
                    CoachDiscussion(store:store,lesson:lesson).id(lesson.id)
                    if let answer = lesson.response {
                        Text("First response: " + answer.choice).font(.headline)
                        Text(answer.reason)
                        if let result = lesson.outcome {
                            Text(result)
                            if lesson.paired {
                                Button("Switch camera angle") { store.perform {
                                    angle = angle == "reveal" ? "opposite" : "reveal"
                                    try await store.playDecision(lesson.id,phase:angle)
                                }}
                            }
                            TextField("Private reflection",text:$reflection,axis:.vertical)
                            Button("Save reflection") { store.perform { try await store.send("lessons/" + lesson.id + "/reflection",["text":reflection]); store.message="Reflection saved." } }
                            if lesson.author { NavigationLink("Download personal rehearsal"){OfflinePractice(store:store,download:lesson.id)} }
                            if width == .regular { TabletFrameStudy(store:store,lesson:lesson,angle:angle) }
                        } else {
                            Button("Show me anyway · rehearsal") { store.perform { try await store.send("lessons/" + lesson.id + "/pass",[:]); try await openLesson(lesson.id) } }
                        }
                    } else {
                        Picker("First response",selection:$choice) { ForEach(lesson.options + ["Unsure","Skip"],id:\.self) { Text($0).tag($0) } }
                        Stepper("Confidence \(confidence) of 5",value:$confidence,in:0...5)
                        TextField("What did you see?",text:$reason,axis:.vertical)
                        Button("Commit first response") { store.perform {
                            try await store.send("lessons/" + lesson.id + "/answer",["id":operation,"choice":choice,"reason":reason,"confidence":confidence])
                            try await openLesson(lesson.id)
                        }}.buttonStyle(.borderedProminent)
                    }
                } else {
                    Text("Decisions").font(.title.bold())
                    if rows.isEmpty { Text("Your published and assigned decisions appear here.") }
                    ForEach(rows) { item in Button(item.question) { store.perform { try await openLesson(item.id) } } }
                    Divider()
                    Text("Field practice").font(.title2.bold())
                    ForEach(cues.filter { !$0.retired }) { cue in
                        Text(cue.instruction).font(.headline); Text(cue.exercise)
                        Button("Log field outcome") { store.perform {
                            try await store.send("practice",["action":"log","id":UUID().uuidString,"cueId":cue.id,"status":outcome,"note":fieldNote])
                            fieldNote="";store.message="Field outcome saved."
                        }}
                    }
                    Picker("Field outcome",selection:$outcome) { ForEach(["tried","no opportunity","unsure"],id:\.self){Text($0)} }
                    TextField("Practice note",text:$fieldNote)
                    TextField("New practice cue",text:$newCue)
                    Button("Save cue") { store.perform {
                        try await store.send("practice",["action":"cue","id":UUID().uuidString,"instruction":newCue,"situation":"solo","minutes":5,"reps":5,"dueAt":ISO8601DateFormatter().string(from:Date())])
                        newCue="";try await refresh()
                    }}.disabled(newCue.isEmpty)
                }
                if !store.message.isEmpty { Text(store.message).accessibilityLabel(store.message) }
                if store.busy { ProgressView() }
            }.frame(maxWidth:760,alignment:.leading).padding(20)
        }.navigationTitle("Training").disabled(store.busy)
        .task { do { try await refresh() } catch { store.message=error.localizedDescription } }
        .onDisappear { store.clearPlayback() }
    }
    private func refresh() async throws {
        rows = try await store.read("lessons",as:[DecisionRow].self)
        cues = try await store.read("practice",as:PracticeHome.self).cues
    }
    private func openLesson(_ id: String) async throws {
        store.clearPlayback()
        let current = try await store.read("lessons/" + id,as:DecisionDetail.self)
        detail=current; choice=current.options.first ?? "";reason="";reflection=current.reflection ?? "";angle="reveal";operation=UUID().uuidString
        checkpoint = nil
        if current.outcome != nil || current.response == nil {
            let saved = try await store.read("lessons/" + id + "/checkpoint",as:PlaybackCheckpoint.self)
            try await store.playDecision(id,phase:saved.phase)
            checkpoint = saved
            if saved.positionMs > 0 {
                await store.player?.seek(to: CMTime(value:Int64(saved.positionMs),timescale:1000))
            }
        }
    }
}

struct CaptureMovie: UIViewControllerRepresentable {
    let finished: (URL?) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(finished) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let camera=UIImagePickerController()
        camera.sourceType = .camera; camera.mediaTypes=["public.movie"]; camera.cameraCaptureMode = .video
        camera.videoQuality = .typeMedium; camera.delegate=context.coordinator
        return camera
    }
    func updateUIViewController(_ controller: UIImagePickerController,context: Context) {}
    final class Coordinator: NSObject,UIImagePickerControllerDelegate,UINavigationControllerDelegate {
        let finished: (URL?) -> Void
        init(_ finished: @escaping (URL?) -> Void){self.finished=finished}
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController){finished(nil)}
        func imagePickerController(_ picker: UIImagePickerController,didFinishPickingMediaWithInfo info:[UIImagePickerController.InfoKey:Any]){
            finished(info[.mediaURL] as? URL)
        }
    }
}
