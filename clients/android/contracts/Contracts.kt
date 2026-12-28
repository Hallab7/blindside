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

@Serializable
data class EditSession(
    val schemaVersion: Long,
    val operationId: String,
    val baseRevision: Long,
    val draft: SessionDraft,
)

@Serializable
data class SessionSummary(
    val id: String,
    val revision: Long,
    val draft: SessionDraft,
)

@Serializable
data class PrivateSource(
    val id: String,
    val contentType: String,
    val byteCount: Long,
)

@Serializable
data class SessionDetail(
    val id: String,
    val revision: Long,
    val draft: SessionDraft,
    val sources: List<PrivateSource>,
)

@Serializable
data class EmailChallengeRequest(
    val email: String,
)

@Serializable
data class EmailChallengeReceipt(
    val challengeId: String,
)

@Serializable
data class ConfirmDeviceRequest(
    val challengeId: String,
    val code: String,
    val deviceLabel: String,
    val client: String? = null,
)

@Serializable
data class DeviceAuthorization(
    val accountId: String,
    val deviceId: String,
    val token: String? = null,
)

@Serializable
data class AccountIdentity(
    val accountId: String,
    val deviceId: String,
    val email: String,
)

@Serializable
data class DeviceSummary(
    val id: String,
    val label: String,
    val createdAt: String,
)

@Serializable
data class InvitationRequest(
    val sessionId: String,
    val operationId: String,
    val email: String,
)

@Serializable
data class InvitationReceipt(
    val id: String,
    val expiresAt: String,
    val purpose: String? = null,
)

@Serializable
data class SourceReceipt(
    val id: String,
    val byteCount: Long,
)

@Serializable
data class WorkspaceSummary(
    val id: String,
    val name: String,
    val kind: String,
    val role: String,
)

@Serializable
data class CreateTeamWorkspace(
    val name: String,
    val operationId: String,
)
