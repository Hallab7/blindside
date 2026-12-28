# Footage, time and playback

[Product](spec.md) · [Practice](coaching.md) · [Service](contracts.md) · [Rights](privacy.md)

## On the pitch

Support a match, training exercise or ad hoc clip. Record from the app, pick files, use the system share sheet on phones and tablets, import a selected Box item or accept a teammate's contribution. Never require a proprietary camera. A visible session card includes the period, source owner, side label, remaining space, battery advisory, microphone state and whether the angle has arrived.

1. The host creates a session and labels slots A and B. Invite contributors with a single-use QR code or link scoped to a session, period and slot. Confirm the host alias and allowed purposes before recording or importing. The contributor can sign in or verify a limited guest identity. End the invitation on claim, revocation or after 30 minutes. Keep a separate receipt for withdrawing consent.
2. Record independently. Keep the camera active in the foreground with visible elapsed time, horizon, landscape guide, focus and exposure controls, orientation lock, optional sound meter, pause marker, stop and undo-last-marker. Give a framing check for the relevant part of the pitch. One device can record while a separate observer marks from another. Never direct an active player to handle a phone during play.
3. Prefer two fixed, distinct views, one wider and one closer. Capture a shared visual action such as a raised bib or the kickoff and another near the end. Keep sound optional. Devices need no shared network or simultaneous start. For unpaired offline capture keep a local session code and let the owner match recordings later. No remote camera activation.
4. Write recoverable fragments, targeting 5 seconds with independent decode starts. Journal finalized fragments and monotonic local markers. On call, lock, heat warning, permission withdrawal, insufficient space or backgrounding, finalize what is readable and identify any loss. Resume in a new segment. Never fill a real gap with duplicate play.
5. Each contributor can inspect, trim to the permitted range, mute and confirm submission. The owner accepts, relabels or declines before using it. Declining removes pending service copies. Keep originals on the contributor’s device under their control.

## Media envelope

Initial engineering targets per session are 1–4 angle tracks, up to 150 minutes of match time, 180 minutes per angle including pre-roll and up to 20 GiB per source file. At the full limits, check the account allowance before accepting a source. The player can split a longer tournament into sessions without cutting original media. Support overlapping and missing intervals. Show at most two moving angles at once, with instant selection among the remaining available tracks. A full match must remain navigable by period, marker, time and search.

| Input or output | Required behavior |
| --- | --- |
| MOV or MP4 with AVC or HEVC, WebM with VP8 or VP9, AAC, Opus or silent | Inspect actual streams. Validate target codecs, container, duration, orientation, frame timing and decode limits. Report unsupported profiles and offer a conversion or trim path. |
| Portrait, mirrored, variable rate, HDR, slow motion or trimmed phone asset | Keep the immutable source. Apply display transform once, keep original timestamps, make an SDR proxy and flag unresolvable speed changes. Ask for a normal-speed export when time cannot be established. |
| On-device recording | Target 1080p30 SDR where supported, offer 720p for space and 60 fps where the device permits. Show actual settings and estimated remaining time. No silent audio capture. |
| Review and offline | Produce indexed 720p AVC/AAC and lower-data 360p alternatives, muted when required, thumbnails at permitted times and a source-to-proxy frame map. Check readability of the ball before suggesting a smaller pack. |
| Frame inspection | Decode from the preceding keyframe to the intended presentation timestamp. Use a server-rendered still for exact steps when the client can only approximate a seek. Display the actual source time. |

Estimate bytes before committing a recording profile or upload. At 6 Mb/s total, 90 minutes is roughly 4.05 GB per camera before container overhead. On a 10 Mb/s uplink two such files take at least 108 minutes in aggregate. Offer local trim, proxy-first transfer with later originals, Wi-Fi only, deferred transfer and progress per angle. A proxy can support a preliminary review. Verify its time map against the original before promoting the source. Never substitute a different take.

## Ingest and derivatives

Use resumable direct transfers to private object storage with 8 MiB parts except the last part. Check the identity, byte count and digest of each acknowledged part and the assembled object. Resume from the server's verified manifest. Retry or replace only corrupted parts. Make finalization idempotent. Retain partial uploads for 48 hours after inactivity with a warning and a local restart path. Deduplicate only within the same owner and rights boundary. Release reserved capacity on abort.

Use a bounded media worker to probe streams and index presentation timestamps and discontinuities. Record origin offset, time base, edit list, keyframes, audio start, sample rate, display dimensions, aspect, rotation and processing version. Reject ambiguous edits for manual inspection. Strip location, device details and unrelated audio from derived material. Sandbox decoding and apply wall-time, disk and frame-size budgets. Quarantine undecodable inputs. Publish derivatives with immutable IDs after checks. Cache only under the effective grant. Never pass a full multi-gigabyte upload through the Box connector.

## Checking an alignment

