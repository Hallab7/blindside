import Foundation

enum CommandDecodeError: Error {
    case unsupportedSchema
    case invalidRequest
}

func decodeSessionCommand(_ data: Data) throws -> CreateSession {
    struct Header: Decodable { let schemaVersion: Int64 }
    let decoder = JSONDecoder()
    guard try decoder.decode(Header.self, from: data).schemaVersion == 1 else {
        throw CommandDecodeError.unsupportedSchema
    }
    let command = try decoder.decode(CreateSession.self, from: data)
    guard command.baseRevision == 0, command.draft.markers.allSatisfy({
        $0.offset.unit == "period_us" && $0.offset.value >= 0 &&
        $0.frame.unit == "source_pts" && $0.frame.timeBaseNumerator > 0 &&
        $0.frame.timeBaseDenominator > 0
    }) else { throw CommandDecodeError.invalidRequest }
    return command
}
