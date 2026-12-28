// Generated from contracts/openapi.json. Run npm run generate.

export interface PeriodOffset {
  unit: "period_us";
  value: number;
}

export interface SourceFrame {
  unit: "source_pts";
  value: number;
  timeBaseNumerator: number;
  timeBaseDenominator: number;
}

export interface VenueSchedule {
  localDate: string;
  localTime: string;
  timeZone: string;
}

export interface Marker {
  id: string;
  periodId: string;
  offset: PeriodOffset;
  sourceId: string;
  frame: SourceFrame;
}

export interface SessionDraft {
  title: string;
  schedule: VenueSchedule;
  markers: Marker[];
  playbackNotes?: PlaybackNote[];
}

export interface CreateSession {
  schemaVersion: 1;
  operationId: string;
  baseRevision: 0;
  draft: SessionDraft;
}

export interface Receipt {
  schemaVersion: 1;
  operationId: string;
  sessionId: string;
  revision: number;
  changeCursor: string;
}

export interface Problem {
  code: "invalid_request" | "unsupported_schema" | "operation_conflict" | "unauthenticated" | "unavailable" | "quota_exceeded" | "rate_limited";
}

export interface PlaybackNote {
  id: string;
  sourceId: string;
  playbackUs: number;
  text: string;
}

export interface EditSession {
  schemaVersion: 1;
  operationId: string;
  baseRevision: number;
  draft: SessionDraft;
}

export interface SessionSummary {
  id: string;
  revision: number;
  draft: SessionDraft;
}

export interface PrivateSource {
  id: string;
  contentType: "video/mp4" | "video/webm";
  byteCount: number;
}

export interface SessionDetail {
  id: string;
  revision: number;
  draft: SessionDraft;
  sources: PrivateSource[];
}

export interface EmailChallengeRequest {
  email: string;
}

export interface EmailChallengeReceipt {
  challengeId: string;
}

export interface ConfirmDeviceRequest {
  challengeId: string;
  code: string;
  deviceLabel: string;
  client?: "web" | "native";
}

export interface DeviceAuthorization {
  accountId: string;
  deviceId: string;
  token?: string;
}

export interface AccountIdentity {
  accountId: string;
  deviceId: string;
  email: string;
}

export interface DeviceSummary {
  id: string;
  label: string;
  createdAt: string;
}

export interface InvitationRequest {
  sessionId: string;
  operationId: string;
  email: string;
}

export interface InvitationReceipt {
  id: string;
  expiresAt: string;
  purpose?: "contribute";
}

export interface SourceReceipt {
  id: string;
  byteCount: number;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  kind: "personal" | "team";
  role: "owner" | "manager" | "coach" | "player";
}

export interface CreateTeamWorkspace {
  name: string;
  operationId: string;
}