Use signed integer microseconds internally. Keep exact rational stream times for decoding. Period time `t` starts at a selected visual reference. An angle segment maps to local presentation time `p = p0 + round((t − t0) × rate)`. Map each segment separately. A constant offset uses rate 1. Two or more reliable visual anchors can estimate drift. Intersect the valid inverse-mapped intervals of the requested angles, excluding every recorded discontinuity. Use half-open intervals. For an inclusive freeze frame, cut at the next source presentation timestamp and exclude that next frame. Trim decoded audio to the end of the held frame or an earlier safe sample, with no later decoder padding audible. Keep period clock labels separate from media time.

**Worked example.** At period time 0, A reads 2.000 s and B reads 5.200 s. At 600 s B reads 605.320 s. Its rate is 1.0002. A decision at 300 s maps to A at 302.000 and B at 305.260. A fixed offset would be 60 ms early at that moment and 120 ms early by the end. If B drops out over [305, 307) local seconds, suppress B at the decision. Continue A with a visible gap. Show the next common interval.

### Proposal and approval

1. For each period choose a reference with broad coverage. Use recording metadata and marker times only to narrow the search. Resample permitted sound locally on the Sprite to mono 8 kHz. Estimate offsets by normalized cross-correlation in separated windows with transient energy. Keep alternative peaks. Crowd chants, echoes, microphones at different distances and silence can all produce misleading offsets. Remove analysis audio after computation.
2. Propose an offset and, with sufficient spread, a drift estimate. Flag comparable peaks, implausible slopes, weak matches, inconsistent anchors or cuts. A clap starts a search. It cannot certify a ball contact at the opposite end of the pitch. Never infer a missing view from generation or interpolation.
3. Present A and B at the same candidate action. Let the editor step per source frame, choose two corresponding events bracketing the decision, nudge either anchor, lock an interval, undo and preview at normal and quarter speed. For a short clip one anchor suffices for a provisional offset. For longer material check start, middle and end and split a broken segment.
4. Require a separate visible check event within 15 seconds of the decision, excluded from fitting, for a verified paired lesson. Compare mapped event times. Accept at most 80 ms difference with continuous coverage of the run-up, freeze and selected outcome. Store the two actual frames, measured residual, checker, approval time and valid range. If the angle is ambiguous, the editor must decline even at a low residual. Else offer manual adjustment, an explicitly unaligned side-by-side review or single-angle practice.
5. Version all anchors and approvals. Changing a source, period reference, rate or anchor invalidates dependent verification and draft exports. Previously authorized snapshots keep their historical mapping and a warning. Pause new attempts on known-bad lessons pending reissue. A revoked source overrides history access.

## Decision package

An editor picks a run-up, inclusive last safe presentation timestamp, hidden outcome range, primary angle, alternative angle if verified, neutral prompt, allowed choices and optional coach note. Default to a six-second approach and four-second outcome, trimmed to available footage. A decision without enough context must be shortened by the editor or moved. Validate that the prompt, title and choices do not give the answer away.

Create physically separate approach and reveal assets. Re-encode the boundary including audio padding so the permitted asset contains no frames or sound after the cutoff, even when seeking to the end. Omit hidden streams, notes, playlists, captions, metadata, filenames, previews, notifications and export affordances from the pre-answer response. Decode and check a known post-cut sound marker after export. Silent padding must neither advance the visible clock nor expose a later whistle or spoken cue. Use a still of the permitted final frame when pausing. Recipient preview must use the actual limited asset. Test bytes, thumbnails and screen-reader labels in addition to the rendered player.

After an accepted choice, first show both views frozen on the decision. The player controls continuation. Let them change primary view, compare, mute, repeat, loop, step, swap left and right, zoom, scrub, play at 0.25×, 0.5×, 1× or 2× and inspect original versus marked-up film. One master clock drives both views. If skew exceeds 80 ms, hold the leading pane and re-seek. If recovery exceeds two seconds, pause both and show “Views out of step”. Avoid two simultaneous soundtracks. A viewer can play one view independently with an explicit unlinked label.

## Drawing and export

Store vector points normalized to the displayed upright active image, excluding letterbox bars. Keep source and angle ID, dimensions, transform version, interval, author, tool, color, line width, text description, layer, order and revision. Invert zoom, pan and fit transforms before saving points. Clamp to the image. On a 1600 × 1000 canvas a fitted 16:9 image has a 50 px top margin. A touch at (400, 275) becomes (0.25, 0.25). Never copy a line across two different cameras as if pixels referred to the same patch of ground.

Support arrows, runs, cones, freehand, highlight, text, selection, undo, redo, per-author visibility, freeze duration and optional narration. Bind each note to angle, source frame and a textual description. Preserve the original when flattening an export. A player can draw an alternative in the pitch diagram without implying measured positions.

Export a rights-checked selection as MP4 with optional comparison, time labels, captions and layers, a PDF session sheet, or a portable package containing JSON timeline, source references, permitted clips, editable vectors, captions, CSV attempts and a manifest of exclusions. Preview actual recipients, audio and identifying details, default to muted, allow redaction or omission and block export when any required grant is missing. Recheck before delivery. Provide expiry, progress, retry and a local save receipt. Downloaded external copies cannot be recalled.
