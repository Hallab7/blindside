# Service and synchronization contracts

[Product](spec.md) · [Rights](privacy.md) · [Playback](media.md) · [Agent](coaching.md) · [Events](notifications.md)

## Authority

Clients own unsent drafts and the actual camera. The application service owns verified identities, policy, accepted records, the change feed and job receipts in a transactional database. Private object storage holds immutable originals and versioned outputs. The player’s personal Fly.io Sprite runs the coaching agent, aligns tracks, prepares decision clips, retrieves permitted history and schedules practice. Its local database contains disposable indexes and job checkpoints. Rebuild from authoritative inputs. No device needs infrastructure credentials.

A coach's Sprite may prepare a team lesson using an explicit team grant. The player's Sprite receives only the phase-appropriate package and permitted metadata. It never receives editor access by implication. Separate identities, job scopes, caches, partner access and storage partitions for each workspace. Authenticate every request and resolve roles server-side. Do not trust a caller-supplied owner or arbitrary provider path.

## Records and invariants

Every entity has an opaque ID, workspace, schema version, revision, creator, timestamps and deletion state. Keep UTC timestamps distinct from integer media microseconds and local calendar time. Retain only permitted revision history.

| Group | Fields and relationships |
| --- | --- |
| Principal, device, membership | Verified subject, account, device ID, platform, zone, role per team, muted status, session revision |
| Team, season, roster, invite | Organization, responsible adult, season, group snapshots, invitation purpose, recipient binding, claim and expiry |
| Grant, evidence, report | Subject or group, parent, purpose, range, actor, audience, evidence reference, effective time, expiry, withdrawal, case state |
| Session, period, slot, marker | Format, venue zone, title, sides, actual period bounds, sequence, camera owner, clock type, point and uncertainty |
| Source, segment, upload, derivative | Immutable digest, duration, codec, origin, rotation, time base, part receipts, coverage, input revisions and rights lineage |
| Alignment, anchor, validation | Reference, per-segment origin and slope, matching PTS pairs, residual, approved interval, check event and reviewer |
| Moment, lesson version, assignment | Period, inclusive freeze, approach, outcome, allowed options, cue, permission version, editor and exact recipient set |
| Attempt, exposure, reflection | Recipient, lesson version, attempt ID, mode, submitted response, saved time, visible phase, superseded draft reference and later notes |
| Layer, voice, discussion | Author, angle, source frame, vector data, language, text revision, visibility interval, audience and resolved state |
| Cue, practice, field log, pack | Source links, scheduled occurrences, template, duration, repetitions, status, availability, consent and lease |
| Job, event, export, removal | Operation ID, input revisions, runner, lease, budget, output manifest, delivery status, expiry, revoke state and receipt |

## Application interface

Use a versioned HTTPS API under `/v1` with typed JSON, pagination, bounded bodies, separate binary transfers and stable machine-readable error codes. Require an idempotency key for every mutation and a base revision for edits. Authenticate before returning a prior receipt. Bind the key to principal, operation and request content. A reused key with changed content returns a conflict. Use a canonical freeze expressed as the last safe source frame. Distinguish the last permitted presentation timestamp from the next exclusive boundary. Keep an enduring business uniqueness rule for a published attempt, transfer part and notification action even after retry records expire.

| Endpoint group | Contract and outcome |
| --- | --- |
| `/me`, `/devices`, `/workspaces`, `/teams`, `/invitations` | Read effective scope, enroll, recover, revoke, accept or decline. Claiming one slot cannot create general membership. |
| `/sessions`, `/periods`, `/slots`, `/markers`, `/grants` | Create and revise with consent and ranges. Return revision and change cursor. |
| `/uploads`, `/uploads/{id}/parts`, `/uploads/{id}/complete` | Reserve size and limits, issue scoped part destinations, list accepted parts, finalize exactly once and return source and job. |
| `/sources`, `/alignments`, `/moments`, `/lessons` | Inspect coverage, propose and approve mappings, validate the freeze, preview recipient bytes and publish a snapshot. |
| `/assignments`, `/attempts`, `/attempts/{id}/commit`, `/attempts/{id}/reveal` | Start a version, commit once, then resolve a separately authorized post-answer manifest. |
| `/layers`, `/comments`, `/reflections`, `/cues`, `/search` | Apply per-author revisions, filter reads before ranking and remove index entries when access changes. |
| `/plans`, `/occurrences`, `/timers`, `/packs`, `/inbox` | Schedule, transfer or cancel. Validate pack leases, register actions once and return device-specific delivery state. |
| `/jobs`, `/connections`, `/exports`, `/reports`, `/removals` | Inspect, approve, retry or cancel a job. Provide a receipt with scoped artifact availability or a reason for withholding. |
| `/changes?cursor=…`, `/sync` | Pull ordered deltas and tombstones by scope. Push bounded operations with independent receipts. Refresh expired cursors from a consistent snapshot. |

### A commit under contention

```json
{
  "attemptId": "at_24",
  "lessonVersion": "lv_6",
  "baseRevision": 3,
  "action": "set_back",
  "confidence": "unsure",
  "point": {"angle": "a", "x": 0.25, "y": 0.58},
  "reason": "The near defender is closing."
}
```

On POST to `/v1/attempts/at_24/commit`, verify recipient, version, policy, attempt mode and response constraints. Within one transaction serialize competing writes, create the immutable answer, count the attempt, issue receipt `rc_80` at revision 4 and append one change. Return the receipt and current phase only. Resolve the outcome on a fresh authorized read. If the response was lost, repeat safely. A different device's later commit gets a conflict with the winning revision. Offer its text as a private post-answer reflection. If access was withdrawn between commit and reveal, decline the reveal. Recording an answer is no longer sufficient authority.

Return validation errors with safe fields, an authentication challenge for expired sessions, a generic unavailable response across unauthorized scopes, conflict for stale versions, gone for a known withdrawn record, size or quota guidance, rate-limit retry time and a job receipt for asynchronous work. Never leak a team or source through an error.

## Offline and conflicts

Journal each local operation before indicating a local save. Persist owner, installation, operation ID, parent revision, dependency list and content digest. Bind every cache to the owner. Pull withdrawals first on reconnect, validate authorization, resolve dependencies, push eligible work and reconcile accepted cursors atomically. An expired cursor triggers a fresh snapshot without discarding unsent drafts. A user can inspect, retry, duplicate or discard a failed item.

| Conflict | Resolution |
| --- | --- |
| Different independently authored notes | Append both in server order. Preserve device creation time. |
| Same layer or text changed twice | Keep both revisions. Compare, choose or copy without flattening ink. |
| Replaced source or mapping | Preserve original lineage. Hold dependent work for remap and approval. |
| Answer already accepted | Keep the authoritative answer and offer the local alternative as a later note. |
| Assignment, permission or pack expired | Stop playback and upload. Clear dependent copies. Retain only permitted personal text. |
| Timer, reminder or practice date changed | Apply acknowledged ownership and latest accepted schedule revision. Cancel stale delivery. |

A downloaded rehearsal is available only after manifest, bytes, subtitles, permission lease and a playable frame have been verified. Include both phases only where offline rights permit. Preserve offline responses across restart. No packs in shared browser profiles without explicit consent and usable local protection. A disconnected first decision can keep a permitted draft but cannot unlock a new outcome.
