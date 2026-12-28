import SwiftUI

private struct AssignmentPerson: Decodable {
    let id: String?
    let email: String?
    let status: String
    let share: Bool?
    let muted: Bool?
    let response: DecisionDetail.Answer?
    let reflection: String?
}

private struct CoachMessage: Decodable, Identifiable {
    let id: String
    let timeMs: Int
    let body: String
    let resolved: Bool
}

struct CoachDiscussion: View {
    @ObservedObject var store: Notebook
    let lesson: DecisionDetail
    @State private var people: [AssignmentPerson] = []
    @State private var messages: [CoachMessage] = []
    @State private var recipient: String?
    @State private var share = false
    @State private var draft = ""
    @State private var seconds = ""
    private var root: String { "lessons/" + lesson.id }

    var body: some View {
        DisclosureGroup("Assignment and feedback") {
            VStack(alignment: .leading, spacing: 12) {
                if lesson.author {
                    if people.isEmpty { Text("This decision has no assigned players.") }
                    ForEach(people.indices, id: \.self) { index in
                        let person = people[index]
                        Text([person.email, person.status].compactMap { $0 }.joined(separator: " · "))
                        if let answer = person.response, let id = person.id {
                            Text(answer.choice + " · " + answer.reason)
                            if let reflection = person.reflection { Text(reflection) }
                            Button("Open feedback") { store.perform { try await open(id) } }
                        }
                    }
                } else {
                    Text("Assignment · " + (people.first?.status ?? "unopened"))
                    Toggle("Share my response and reflection with the coach", isOn: $share)
                    Button("Accept assignment and save sharing") { respond("accepted") }
                    Button("Decline assignment") { respond("declined") }
                    if people.first?.share == true, lesson.outcome != nil, let id = store.grant?.accountId {
                        Button("Open my feedback") { store.perform { try await open(id) } }
                    }
                }
                if let id = recipient {
                    ForEach(messages) { message in
                        Text(String(format: "%.2f s · %@", Double(message.timeMs) / 1000, message.body))
                        if message.resolved { Text("Resolved").font(.caption) }
                        else { Button("Resolve") { change(id, ["action":"resolve", "id":message.id]) } }
                    }
                    TextField("Recording time in seconds", text: $seconds).keyboardType(.decimalPad)
                    TextField("Feedback message", text: $draft, axis: .vertical)
                    Button("Send reply") {
                        guard let position = Double(seconds), position.isFinite, (0...90000).contains(position) else { return }
                        change(id, ["action":"reply", "id":UUID().uuidString, "body":draft, "timeMs":Int((position * 1000).rounded())])
                    }.disabled(draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty || Double(seconds) == nil)
                    if !lesson.author {
                        Button(people.first?.muted == true ? "Unmute thread" : "Mute thread") {
                            change(id, ["action":"mute", "muted":people.first?.muted != true])
                        }
                    }
                }
            }.padding(.vertical, 8)
        }.task(id: lesson.id) {
            do { try await refresh() } catch { store.message = error.localizedDescription }
        }
    }

    private func refresh() async throws {
        people = try await store.read(root + "/assignment", as: [AssignmentPerson].self)
        share = people.first?.share == true
    }
    private func respond(_ status: String) {
        store.perform {
            try await store.send(root + "/assignment", ["status":status,"share":share])
            recipient = nil; messages = []; draft = ""
            try await refresh()
        }
    }
    private func open(_ id: String) async throws {
        recipient = nil; messages = []; draft = ""; seconds = "0"
        messages = try await store.read(root + "/feedback/" + id, as:[CoachMessage].self)
        recipient = id
    }
    private func change(_ id: String, _ action: [String:Any]) {
        store.perform {
            try await store.send(root + "/feedback/" + id, action)
            try await open(id)
            try await refresh()
        }
    }
}
