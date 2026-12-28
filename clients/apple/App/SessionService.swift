import Foundation
import Security

struct DeviceGrant: Codable {
    let accountId: String
    let deviceId: String
    let token: String
}

struct SessionRecord: Decodable, Identifiable {
    let id: String
    let revision: Int64
    let draft: SessionDraft
    let sources: [Source]?
    struct Source: Decodable, Identifiable { let id: String }
}

struct Challenge: Decodable { let challengeId: String }
struct UploadedSource: Decodable { let id: String }
struct Account: Decodable { let email: String }

enum ServiceFailure: LocalizedError {
    case expired, conflict, unavailable, configuration, oversized
    var errorDescription: String? {
        switch self {
        case .expired: return "Sign in again to continue. Your pending session is saved here."
        case .conflict: return "This session changed on another device. Reopen it to review the latest version."
        case .unavailable: return "The service could not finish this request. Check the connection and try again."
        case .configuration: return "This build needs a configured service address."
        case .oversized: return "Choose an MP4 or WebM file up to 32 MiB."
        }
    }
}

struct SessionService {
    let profile = Bundle.main.bundleIdentifier?.components(separatedBy: ".").last ?? ""
    var origin: URL? {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "BlindsideServiceURL") as? String,
           let url = URL(string: raw), url.scheme == "https", url.host != nil { return url }
        let ports = ["development":4310, "verification":4311]
        guard let port = ports[profile] else { return nil }
        return URL(string: "http://127.0.0.1:" + String(port))
    }
    func request(_ path: String, method: String = "GET", token: String? = nil,
                 body: Data? = nil, headers: [String:String] = [:]) async throws -> Data {
        guard let origin else { throw ServiceFailure.configuration }
        var request = URLRequest(url: origin.appendingPathComponent("v1/" + path), cachePolicy: .reloadIgnoringLocalCacheData)
        request.httpMethod = method
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        for (key,value) in headers { request.setValue(value, forHTTPHeaderField: key) }
        let (data,response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw ServiceFailure.unavailable }
        switch http.statusCode {
        case 200..<300: return data
        case 401: throw ServiceFailure.expired
        case 409: throw ServiceFailure.conflict
        default: throw ServiceFailure.unavailable
        }
    }
}

struct DeviceVault {
    private var query: [String:Any] { [
        kSecClass as String:kSecClassGenericPassword,
        kSecAttrService as String: Bundle.main.bundleIdentifier ?? "football.blindside",
        kSecAttrAccount as String:"active-device"
    ] }
    func load() -> DeviceGrant? {
        var q = query
        q[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(DeviceGrant.self, from: data)
    }
    func save(_ grant: DeviceGrant) throws {
        let encoded = try JSONEncoder().encode(grant)
        let updated = SecItemUpdate(query as CFDictionary, [kSecValueData as String:encoded] as CFDictionary)
        if updated == errSecSuccess { return }
        guard updated == errSecItemNotFound else { throw ServiceFailure.unavailable }
        var q = query
        q[kSecValueData as String] = encoded
        q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else { throw ServiceFailure.unavailable }
    }
    func clear() { SecItemDelete(query as CFDictionary) }
}
