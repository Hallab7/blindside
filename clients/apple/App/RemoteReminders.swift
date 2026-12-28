import SwiftUI
import UserNotifications

@MainActor
final class NativePush: NSObject, UIApplicationDelegate {
    private static var request: CheckedContinuation<String,Error>?
    private static var operation: UUID?
    private static func finish(_ result: Result<String,Error>) {
        let pending = request
        request=nil; operation=nil
        pending?.resume(with:result)
    }
    static func token() async throws -> String {
        guard request == nil else { throw ServiceFailure.conflict }
        guard try await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound]) else {
            throw ServiceFailure.configuration
        }
        return try await withCheckedThrowingContinuation { continuation in
            let id=UUID()
            request=continuation; operation=id
            UIApplication.shared.registerForRemoteNotifications()
            Task {
                try? await Task.sleep(nanoseconds:20_000_000_000)
                if operation == id { finish(.failure(ServiceFailure.unavailable)) }
            }
        }
    }
    func application(_ application: UIApplication,didRegisterForRemoteNotificationsWithDeviceToken data:Data) {
        Self.finish(.success(data.map { String(format:"%02x",$0) }.joined()))
    }
    func application(_ application: UIApplication,didFailToRegisterForRemoteNotificationsWithError error:Error) {
        Self.finish(.failure(error))
    }
}

private struct PushSettings: Decodable {
    struct Provider: Decodable { let apns:Bool }
    struct Device: Decodable {
        let classes:[String]
        let primary:Bool
        let quietStart:Int
        let quietEnd:Int
        let active:Bool
    }
    let providers:Provider
    let device:Device?
}

struct RemoteReminders: View {
    @ObservedObject var store: Notebook
    @State private var settings:PushSettings?
    @State private var classes:Set<String>=["N01","N08"]
    @State private var primary=true
    @State private var start=21
    @State private var end=8
    private let names=["Training sessions","Invitations","Interrupted uploads","Alignment checks","Prepared sets","Assignments","Coach replies","Field practice","Interval completion","Match follow-up","Expiring downloads","Exports","Account changes"]
    var body:some View {
        DisclosureGroup("Remote reminder settings") {
            if let settings {
                if settings.providers.apns {
                    ForEach(names.indices,id:\.self) { i in
                        let id=String(format:"N%02d",i+1)
                        Toggle(names[i],isOn:Binding(get:{classes.contains(id)},set:{ enabled in
                            if enabled {classes.insert(id)} else {classes.remove(id)}
                        }))
                    }
                    Toggle("Primary reminder device",isOn:$primary)
                    Stepper("Quiet hours start at " + String(start),value:$start,in:0...23)
                    Stepper("Quiet hours end at " + String(end),value:$end,in:0...23)
                    Button("Enable selected reminders") { store.perform { try await enable() } }
                } else { Text("Remote reminders are unavailable here. Your inbox is active.") }
                if settings.device != nil {
                    Button("Disable remote reminders") { store.perform {
                        try await store.send("reminders",["action":"disable"])
                        UIApplication.shared.unregisterForRemoteNotifications()
                        try await refresh()
                    }}
                }
            }
        }.task { do { try await refresh() } catch { store.message=error.localizedDescription } }
    }
    private func refresh() async throws {
        let result=try await store.read("reminders",as:PushSettings.self)
        settings=result
        if let device=result.device {
            classes=Set(device.classes);primary=device.primary;start=device.quietStart;end=device.quietEnd
        }
    }
    private func enable() async throws {
        guard let topic=Bundle.main.bundleIdentifier, let token=store.grant?.token else { throw ServiceFailure.configuration }
        let deviceToken=try await NativePush.token()
        guard store.grant?.token == token else { throw ServiceFailure.expired }
        let input:[String:Any]=["channel":"apns","target":["token":deviceToken,"topic":topic],
            "classes":Array(classes),"zone":TimeZone.current.identifier,"quietStart":start,"quietEnd":end,"primary":primary]
        try await store.send("reminders",input)
        try await refresh()
        store.message="Remote reminder settings saved."
    }
}
