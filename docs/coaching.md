# Decisions, coaching and practice

[Product](spec.md) · [Media](media.md) · [Access](privacy.md) · [Service](contracts.md)

## Two modes of practice

**First decision.** A coach assigns an example to a player with no permission to the full source and no recorded exposure to the answer. Require connectivity to commit and unlock. Someone may remember a real match. “First” describes the first recorded answer under those conditions.

**Rehearsal.** A player can use their own footage, replay a known moment or practice offline with a downloaded outcome. Use the same interaction and mark the attempt as rehearsal permanently. Granting full footage access or viewing a replay before commitment removes eligibility for a first decision. Never upgrade retroactively.

## Decision history

| State | Allowed | Prevent |
| --- | --- | --- |
| Draft | Trim, choose frame, role, prompt, response type and audience. Preview as recipient. | Assignment access to raw edits |
| Published | Freeze source versions, mapping, prompt, permitted media and consent references. Invite recipients. | Editing the lesson underneath an answer |
| Started | Replay, step back, mark a point or run, type, choose a move, set confidence, record a reason or say “Unsure”. | Hidden frames, earlier reasoning and coach answers |
| Committed | Save one immutable initial response per attempt. Return the same receipt on retry. | Replacing the answer from a second device |
| Revealed | Inspect the same instant, then continue the play. Record a reflection or alternative line on a separate layer. | Treating the actual outcome as the best choice |
| Follow-up | Accept, rewrite or dismiss a cue. Schedule a new rep, archive or export. | Losing access to an allowed answer because a streak stopped |
| Unavailable | Explain expiry, reissue, withdrawal or deletion. Preserve separable personal notes only when permitted. | Reopening an obsolete media grant |

Skip leaves the outcome closed. “Show me anyway” records a pass, marks exposure and opens a rehearsal if permitted. Preserve the first response during later attempts. In timed practice count active foreground time after the final frame is visible. Suspend on interruptions. Offer untimed practice and skip. Never rank reaction times across devices.

## Personal agent

A personal Fly.io Sprite prepares work in the background under explicit grants. Show each job’s sources, status, pending actions, error and next scheduled check. Let the owner pause preparation, disconnect one source or rebuild from accepted revisions after a restart.

| Trigger | Agent action | Control and fallback |
| --- | --- | --- |
| Footage arrives | Inspect streams, propose overlapping intervals, identify gaps, prepare proxies and candidate moments around markers. | An authorized editor can correct timing or stay with one angle. Offer a contact sheet for unmarked games. |
| Authoring | Cut draft approaches, flag duplicates, check hidden material and propose neutral questions by position. | Editor verifies the frame and publishes. Leave failures editable. |
| Reveal | Assemble original response, observed event, permitted coach comments and possible cues. | Separate “In the video”, “Your account”, “Coach’s suggestion” and “Next rep”. Tap each source. |
| Question | Compare named situations using authorized timestamps and notes. | Say “I don’t have a view of that run” when evidence is absent. Offer to ask a coach. |
| Upcoming practice | Find a fresh example, prepare permitted copies, suggest a cue and a short exercise. | Reorder, replace or pause a set and choose a shorter one. Never cache an unseen outcome. |
| Session ends | Ask whether the player got a chance to try the cue. | No response stays unknown. The player chooses whether to keep the cue. |

### Coaching boundaries

Reference the exact decision, media revision, permitted interval and author. Use observable events, approved labels and editable drill templates. Never infer gaze, intent, injury, identity, measured distances, effort, offside or professional ability. Opposite-side visibility cannot establish the player's field of view. Conflicting angles call for a question. Model-generated phrasing needs a visible label. The agent may draft and prepare. A person publishes, assigns, exports and shares.

A coach tags two clips “weak-side runner”. The player says “I had no option on my left”. After reveal the agent can point to a coach's arrow in camera B at 03:12.600 and ask “When could you check that side?” The player may explain that a defender blocked the lane. If they reject this comparison, unlink and suppress it. When B is withdrawn, remove the dependent visual claim, index entry and reminder content.

Voice is optional. Record up to 90 seconds of explanation with microphone permission, stop, replay, discard, language and an editable transcript. Ask separately before a selected clip goes to a speech service. Retain corrections as revisions. Allow deleting audio without deleting a permitted personal note. No automatic upload of sideline ambience. Provide typing, captions and system read-aloud, with coach feedback withheld until reveal.

## From screen to pitch

A plan names a role, goal, cue, author, date, exercise, duration, repetitions, space, partners and optional demonstration. Use user-started interval timers with sound or haptics, pause, extend, skip and finish. The phone can stay on the sideline.

| Situation | Question | Exercise | Follow-up |
| --- | --- | --- | --- |
| Midfielder under pressure | Turn, set back or switch? | A partner signals a side before feeding. Call it and pass through the chosen gate. Swap after five. | Link the cue to a new match clip. |
| Wide attacker | Drive, shoot or cut back? | Vary timing of near and late runs. | Did the player notice the later option? Preserve disagreement. |
| Defender in a 2v1 | Step, delay or protect the lane? | Walk through three starting positions with teammates. | Compare when the second attacker becomes available. |
| Keeper building out | Which option remains as the press moves? | Change the available target before each roll. | Record the signal that changed the choice. |
| Solo player | What else was possible? | Draw three lanes, rehearse a scan and call the available lane before replay. | Keep rehearsal distinct from a match observation. |

Default to a five-minute set of up to three moments. Filter by current purpose, rights, position, valid time range, exposure and available duration. Prefer an unseen example of the active cue, then a different period or opponent, then a due rehearsal. Deduplicate by source interval even across alternate edits. If none match, offer an exercise or ask for footage. Propose repeats after two and seven local days. Respect rest days, dismissal, end dates and changes to team access.

## Team and progress

Coaches create a club, season, squad and groups, invite individual adults, schedule sessions, build a playlist, assign by role, set due dates, see authorized responses and provide post-commit feedback. Resolve recipients explicitly at publication. Never grant historical access on join. Players can question a coach privately, resolve a thread, mute, report abuse, leave and retain permitted personal history.

Show denominators for assigned, started, committed, skipped, withdrawn, reviewed and attempted on the pitch. Separate first answers, rehearsals and reported field outcomes. Count one first eligible response per player and version. Show “Unsure” separately and exclude it, skips and withdrawals from accuracy denominators. Only a coach-defined rubric can score a choice. Allow multiple valid choices and explain the criterion. An open prompt has no automatic score. Require two comparable attempts for a trend. Avoid team leaderboards.

Memory is opt-in, separated by owner and team, with inspectable links to source material. Pin, edit, expire, forget or disable. Recompute suggestions after corrections. Start with role templates and the player's own approved labels. Core practice works without a language model or vector service.
