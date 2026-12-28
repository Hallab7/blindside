import SwiftUI

struct DecisionAuthor: View {
    @ObservedObject var store: Notebook
    let session: SessionRecord
    @State private var source = ""
    @State private var question = ""
    @State private var first = ""
    @State private var second = ""
    @State private var result = ""
    @State private var start = 0.0
    @State private var cut = 2.0
    @State private var end = 4.0
    @State private var checked = false
    @State private var operation = UUID().uuidString

    var body: some View {
        Form {
            Section("Approach") {
                Picker("Recording",selection:$source) {
                    ForEach(Array((session.sources ?? []).enumerated()),id:\.element.id) { index,s in Text("Recording \(index+1)").tag(s.id) }
                }
                TextField("Decision question",text:$question)
                TextField("First choice",text:$first)
                TextField("Second choice",text:$second)
            }
            Section("Source time in seconds") {
                number("Start",value:$start)
                number("Freeze",value:$cut)
                number("End",value:$end)
            }
            Section("Reveal") {
                TextField("What happened next?",text:$result,axis:.vertical)
                Toggle("I checked the approach for outcome clues",isOn:$checked)
            }
            Button("Publish decision") { store.perform {
                try await store.send("lessons",["id":operation,"sourceId":source,"question":question,"options":[first,second],"outcome":result,
                    "startMs":Int((start*1000).rounded()),"cutMs":Int((cut*1000).rounded()),"endMs":Int((end*1000).rounded()),"reviewedPrompt":checked])
                store.message="Decision published."; operation=UUID().uuidString; question="";checked=false
            }}.disabled(!checked || question.isEmpty || first.isEmpty || second.isEmpty || result.isEmpty || !(start >= 0 && start < cut && cut < end && end <= 10800))
            Text(store.message)
        }.navigationTitle("Author a decision").disabled(store.busy)
         .onAppear { source=session.sources?.first?.id ?? "" }
    }
    private func number(_ label:String,value:Binding<Double>) -> some View {
        HStack { Text(label);Spacer();TextField(label,value:value,format:.number).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
    }
}

extension Notebook {
    func keepCapture(_ url:URL,for session:String) throws {
        let folder=try draftURL("capture-" + session)
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.protectionKey:FileProtectionType.complete])
        let target=folder.appendingPathComponent(UUID().uuidString + ".mov")
        try FileManager.default.copyItem(at:url,to:target)
    }
    func resumeCaptures(_ session:String) async throws {
        guard selected?.id == session else { throw ServiceFailure.conflict }
        let folder=try draftURL("capture-" + session)
        guard FileManager.default.fileExists(atPath:folder.path) else { message="No saved recordings.";return }
        for url in try FileManager.default.contentsOfDirectory(at:folder,includingPropertiesForKeys:nil).sorted(by:{$0.path < $1.path}) {
            try await upload(url)
            try FileManager.default.removeItem(at:url)
        }
        message="Saved recordings uploaded."
    }
}
