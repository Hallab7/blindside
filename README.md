# Blindside

**Personal football decision training with your own match footage.**

Watch the ball arrive. Pick a pass, carry, shot or defensive action. Explain what you saw. Then open the second camera, check the run you might have missed and take one thing to work on into your next game.

Blindside is designed for players who can borrow a teammate’s phone, film a training exercise or bring an existing recording. A second angle can show what was outside the first frame. Neither camera can establish what a player actually saw or the one correct decision.

**Project state · In development**

The local PostgreSQL application supports scoped camera contributions, resumable match imports, alignment checks, versioned decisions, field practice and offline rehearsal. SwiftUI and Android Compose clients connect to the same service. See [local development](docs/development.md) for setup and [release readiness](docs/release-readiness.md) for verified behavior and open work.

The [implementation and verification record](docs/implementation-record.md) tracks all sixteen milestones. The [reviewer exercise](docs/reviewer.md) uses the selected match footage for a resettable decision in a separate local database.

The [Milestone 1 verification record](docs/verification.md) identifies which journeys passed on the web, Android emulator and Apple simulators, and which hardware checks are still open.

## What a week looks like

| When | What happens |
| --- | --- |
| Sunday at five-a-side | Two teammates record from opposite sides. A coach marks the moment just before the pass. |
| On the way home | The player sees one short approach, commits to a choice and unlocks both views. The initial answer stays intact. |
| Monday | On iPad the coach marks a run over the far camera. The player accepts a cue to check the weak side before receiving. |
| Thursday | A different clip tests the same cue. The phone has a downloaded review for the trip to training. |
| Next Sunday | The player records whether they tried it, links a new moment and decides with the coach what to keep practicing. |

The player owns the personal notebook. Contributors can hand over footage without seeing the notebook. Coaches see explicitly shared work. Independent use includes installed iPhone, dedicated iPadOS and Android clients and a complete signed-in web application alongside the public website.

## Product handbook

- [One play from two cameras, with a worked decision and failure cases](docs/worked-session.md)
- [Product specification and acceptance scenarios](docs/spec.md)
- [Client behavior, website and accessibility](docs/platforms.md)
- [Recording, synchronization, playback and exports](docs/media.md)
- [Coaching agent, practice and progress](docs/coaching.md)
- [Permissions, consent and data lifecycle](docs/privacy.md)
- [Scheduling and notifications](docs/notifications.md)
- [System contracts, recovery and integrations](docs/contracts.md)

Start with the [first training session](docs/spec.md#first-training-session). For a concrete example of why the second angle can be misleading, read [checking an alignment](docs/media.md#checking-an-alignment).
