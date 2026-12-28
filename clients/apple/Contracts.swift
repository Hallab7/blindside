// Generated from contracts/openapi.json. Run npm run generate.

struct PeriodOffset: Codable, Equatable {
    let unit: String
    let value: Int64
}

struct SourceFrame: Codable, Equatable {
    let unit: String
    let value: Int64
    let timeBaseNumerator: Int64
    let timeBaseDenominator: Int64
}

struct VenueSchedule: Codable, Equatable {
    let localDate: String
    let localTime: String
    let timeZone: String
}

struct Marker: Codable, Equatable {
    let id: String
    let periodId: String
    let offset: PeriodOffset
    let sourceId: String
    let frame: SourceFrame
}

struct SessionDraft: Codable, Equatable {
    let title: String
    let schedule: VenueSchedule
    let markers: [Marker]
    let playbackNotes: [PlaybackNote]?
}

struct CreateSession: Codable, Equatable {
    let schemaVersion: Int64
    let operationId: String
    let baseRevision: Int64
    let draft: SessionDraft
}

struct Receipt: Codable, Equatable {
    let schemaVersion: Int64
    let operationId: String
    let sessionId: String
    let revision: Int64
    let changeCursor: String
}

struct Problem: Codable, Equatable {
    let code: String
}

struct PlaybackNote: Codable, Equatable {
    let id: String
    let sourceId: String
    let playbackUs: Int64
    let text: String
}

struct EditSession: Codable, Equatable {
    let schemaVersion: Int64
    let operationId: String
    let baseRevision: Int64
    let draft: SessionDraft
}

struct SessionSummary: Codable, Equatable {
    let id: String
    let revision: Int64
    let draft: SessionDraft
}

struct PrivateSource: Codable, Equatable {
    let id: String
    let contentType: String
    let byteCount: Int64
}

struct SessionDetail: Codable, Equatable {
    let id: String
    let revision: Int64
    let draft: SessionDraft
    let sources: [PrivateSource]
}

struct EmailChallengeRequest: Codable, Equatable {
    let email: String
}

struct EmailChallengeReceipt: Codable, Equatable {
    let challengeId: String
}

struct ConfirmDeviceRequest: Codable, Equatable {
    let challengeId: String
    let code: String
    let deviceLabel: String
    let client: String?
}

struct DeviceAuthorization: Codable, Equatable {
    let accountId: String
    let deviceId: String
    let token: String?
}

struct AccountIdentity: Codable, Equatable {
    let accountId: String
    let deviceId: String
    let email: String
}

struct DeviceSummary: Codable, Equatable {
    let id: String
    let label: String
    let createdAt: String
}

struct InvitationRequest: Codable, Equatable {
    let sessionId: String
    let operationId: String
    let email: String
}

struct InvitationReceipt: Codable, Equatable {
    let id: String
    let expiresAt: String
    let purpose: String?
}

struct SourceReceipt: Codable, Equatable {
    let id: String
    let byteCount: Int64
}

struct WorkspaceSummary: Codable, Equatable {
    let id: String
    let name: String
    let kind: String
    let role: String
}

struct CreateTeamWorkspace: Codable, Equatable {
    let name: String
    let operationId: String
}
