# Implementation and verification by milestone

The local implementation now covers work in all sixteen milestones. Each row identifies the first relevant implementation commit and the checks still required for acceptance. The field and distribution milestones remain open.

| Milestone | Implementation | Remaining verification or implementation |
| --- | --- | --- |
| [M1 · 8cbe1ee](https://github.com/Hallab7/blindside/commit/8cbe1ee) | Local PostgreSQL identity, short media and restart recovery. | The owner deferred physical installation. The four-client handoff still requires evidence. |
| [M2 · 03c369c](https://github.com/Hallab7/blindside/commit/03c369c) | Team roles, roster labels, native invitations, bounded contributions, withdrawal and named-recipient reviews. | Native end-to-end grant journeys remain open. |
| [M3 · 122e002](https://github.com/Hallab7/blindside/commit/122e002) | Resumable original import, period markers, indexed review copies and browser capture journal. The 90-minute fixture passed three resumptions and produced a two-second team review from the final minute. | Physical capture interruptions and mixed real source formats remain unmeasured. |
| [M4 · 93b79b3](https://github.com/Hallab7/blindside/commit/93b79b3) | Period-specific drift fits, independent visual residuals, rejected ambiguous audio and source-clock mapping. | The decoded reference flash across constant- and variable-rate synthetic movies differed by 33.334 ms. Independent field pairing remains open. |
| [M5 · 45dd491](https://github.com/Hallab7/blindside/commit/45dd491) | Physically separate approach/reveal movies, immutable answers, rehearsal, frame drawings and ZIP/PDF exports. Paired team grants were subsequently verified in eec61c0. | Web and PencilKit changes now retain drawing revisions. Cross-client presentation and editing still need an independent run. |
| [M6 · 2006164](https://github.com/Hallab7/blindside/commit/2006164) | Consented assignment feedback, private reflections, due times, five exercise templates and field logs. With one withdrawal, two of three shared, scored responses matched the rubric. | Field return observations and an independent coach workflow remain open. |
| [M7 · eb54a0b](https://github.com/Hallab7/blindside/commit/eb54a0b) | Local scheduled selection, five-minute budget, overlap suppression, cue memory, Fly SDK and bounded partner adapters. | Live Sprite, Box and Deepgram runs require configured owner-specific connections. |
| [M8 · a6d200b](https://github.com/Hallab7/blindside/commit/a6d200b) | An offline browser reopened the practice pack and synced its reflection. Server checks cover conflicting revisions and checkpoint handoff. | Apple and Android include native offline packs, conflict recovery and playback checkpoints. Eviction measurements and the full four-client trace remain open. |
| [M9 · 0858f3e](https://github.com/Hallab7/blindside/commit/0858f3e) | DST resolution, named-recipient team calendars, single-owner timers, device events and opt-in Web Push, APNs and FCM. A controlled delivery was deduplicated. | Remote delivery and paired-watch mirroring still require field evidence. |
| [M10 · 56bc0ba](https://github.com/Hallab7/blindside/commit/56bc0ba) | SwiftUI decision authoring, training, capture recovery, large-file import, roster management, feedback, downloads and scheduling. | Physical use deferred. Independent native player-week evidence remains open. |
| [M11 · 9c18f85](https://github.com/Hallab7/blindside/commit/9c18f85) | Tablet windows, native Pencil frame editing, normalized vectors and a film-only presentation. | Pencil, external display, cross-device editing and full native coach workflow remain open. |
| [M12 · bd409f9](https://github.com/Hallab7/blindside/commit/bd409f9) | Android verification APK compiled with Compose decisions, roster management, feedback, field practice, downloads, scheduling, camera recovery and resumable imports. | Physical use deferred. Full native release-line workflow needs further verification. |
| [M13 · e8c0250](https://github.com/Hallab7/blindside/commit/e8c0250) | Public guides, nonmember reporting, private studio, keyboard transport, browser offline practice and library. Chromium and Firefox passed locally. | Windows Playwright WebKit did not play the cookie-authenticated MP4. The Linux three-engine workflow passed. |
| [M14 · 1973866](https://github.com/Hallab7/blindside/commit/1973866) | Anonymous hold, account history/closure, file removal, restored database and post-snapshot removal replay. | Partner erasure, cost comparison and independent operator validation remain open. |
| [M15 · 7547847](https://github.com/Hallab7/blindside/commit/7547847) | Local accessibility rule scan, navigation timing, real restore exercise, build fingerprint tooling and release decision. | No field study, retention cohort, store-channel validation or production authorization. |
| [M16 · 3add0a3](https://github.com/Hallab7/blindside/commit/3add0a3) | Two generated viewpoints passed through the normal alignment and decision service in an isolated reviewer database. Fresh identity and reset passed in Chromium. The recorded 90-second walkthrough includes selectable English captions. | Independent human rehearsal, a live connected-provider trace and event submission remain open. |

## Reproducible evidence

- The integration suite passed 17 top-level checks. Nested HTTP journeys exercise the two-camera lesson, the coach scorecard, group membership changes, calendar access, offline merge, withdrawal and export. A separate run restored a real PostgreSQL archive and original media, checked the checksum and replayed a later deletion. [Integration checks](../tests/account-session.test.mjs)
- The Android verification APK passed signature verification. Hosted builds compiled the iPhone and iPad targets and built the Android client without installing any of them. [Native builds](https://github.com/Hallab7/blindside/actions/runs/52410070714)
- The release-quality script checks eleven public and private pages for automated WCAG violations and mobile horizontal overflow. The cross-browser journey uses Chromium, Firefox and WebKit on Linux. [Browser journeys](https://github.com/Hallab7/blindside/actions/workflows/web.yml) · [Quality check](../tests/browser/release-quality.mjs)
- The generated constant-rate and variable-rate movies use two visible anchors and an independent third flash. The measured residual was 33.334 ms. [Mixed-cadence measurement](../tests/mixed-recordings.test.mjs)

[Local setup](development.md) · [Release decision](release-readiness.md) · [Reviewer exercise](reviewer.md)

## Design review

The public site uses black opening sections, white reading surfaces, violet actions and locally served Inter Tight. On the development homepage, the selected match recording plays inline. The notebook uses a collapsible desktop rail and a keyboard-accessible drawer on small screens. Sign-in, invitations, the reviewer exercise and the offline reader share the dark palette. The native clients use platform typography and controls with matching notebook colors.

The local review covered widths from 320 to 1440 pixels, playing the selected recording, keyboard tab selection, drawer focus restoration, the collapsed rail, sign-in and offline rehearsal. Chromium and Firefox completed the player journey. The eleven-page accessibility scan reported zero automated violations. The Android verification build compiled. Physical device installation remains deferred.

## Guided notebook session

After a recording is attached, the browser editor offers a decision marker and source-frame stepping. The stamped frame index becomes available before the preview copies finish rendering. Short clips prepare automatically. Larger recordings have an explicit preparation control.

A saved marker opens a personal question builder with the recording and cut already selected. After rehearsal, the player can save a reflection and take a cue into field practice with the decision preselected. The notebook derives its next action from permitted recordings, markers, answers, reflections and linked cues. Completed work drops out of the reminder. The homepage offers the guest decision before full replay.

The browser regression walks a phone-width window through upload, frame stepping in both directions, leaving and resuming each stage, and saving a linked cue. [Guided session check](../tests/browser/guided-session.mjs)
