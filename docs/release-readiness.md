# Release decision

Local engineering verification supports continued development. Public distribution and a field pilot remain pending. Physical-device installation was deferred by the project owner.

| Area | Observed evidence | Outstanding evidence |
| --- | --- | --- |
| Decision and coaching | Two-account Chromium journey from invitation through withdrawal. Private approach, committed answer, reveal, offline rehearsal, reflection sync and field log. PostgreSQL exercises six named recipients and changes in membership. | Independent player and coach sessions, delayed reuse and accessibility testing with assistive technology. |
| Match ingest and alignment | An original 90-minute synthetic recording of 2,295,044,832 bytes uploaded in 548 parts with three resumptions. A named teammate played a two-second excerpt beginning at 89:57 and lost access upon withdrawal. Tests cover rational clocks, ambiguous events, drift and the 80 ms threshold. A third visible flash decoded from constant- and variable-rate fixtures differed by 33.334 ms. | Real VFR phone pairs, a full two-angle field match and independent timing observations. |
| Service operations | A real PostgreSQL archive and private media were restored in an isolated database. The recording matched its checksum before replaying a later account deletion. Replay removed the account and original file. | Timed operator exercise with externally hosted storage and retained provider outputs. |
| Clients | Local Android verification build, production Next.js build, browser tests and hosted native build workflow. | Independent complete native journeys, distribution signing, external displays, remote push and paired-watch arrival. |
| Partners | Local scheduled preparation, deduplication, rejection, rights filtering and provider-unavailable behavior. | Restricted Fly Sprite, Box and Deepgram receipts from authorized accounts, cleanup and billing reconciliation. |
| Public website | Desktop and mobile layouts, nonmember report receipt and seven public guides. Automated WCAG A/AA rule checks on eleven public and signed-in screens. | Manual outdoor readability, screen reader checks and regional store availability. |

## Reproduce the checks

Run the local service and build instructions in [development](development.md). For the PostgreSQL restore rehearsal, set `BLINDSIDE_RESTORE_TEST=1` when invoking `npm run test:local`. The drill creates and removes a dedicated temporary database. For long ingestion, point `BLINDSIDE_LONG_TEST_MOVIE` at an original 90-minute fixture of at least 2 GiB. Its bytes stay local.

Run the browser journey against the verification profile with `node --env-file=.local/verification/service.env tests/browser/week-one.mjs`. The `BLINDSIDE_BROWSER` setting accepts `chromium`, `firefox` or `webkit`. Run `tests/browser/release-quality.mjs` with the same environment to write the navigation measurements and accessibility findings under `.local/release`. Use `node scripts/artifact-manifest.mjs <built-file> ...` to record build identity, size and checksum.

## Field evaluation

Use permission-cleared adult footage. Two observers independently record the common event, time in both sources and uncertainty before examining the mapping. Retain disagreement and the single-angle fallback. For the player study, observe the first unassisted choice, a real coaching discussion and whether the player returns for a different decision after field practice. Record the denominator and interval for each result. No field outcomes or retention rates have been measured.

### First-session observation

Give three first-time players the same task on separate notebooks: “Find a decision in your own clip and save one thing to try at your next match.” Let each player choose the moment, publish a rehearsal, watch the outcome and save a cue. Avoid coaching them through the controls. Record whether they finish independently, where they pause or ask for help, and whether they find their work again after leaving the page. Ask each player to explain the cue in their own words. Record a separate keyboard-only pass covering frame stepping, marking, publication errors and reflection. The browser regression exercises these interactions. Independent observations are still pending.
