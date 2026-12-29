import SwiftUI
import AVKit
import UniformTypeIdentifiers

@main
struct BlindsideApp: App {
    @UIApplicationDelegateAdaptor(NativePush.self) private var nativePush
    var body: some Scene {
        WindowGroup(id:"notebook") { NotebookView().preferredColorScheme(.dark) }
    }
}

struct NotebookView: View {
    @StateObject private var store = Notebook()
    @State private var address = ""
    @State private var code = ""
    @State private var consent = false
    @State private var choosingFile = false
    @State private var recording = false
    @Environment(\.openWindow) private var openWindow
    @State private var restoredLibrary = false
    @Environment(\.horizontalSizeClass) private var width

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    if store.grant == nil {
                        login.frame(maxWidth: 400).frame(maxWidth: .infinity)
                    } else if width == .regular {
                        HStack(alignment: .top, spacing: 32) {
                            library.frame(maxWidth: 360)
                            Divider()
                            if let selected = store.selected { detail(selected) }
                        }
                    } else if let selected = store.selected {
                        Button("Back to sessions") { store.clearPlayback(); store.selected = nil }
                        detail(selected)
                    } else { library }
                    if !store.message.isEmpty { Text(store.message).accessibilityLabel(store.message) }
                    if store.busy { ProgressView("Working") }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(24)
            }
            .background(Color.black)
            .navigationTitle("Blindside")
            .disabled(store.busy)
            .onAppear {
                guard !restoredLibrary else { return }
                restoredLibrary = true
                if store.grant != nil { store.perform { try await store.refresh() } }
            }
            .onChange(of: store.selected?.id) { _,_ in consent = false }
            .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.movie, .mpeg4Movie, UTType(filenameExtension: "webm") ?? .movie]) { result in
                switch result {
                case .success(let url): store.perform { try await store.upload(url) }
                case .failure(let error): store.message = error.localizedDescription
                }
            }
            .fileDialogDefaultDirectory(URL.documentsDirectory)
        }
        .tint(Color(red: 0.71, green: 0.65, blue: 1))
    }

    @ViewBuilder private var login: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Your football notebook").font(.largeTitle.weight(.semibold))
            if store.challenge.isEmpty {
                TextField("Email address", text: $address).textContentType(.emailAddress)
                    .keyboardType(.emailAddress).textInputAutocapitalization(.never).textFieldStyle(.roundedBorder)
                Button("Get sign-in code") { store.perform { try await store.startLogin(address) } }.buttonStyle(.borderedProminent).tint(Color(red: 0.38, green: 0.26, blue: 1)).foregroundStyle(.white)
            } else {
                TextField("Sign-in code", text: $code).textContentType(.oneTimeCode).textFieldStyle(.roundedBorder)
                Button("Open my sessions") {
                    store.perform { try await store.confirm(code,label:UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"); code="" }
                }.buttonStyle(.borderedProminent).tint(Color(red: 0.38, green: 0.26, blue: 1)).foregroundStyle(.white)
                Button("Use another address") { store.challenge = ""; code = "" }
            }
        }
        .padding(.vertical, 32)
    }

    private var library: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(store.email).foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 0) {
                NavigationLink(destination: TrainingView(store:store)) { Label("Decisions and field practice", systemImage: "play.rectangle") }
                Divider()
                NavigationLink(destination: TeamNotebook(store:store)) { Label("Teams and invitations", systemImage: "person.2") }
                Divider()
                NavigationLink(destination: TrainingSchedule(store:store)) { Label("Schedule and inbox", systemImage: "calendar") }
                Divider()
                NavigationLink(destination: OfflinePractice(store:store)) { Label("Offline rehearsals", systemImage: "arrow.down.circle") }
            }
            .buttonStyle(NotebookRowStyle())
            .padding(.horizontal, 16)
            .background(Color(white: 0.08), in: RoundedRectangle(cornerRadius: 16))
            if width == .regular { Button("Open another notebook window") { openWindow(id:"notebook") } }
            Text("Your sessions").font(.title.bold())
            TextField("Session title",text:Binding(get:{store.pendingTitle},set:{store.updateTitle($0)})).textFieldStyle(.roundedBorder)
            Button("Create session") { store.perform { try await store.create() } }
                .buttonStyle(.borderedProminent).tint(Color(red: 0.38, green: 0.26, blue: 1)).foregroundStyle(.white).disabled(store.pendingTitle.trimmingCharacters(in:.whitespaces).isEmpty)
            ForEach(store.sessions) { session in
                Button(session.draft.title) { store.perform { try await store.open(session.id) } }
            }
            Button("Refresh library") { store.perform { try await store.refresh() } }
            Button("Sign out") { store.perform { try await store.signOut() } }
        }
    }

    private func detail(_ session: SessionRecord) -> some View {
        VStack(alignment:.leading,spacing:18) {
            Text(session.draft.title).font(.title.bold())
            Text(session.draft.schedule.localDate + " · Private session").foregroundStyle(.secondary)
            if let player = store.player {
                VideoPlayer(player:player).aspectRatio(16/9,contentMode:.fit)
                Button("Mark this moment") { store.perform { try await store.mark() } }
            }
            ForEach(Array((session.sources ?? []).enumerated()), id: \.element.id) { index, source in
                Button("Open recording " + String(index + 1)) { store.perform { try await store.play(source.id) } }
            }
            ForEach(session.draft.playbackNotes ?? [],id: \.id) { note in
                Text(note.text + " · " + String(format:"%.2f s",Double(note.playbackUs)/1_000_000))
            }
            if !(session.sources ?? []).isEmpty { NavigationLink("Author a decision") { DecisionAuthor(store:store,session:session) } }
            Toggle("I have permission to store and review this footage privately.",isOn:$consent)
            Button("Import from Files") { choosingFile = true }.buttonStyle(.borderedProminent).tint(Color(red: 0.38, green: 0.26, blue: 1)).foregroundStyle(.white).disabled(!consent)
            if UIImagePickerController.isSourceTypeAvailable(.camera) {
                Button("Record training video") { recording=true }.disabled(!consent)
                    .fullScreenCover(isPresented:$recording) { CaptureMovie { url in
                        if let url {
                            do { try store.keepCapture(url,for:session.id); store.perform { try await store.resumeCaptures(session.id) } }
                            catch { store.message=error.localizedDescription }
                        }
                        recording=false
                    } }
            }
            Button("Resume saved recordings") { store.perform { try await store.resumeCaptures(session.id) } }.disabled(!consent)
            Button("Check camera access") {
                store.perform {
                    let allowed = await AVCaptureDevice.requestAccess(for:.video)
                    store.message = allowed ? "Camera access is available." : "You can still import your clip from Files."
                }
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
}

private struct NotebookRowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack {
            configuration.label
            Spacer()
            Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
        .opacity(configuration.isPressed ? 0.65 : 1)
    }
}
