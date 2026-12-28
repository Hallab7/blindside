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
