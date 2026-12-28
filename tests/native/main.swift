import Foundation

let data = FileHandle.standardInput.readDataToEndOfFile()
do {
    let command = try decodeSessionCommand(data)
    FileHandle.standardOutput.write(try JSONEncoder().encode(command))
} catch {
    FileHandle.standardError.write(Data("Rejected session command\n".utf8))
    exit(1)
}
