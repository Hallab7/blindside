# Blindside product specification

**Browser release requirements**

[Home](../README.md) · [Clients](platforms.md) · [Media](media.md) · [Coaching](coaching.md) · [Privacy](privacy.md) · [Notifications](notifications.md) · [Service](contracts.md)

## Product promise

An amateur footballer can turn their own match or training footage into repeated decisions. They can see what each camera showed, hear a coach’s case for another option, choose a cue and revisit it in a different situation. Every lesson leads back to evidence. Playback alone never earns credit for practicing a decision.

**Primary user.** An adult five-a-side, academy graduate, amateur club or pickup player with a phone. Start with decision-making for outfield players and goalkeepers. A solo player with existing footage gets value without recruiting a team. An invited adult coach can run a private roster of consenting players, review multiple matches, author exercises and assign them individually or to a group.

**Useful on day one.** Import a 20-second clip, mark where to pause and give a reason for the decision. See the outcome, mark the missed space and save a cue with a practice date. One camera suffices. With two, compare simultaneous points of view. Existing video may be the only material available.

**Useful in week four.** Search for previous situations by position, pressure, phase and cue. Compare a latest attempt with the first reflection. See separately what was tried on the pitch and what was only reviewed on a screen. Select the next unfamiliar example and decide whether to retire a cue.

[Follow the same pass across devices](worked-session.md) to see exactly which footage, answer and follow-up each person gets.

## First training session

1. **Join or start.** Sign up, recover an existing account or open a time-limited contribution invitation. Pick Player, Coach or both. Set a display name, dominant foot if desired, positions, time zone, preferred language and notification defaults. Skip optional questions. Confirm adult participation and recording terms. Provide an empty library, a clear “Use a video” action and a route back to a pending invitation.
2. **Set up Sunday training.** Create “Sunday small-sided game”, choose 5v5, attack direction for the period and a target such as “options before receiving”. Set date, team colors, periods and a next practice date. Invite a second camera or import files. Agree who may review, who may contribute and what may be exported. A roster is optional.
3. **Collect evidence.** Two consenting adults film from a touchline and behind the goal. Each records a common visual cue when practical. An observer taps a marker as the midfielder receives the ball. Keep rolling. The teammate submits their angle with an explicit grant. A local recording survives a lost connection.
4. **Prepare the lesson.** Blindside’s personal agent proposes overlap, highlights uncertain ranges and turns the marker into a draft. A coach checks the ball contact in both views, chooses the approach angle, sets the last safe frame and writes “What would you do before the next touch?” Preview exactly what the recipient will receive. A coach may pick a different moment from the full game.
5. **Commit.** The assigned player watches a short run-up. The picture stops before the pass. Replay, slow down or step back within the permitted portion. Draw a route, choose “turn”, add confidence and explain “I think I have space”. Save once. A player can say “I can’t tell” or skip. No automatic verdict.
6. **Reveal.** The first answer locks. Show that instant from the far side, then allow both angles to continue. The player sees a defender closing and a teammate available on the far side. Toggle the original mark and a coach’s alternative. Keep both explanations. Label the actual play separately.
7. **Build a habit.** Accept “check the far shoulder before the ball arrives”, choose a short exercise and schedule Thursday practice. A downloaded copy works on the bus. The next session offers a different example first. After the game, log “tried”, “no opportunity” or “unsure” and optionally attach a new clip.
8. **Return or leave.** Resume a pending upload or training decision anywhere. Change the practice date once. Superseded reminders disappear on connected devices. Export selected material, withdraw a clip, remove a coach, leave a team or close the account.

## Product map

| Place | Required work | Recoverable state |
| --- | --- | --- |
| Today | Next practice, incoming assignment, last open decision, preparation status and failed action | Continue exactly where the player stopped, including a local draft |
| Sessions | Schedule, capture, import, invite a camera, sort periods and angles, swap sides, synchronize, mark and trim | Source, segment, upload receipt, mapping version and last safe playhead |
| Studio | Author, preview, attempt, reveal, compare, annotate, discuss and export | Separate editor and recipient modes, drawing layer and revision |
| Practice | Private cue list, custom drills, assigned sets, offline packs, calendar, follow-ups and history | Queue position, last answer receipt and next due time |
| Team | Create, join and leave groups, choose a role, review requests, assign work and revoke access | Effective grant and expiry visible on each item |
| Library | Search sessions, moments, notes and tags. Filter by date, player alias, possession phase, angle, pressure, cue, review state and downloaded status | Saved filters, reusable playlists and recent history |
| Inbox and settings | Alerts, outstanding decisions, storage, devices, access history, connectors, exports, account and help | Event IDs, grants, quota, deletion state and device list |

## Scope and roles

The same person may be a player in one group and a coach in another. A persistent workspace switcher shows who owns the current material. A coach creates assignments in a team workspace using permitted clips. Each recipient’s attempt remains distinct. Responses stay personal until shared or until an explicitly accepted assignment specifies the coach as recipient. Never reveal one player's response to another by default.

A match supports multiple periods, stop-start recordings, warmups, extra time and a penalty series. A side switch changes labels from a chosen period onward. Preserve source coordinates. Coaching examples include a keeper deciding between a short pass and clearance, a defender stepping or holding, and an attacker weighing a cutback. Players can create custom choices. No universal success metric can describe all three.

The release requires a [responsive browser notebook](platforms.md), multi-angle and single-angle work, offline personal rehearsal, coach collaboration, export, accessible controls and account removal. A public website explains the product. A sample cannot satisfy a signed-in journey. Dedicated watch software, automated identity tracking, live broadcasting, referee decisions, medical advice, youth enrollment and player recruitment rankings are outside this release. Browser reminders use opt-in Web Push.

## Acceptance scenarios

| Scenario | Observable finish |
| --- | --- |
| One player, no coach | From a blank account in each supported browser, use one original video, answer a self-authored rehearsal, export a personal note and return next week. The second angle is never invented. |
| Two phones, bad connection | One upload pauses. The other is playable alone. After recovery the same session gains a second synchronized angle without losing its existing lesson. Republishing creates a new version. |
| Opposite directions | During the second period the right winger appears on the opposite side of the screen. Period labels update. Old strokes stay over the same pixels. |
| Coach and six players | Assign one lesson to six, revoke one before opening, let four commit, and leave one unstarted. The overview shows those exact counts. Nobody sees another response. |
| Unseen decision | A new recipient opens in a desktop browser, answers in a phone browser and compares in a tablet browser. The answer is immutable and the second view only becomes available after the commit. |
| Offline train ride | Download a permitted rehearsal, answer in airplane mode, restart and resume. Reconnect and reconcile exactly once. A withdrawn pack cannot upload a new attempt. |
| Personal history | A corrected cue changes future suggestions. A factual annotation remains attributed to its creator. The player can clear memory without losing their own original footage. |
| Withdrawal | Remove permission for camera B while an export is queued. The export stops, B disappears, a permitted A-only lesson can be reissued and the owner sees the affected items. |

## Definition of a complete product

A player using a supported browser can start with an empty account, create or import real material, author and take a decision, use the agent, manage a team grant, prepare offline practice, act on a reminder, search, export, recover and delete. A player needs no developer credentials. Release requires independent desktop and mobile browser results, measured field synchronization, verified partner calls and a tested restore. Results must identify build, platform, footage rights, test conditions and outstanding limitations.
