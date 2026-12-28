// Generated from contracts/openapi.json. Run npm run generate.
package football.blindside.contracts

import kotlinx.serialization.Serializable

@Serializable
data class PeriodOffset(
    val unit: String,
    val value: Long,
)

@Serializable
data class SourceFrame(
    val unit: String,
    val value: Long,
    val timeBaseNumerator: Long,
    val timeBaseDenominator: Long,
)

@Serializable
data class VenueSchedule(
    val localDate: String,
    val localTime: String,
    val timeZone: String,
)

@Serializable
data class Marker(
    val id: String,
    val periodId: String,
    val offset: PeriodOffset,
    val sourceId: String,
    val frame: SourceFrame,
)

@Serializable
data class SessionDraft(
    val title: String,
    val schedule: VenueSchedule,
    val markers: List<Marker>,
    val playbackNotes: List<PlaybackNote>? = null,
)

@Serializable
data class CreateSession(
    val schemaVersion: Long,
    val operationId: String,
    val baseRevision: Long,
    val draft: SessionDraft,
)

@Serializable
data class Receipt(
    val schemaVersion: Long,
    val operationId: String,
    val sessionId: String,
    val revision: Long,
    val changeCursor: String,
)

@Serializable
data class Problem(
    val code: String,
)

@Serializable
data class PlaybackNote(
    val id: String,
    val sourceId: String,
    val playbackUs: Long,
    val text: String,
)
