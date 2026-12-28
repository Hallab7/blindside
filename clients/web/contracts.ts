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
  code: "invalid_request" | "unsupported_schema" | "operation_conflict" | "unauthenticated" | "unavailable" | "quota_exceeded";
}

export interface PlaybackNote {
  id: string;
  sourceId: string;
  playbackUs: number;
  text: string;
}
