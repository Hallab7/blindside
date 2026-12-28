import Foundation
import SwiftUI
import AVFoundation

@MainActor final class Notebook: ObservableObject {
    @Published var grant: DeviceGrant?
    @Published var email = ""
    @Published var challenge = ""
    @Published var sessions: [SessionRecord] = []
    @Published var selected: SessionRecord?
    @Published var pendingTitle = ""
    @Published var message = ""
    @Published var busy = false
    @Published var player: AVPlayer?
    private let service = SessionService()
    private let vault = DeviceVault()
    private var videoFile: URL?
    private var activeSource: String?
    private var pendingUpload: (url: URL, id: String)?

    init() { grant = vault.load() }

    func perform(_ action: @escaping () async throws -> Void) {
        guard !busy else { return }
        busy = true
        message = ""
        Task {
            defer { busy = false }
            do { try await action() }
            catch ServiceFailure.expired { reset(); message = ServiceFailure.expired.localizedDescription }
            catch { message = error.localizedDescription }
        }
    }

    func bytes(_ path: String, _ method: String = "GET", _ body: Data? = nil) async throws -> Data {
        try await service.request(path, method: method, token: grant?.token, body: body)
    }
    func draftURL(_ name: String) throws -> URL {
        guard let grant else { throw ServiceFailure.expired }
        let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(grant.accountId, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(name)
    }
    func updateTitle(_ value: String) {
        pendingTitle = value
        do {
            try Data(value.utf8).write(to: draftURL("title"), options: [.atomic,.completeFileProtection])
        } catch { message = "This draft could not be saved on this device." }
    }
    func startLogin(_ address: String) async throws {
        let data = try await bytes("auth/challenges","POST",JSONEncoder().encode(["email":address]))
        challenge = try JSONDecoder().decode(Challenge.self, from: data).challengeId
    }
    func confirm(_ code: String, label: String) async throws {
        let data = try await bytes("auth/confirm","POST",JSONEncoder().encode(["challengeId":challenge,"code":code,"client":"native","deviceLabel":label]))
        let device = try JSONDecoder().decode(DeviceGrant.self, from:data)
        try vault.save(device)
        grant = device
        challenge = ""
        try await refresh()
    }
    func refresh() async throws {
        email = try JSONDecoder().decode(Account.self, from: await bytes("me")).email
        sessions = try JSONDecoder().decode([SessionRecord].self, from: await bytes("sessions"))
        pendingTitle = (try? String(contentsOf: draftURL("title"), encoding:.utf8)) ?? ""
    }

    func create() async throws {
        let url = try draftURL("create-command")
        let title = pendingTitle.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !title.isEmpty else { return }
        let payload: Data
        if let saved = try? Data(contentsOf:url), let command = try? decodeSessionCommand(saved), command.draft.title == title {
            payload = saved
        } else {
            let clock = DateFormatter()
            clock.locale = Locale(identifier:"en_US_POSIX")
            clock.timeZone = .current
            let now = Date()
            clock.dateFormat = "yyyy-MM-dd"
            let date = clock.string(from:now)
            clock.dateFormat = "HH:mm:ss"
            let schedule = VenueSchedule(localDate:date,localTime:clock.string(from:now),timeZone:TimeZone.current.identifier)
            let draft = SessionDraft(title:title,schedule:schedule,markers:[],playbackNotes:nil)
            payload = try JSONEncoder().encode(CreateSession(schemaVersion:1,operationId:UUID().uuidString,baseRevision:0,draft:draft))
            try payload.write(to:url,options:[.atomic,.completeFileProtection])
        }
        let receipt = try JSONDecoder().decode(Receipt.self,from:await bytes("sessions","POST",payload))
        try FileManager.default.removeItem(at:url)
        updateTitle("")
        try await refresh()
        try await open(receipt.sessionId)
    }

    func open(_ id: String) async throws {
        clearPlayback()
        selected = try JSONDecoder().decode(SessionRecord.self,from:await bytes("sessions/" + id))
    }
    func play(_ source: String) async throws {
        clearPlayback()
        let data = try await bytes("sources/" + source)
        let isMp4 = data.count >= 8 && String(data:data[4..<8],encoding:.ascii) == "ftyp"
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension(isMp4 ? "mp4" : "webm")
        try data.write(to:url,options:[.atomic,.completeFileProtection])
        videoFile = url
        activeSource = source
        player = AVPlayer(url:url)
        if let note = selected?.draft.playbackNotes?.last(where:{$0.sourceId==source}) {
            _ = await player?.seek(to:CMTime(value:note.playbackUs,timescale:1_000_000))
        }
    }
    func mark() async throws {
        guard let record = selected, let source = activeSource, let seconds = player?.currentTime().seconds, seconds.isFinite else { return }
        let note = PlaybackNote(id:UUID().uuidString,sourceId:source,playbackUs:Int64((max(0,seconds)*1_000_000).rounded()),text:"Review this moment")
        let draft = SessionDraft(title:record.draft.title,schedule:record.draft.schedule,markers:record.draft.markers,playbackNotes:(record.draft.playbackNotes ?? []) + [note])
        let command = EditSession(schemaVersion:1,operationId:UUID().uuidString,baseRevision:record.revision,draft:draft)
        _ = try await bytes("sessions/" + record.id,"PATCH",JSONEncoder().encode(command))
        selected = try JSONDecoder().decode(SessionRecord.self,from:await bytes("sessions/" + record.id))
    }
    func upload(_ url: URL) async throws {
        guard let record = selected else { return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let size = try url.resourceValues(forKeys:[.fileSizeKey]).fileSize, size > 0, size <= 20*1024*1024*1024 else { throw ServiceFailure.oversized }
        if size > 32*1024*1024 || url.pathExtension.lowercased() == "mov" { try await importMatch(url,record:record,size:size);return }
        let data = try Data(contentsOf:url,options:.mappedIfSafe)
        guard data.count <= 32*1024*1024 else { throw ServiceFailure.oversized }
        let id = pendingUpload?.url == url ? pendingUpload!.id : UUID().uuidString
        pendingUpload = (url,id)
        let headers = ["Content-Type":url.pathExtension.lowercased()=="webm" ? "video/webm":"video/mp4","Idempotency-Key":id,"X-Footage-Grant":"private-owner"]
        _ = try await service.request("sessions/" + record.id + "/sources",method:"POST",token:grant?.token,body:data,headers:headers)
        pendingUpload = nil
        try await open(record.id)
    }
    func setDecisionMovie(_ url: URL) { videoFile=url; player=AVPlayer(url:url) }
    func clearPlayback() {
        player?.pause(); player = nil
        if let url=videoFile { try? FileManager.default.removeItem(at:url) }
        videoFile=nil;activeSource=nil
    }
    func reset() {
        clearPlayback()
        vault.clear();grant=nil;selected=nil;challenge="";email="";sessions=[];pendingTitle="";pendingUpload=nil
    }
    func signOut() async throws {
        _ = try await bytes("auth/signout","POST")
        reset()
    }
}
