import SwiftUI

private struct TeamSpace: Decodable, Identifiable {
    let id: String
    let name: String
    let role: String
    let kind: String?
}
private struct TeamMember: Decodable, Identifiable {
    let id: String
    let email: String
    let role: String
    let position: String
    let season: String
    let squad: String
    let groups: [String]
}

struct TeamNotebook: View {
    @ObservedObject var store: Notebook
    @State private var teams: [TeamSpace] = []
    @State private var offers: [TeamSpace] = []
    @State private var members: [TeamMember] = []
    @State private var selected = ""
    @State private var name = ""
    @State private var email = ""
    @State private var role = "player"
    @State private var transfer: TeamMember?
    private var team: TeamSpace? { teams.first { $0.id == selected } }
    private var roster: String { "workspaces/" + selected + "/roster" }

    var body: some View {
        Form {
            Section("Team invitations") {
                if offers.isEmpty { Text("No pending invitations.") }
                ForEach(offers) { offer in
                    Button("Join " + offer.name + " · " + offer.role) {
                        change("team-offers/" + offer.id + "/accept", [:])
                    }
                }
            }
            Section("Your teams") {
                TextField("New team name", text: $name)
                Button("Create team") { change("workspaces", ["operationId":UUID().uuidString,"name":name]) }
                    .disabled(name.trimmingCharacters(in:.whitespaces).isEmpty)
                if !teams.isEmpty {
                    Picker("Team", selection: $selected) {
                        ForEach(teams) { Text($0.name).tag($0.id) }
                    }
                }
            }
            if let team {
                Section("Roster · " + team.name) {
                    ForEach(members) { member in
                        VStack(alignment:.leading) {
                            Text(member.email)
                            Text(([member.role,member.season,member.squad,member.position]+member.groups)
                                .filter { !$0.isEmpty }.joined(separator:" · ")).font(.caption)
                            if team.role == "manager", member.id != store.grant?.accountId {
                                Menu("Manage member") {
                                    Button("Transfer management") { transfer = member }
                                    Button("Remove member",role:.destructive) { change(roster,["action":"remove","memberId":member.id]) }
                                }
                            }
                        }
                    }
                    if team.role != "manager" { Button("Leave team",role:.destructive) { change(roster,["action":"leave"]) } }
                }
                if team.role == "manager" {
                    Section("Invite a teammate") {
                        TextField("Account email", text:$email).textInputAutocapitalization(.never).keyboardType(.emailAddress)
                        Picker("Role",selection:$role) { Text("Player").tag("player"); Text("Coach").tag("coach") }
                        Button("Send team invitation") { change(roster,["action":"invite","email":email,"role":role]) }.disabled(email.isEmpty)
                    }
                }
            }
            if !store.message.isEmpty { Text(store.message) }
        }
        .navigationTitle("Teams").disabled(store.busy)
        .task { do { try await refresh() } catch { store.message=error.localizedDescription } }
        .task(id:selected) { do { try await loadRoster() } catch { store.message=error.localizedDescription } }
        .alert("Transfer team management?",isPresented:Binding(get:{transfer != nil},set:{if !$0 {transfer=nil}}),presenting:transfer) { member in
            Button("Transfer",role:.destructive) { change(roster,["action":"transfer","memberId":member.id]) }
            Button("Cancel",role:.cancel) {}
        } message: { member in Text(member.email + " will manage this team.") }
    }
    private func loadRoster() async throws {
        members = []
        let id = selected
        guard !id.isEmpty else {return}
        let result = try await store.read("workspaces/" + id + "/roster",as:[TeamMember].self)
        if id == selected { members=result }
    }
    private func refresh() async throws {
        offers=try await store.read("team-offers",as:[TeamSpace].self)
        teams=try await store.read("workspaces",as:[TeamSpace].self).filter { $0.kind == "team" }
        if !teams.contains(where:{ $0.id == selected }) { selected=teams.first?.id ?? "" }
        try await loadRoster()
    }
    private func change(_ path:String,_ input:[String:Any]) {
        store.perform { try await store.send(path,input); name=""; email=""; try await refresh() }
    }
}
