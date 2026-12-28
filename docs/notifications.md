# Scheduling, timers and the inbox

[Clients](platforms.md) · [Practice](coaching.md) · [Service](contracts.md)

Every event has a durable inbox entry where appropriate, an allowed destination, a responsible producer, a deduplication key and a cancellation rule. Ask for system permission only after a player chooses a reminder. Invitations, coach communication and optional personal practice have separate controls. No promotional notifications. No auto-posts.

## Event catalogue

| ID | Producer and trigger | Default and action | Close or replace |
| --- | --- | --- | --- |
| N01 | Organizer creates or changes a session | Inbox, opted-in local preparation reminder 60 min before. Open kit and camera checklist. | Reschedule, cancel, decline or leave |
| N02 | Host invites a camera or coach invites a player | One private invite. Review terms and accept or decline. | Used, withdrawn or expired |
| N03 | Device pauses a transfer, loses a permission or lacks storage | Local progress and actionable inbox issue. Resume on Wi-Fi, choose a file or clear space. | Completion, cancel or expiry |
| N04 | Agent finds alignment needs attention | One editor alert per mapping revision. Open common event comparison. | Verified, replaced, single view selected or media removed |
| N05 | Agent finishes a permitted set, proxy or angle | Group related completions. Open current session. | Opened or invalidated |
| N06 | Coach publishes a drill | Inbox and optional push. Start or decline. Optional due reminder one day before if still open. | Attempt accepted, withdrawn or due date changed |
| N07 | Coach replies, resolves a request or asks for more context | Bundle by thread for ten minutes. Open authorized discussion. | Read, muted, removed or resolved |
| N08 | Player schedules practice or a cue becomes due | Opt-in local reminder. Start, snooze 15 minutes, reschedule or skip. | Started, skipped, edited, paused or superseded |
| N09 | Player starts an interval | Active timer, optional sound, haptic and local completion cue. Pause, extend, finish. | Timer stopped, ownership transferred or next interval started |
| N10 | Scheduled session ends | Optional follow-up 30 minutes later. Log tried, unsure or no chance. | Answer, dismissal or 24 hours |
| N11 | Pack is nearing expiry, incomplete or invalid | In-app status and optional reminder while online. Refresh before travel. | Renewal, removal, new version or revocation |
| N12 | Export completes or cannot finish | Private inbox. Authenticate to save, resolve permissions or retry. | Download, expiry, withdrawal or cancellation |
| N13 | Grant expiry warning, grant changes, device joins, deletion or recovery changes access | Essential in-app record and eligible account alert. Review current access. | Acknowledged. Keep non-content audit record within limits. |

## Device behavior

- **iPhone and iPad.** Schedule authorized local events and use APNs for changes and server results. Reconcile pending and delivered IDs on foreground, significant time changes and device enrollment. Use native timer controls. Show the next successfully scheduled time and permission state. Avoid promises of a critical alarm or guaranteed background execution.
- **Android.** Provide channels for practice, team, transfers, timing and account. Handle denied runtime permission and channel overrides. Use local scheduling, active timer UI, FCM and recoverable work. Use inexact reminders unless a separately reviewed exact capability is appropriate and granted. Rebuild eligible schedules after reboot. Handle battery restrictions and force-stop with an honest status.
- **Web.** Keep an inbox, page timer and optional service-worker push on supported browsers with consent. Explain suspension and tab closure. No promise that a closed tab can sound an alarm. Deduplicate open tabs and update the active page after an action elsewhere.
- **Paired watches.** Validate mirrored Apple Watch and Wear OS alerts with host settings on and off. Offer supported low-risk actions such as snooze. Require the host for viewing film, granting consent or sharing. Label any action requiring the phone. No standalone watch application is assumed.

## Timing and reconciliation

Store the training venue’s zone, intended local date and time, recurrence rule, exceptions, resolved UTC instant and revision. A match stays fixed to the venue. A personal recurring reminder follows the player's zone only if chosen. Preview DST changes, move a nonexistent time to the next valid minute and confirm earlier or later for a repeated time. Edit one instance or future series. Default quiet hours 21:00–08:00 local, configurable. Defer nonurgent prompts to the next allowed slot and drop those past their deadline. A running timer uses the player’s explicit settings.

Each notification key combines principal, event class, entity version, occurrence, channel and device. Each action additionally references an operation ID and expected state. Keep one designated primary reminder device for a personal schedule with optional explicit mirrors. When the server also learns of a locally scheduled reminder, suppress duplicate pushes for that installation. Reconcile schedule ownership on transfer. Push delivery is best effort. A stale alert on a disconnected device may still fire. Recheck permissions, purpose and version before showing any detail.

Use monotonic elapsed time during an active interval and persist an end instant, pause remainder and current owner. Recompute on wake. Require acknowledgment before another device takes over. A disconnected timer may continue locally. On rejoin discard superseded alerts and keep one completion record. A clock jump or restart requiring confirmation must show the uncertainty. Never silently restart a finished set.

Default lock-screen copy is generic, for example “A practice update is ready”. Omit names, scores, answers, video stills and sensitive team details. Tapping on a different account opens account selection. Revocation removes details and cancels pending requests where reachable. Denial leaves a fully usable inbox with settings guidance. Track scheduled, sent, acknowledged and acted separately. A provider receipt cannot establish that a player read a notification.
