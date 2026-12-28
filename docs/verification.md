# Milestone 1 verification

Blindside's first milestone covers enrollment, recovery and a private recording that the same player can reopen on four clients. The development build uses a local PostgreSQL database and a private file store. The video fixture is a six-second silent football animation created for this project.

| Surface | Observed result | Evidence |
| --- | --- | --- |
| Shared service | All 13 tests passed. They cover clock units, schema compatibility, concurrent retries, access checks, private reads, recoverable uploads and separation between environments. | [Contract and PostgreSQL checks](https://github.com/Hallab7/blindside/actions/runs/52276713253) |
| Web | Chromium entered through the public site, created and reopened a private session, played the clip, marked two seconds and renamed the session. Sign-out protected the original deep link. The owner recovered an unsent draft after switching to a contributor account in the same tab. | [Production browser journey](https://github.com/Hallab7/blindside/actions/runs/52276713168) |
| Android | A signed verification APK on the Android emulator imported the clip from Downloads and kept its session and marker across process termination. The browser added a second marker and renamed that session. Android reopened the changed session. After revocation and in a separate expiry run, the player signed in again and recovered an unsent draft. Switching to a team kept the personal draft private. | [Native test driver](../tests/native/android-journey.py) and [browser handoff](../tests/browser/android-handoff.mjs) |
| iPhone and iPad | Both native applications enrolled the player, created a session and reopened it after process termination on separate Apple simulators. | [Apple simulator and Android build results](https://github.com/Hallab7/blindside/actions/runs/52273378051) |

## Deferred device installations

Physical-device installation is deferred at the owner's request. Implementation and local acceptance checks continue. The release record retains the outstanding hardware observations.

## Outstanding acceptance checks

The extended iPhone test denied camera access, granted private-storage consent and displayed the generated clip in the native Files picker. The run did not observe a completed upload. The next revision changed how the test selects the file on screen. Two early repeats did not receive a macOS runner. A later simulator run reached Files and still did not confirm import. Current push workflows compile both Apple targets without installation. Apple file import, playback and the iPhone-to-iPad media handoff remain open. [Observed picker run](https://github.com/Hallab7/blindside/actions/runs/52296505306) · [Later Files run](https://github.com/Hallab7/blindside/actions/runs/52401412452) · [Apple build verification](https://github.com/Hallab7/blindside/actions/runs/52408984426) · [All milestones](implementation-record.md).

Milestone 1 requires signed installations on a physical iPhone, iPad and Android handset. It also requires a trace in which iPhone creates the session, Android imports its original recording, iPad marks it, web renames it, and the phone reopens that revision and playhead. A second run starts on another device and checks an unrelated account. These checks are open.

The development mail transport writes codes to the local private mailbox. Live email delivery and store distribution require separate validation. [Build and run instructions](development.md).
