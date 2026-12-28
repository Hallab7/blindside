package football.blindside.contracts

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull

fun decodeSessionCommand(bytes: String): CreateSession {
    val document = Json.parseToJsonElement(bytes)
    require(document.jsonObject["schemaVersion"]?.jsonPrimitive?.longOrNull == 1L) { "unsupported_schema" }
    val command = Json.decodeFromString<CreateSession>(bytes)
    require(command.baseRevision == 0L && command.draft.markers.all {
        it.offset.unit == "period_us" && it.offset.value >= 0 &&
            it.frame.unit == "source_pts" && it.frame.timeBaseNumerator > 0 &&
            it.frame.timeBaseDenominator > 0
    }) { "invalid_request" }
    return command
}
