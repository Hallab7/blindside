# Installed apps, website and web application

[Product](spec.md) · [Media tools](media.md) · [Reminders](notifications.md) · [Access](privacy.md)

## Independent operation

Build an installable iPhone app, an iPadOS app with a tablet workspace, an installable Android app and a signed-in web application. Each must finish the same football workflow with an original account and material. Use a public website for discovery and support. Browser trials use separate data.

| Capability | iPhone | iPadOS | Android | Web app |
| --- | --- | --- | --- | --- |
| Acquire | Camera, Photos, Files, share extension | Camera, Photos, Files, drag and drop | Camera, system picker, content share | Webcam where available, file picker, drop and batch import |
| Align | Large jog controls, rotate for two panes | Dual viewers with independent frame wheels | Thumb controls, full-screen comparison | Keyboard stepping, waveform and time entries |
| Author and respond | Tap, drag, speak, type | Pencil, finger, keyboard, pointer | Touch, stylus, keyboard | Pointer, keyboard and text alternatives |
| Coach | Assignment, private comment, feedback and roster | Timeline, roster rail and annotation canvas | Team, drawing and cue editing | Multi-select clips, season, assignment and progress tables |
| Prepare | Device downloads and scheduled alerts | Download sets, local timers and alerts | App storage, transfer progress and channels | Explicit saved sets, reconnect queue and optional web push |
| Account | Recovery, connected devices, access, privacy, export and removal | Same independent controls | Same independent controls | Same independent controls |

Sign in, create and import, select a match, edit permissions, prepare a drill, answer, reveal, annotate, share selectively, search, recover work and delete from each platform. Fall back to file import when capture hardware is absent. Cross-device continuity is an additional journey. A phone never needs to unlock the desktop product.

## iPhone

Use a bundled SwiftUI app with AVFoundation capture, media picker, native playback, Files and share-sheet entry. A player opens Today with a prominent next action. Tabs lead to Sessions, Practice and Team. Library sits under Sessions. Alerts and account stay available in the header. A persistent plus button starts capture, import or a session. The record screen shows an unmistakable live indicator, remaining storage and a large marker control away from Stop.

Support one-handed portrait decisions, mirrored left-hand controls, landscape comparison, full-screen jog, external audio route changes, incoming calls and protected drafts after device lock. Never resume camera or microphone automatically. Stage background transfers from files. Reconcile completed parts after relaunch and offer a foreground fallback. An import extension stages an item locally until the user selects a workspace and confirms rights.

## iPadOS

Provide a dedicated workspace with a collapsible match navigator, two synchronized panes, an annotation inspector, a filmstrip and optional roster. Allow two independent scene windows, for example the first team and a personal notebook, with explicit scope per scene. Narrow split view collapses the inspector first, then tabs between angles. Preserve active tool, source frame, zoom and drafts on rotation, keyboard changes and resizing.

Use PencilKit or equivalent native input with pressure, palm rejection, lasso, erase, undo and redo. Finger pans by default when Pencil is active. Offer explicit finger drawing, keyboard commands and a button-driven alternative. Save original strokes alongside the portable vector format. Preserve stylus data across round trips. An external display can show a clean, authorized review with private notes and unseen angles withheld. Stop projection on lock, role change or withdrawal. Protect against a coach accidentally revealing the outcome to a group before individual choices.

## Android

Use Kotlin, Compose, CameraX, Media3 and scoped app storage. Handle picker grants that expire, persist permissible access or copy to app storage with informed space estimates. Use foreground progress for user-started long transfers, schedule deferred retries appropriately and restore after task eviction. Avoid double uploads after connectivity returns. Test gesture back, system file sharing, split-screen, rotation, process death, hardware decoding fallback, small-memory phones and tablet layouts. Provide visible pause and cancellation. A denied microphone affects sound only.

## Website and full web app

| Public route | Required result |
| --- | --- |
| `/` | Explain one real football decision in a few seconds, show an original still with permission and provide Start and Sign in. Never imply availability without evidence. |
| `/how-it-works` and `/coaches` | Explain filming, a one-camera alternative, angle verification, coaching, permissions and equipment. |
| `/download` | Actual supported versions, region and channels, verified install destinations, or explicit availability status and a web link. |
| `/privacy`, `/terms`, `/accessibility`, `/support` | Describe capture, retention, reporting, opt-outs, accessibility, help, account removal and a nonmember withdrawal path. |
| `/join` | Explain an invitation before accepting. Handle expiry or wrong account without showing private media. |

Authenticated routes under `/app` cover Today, sessions, capture, studio, practice, library, team, inbox, device settings, storage, billing limits, account and help. Restore return locations after sign-in and check access before resolving a deep link. Support browser history, tab reload, direct URL entry and multiple signed-in tabs. Do not put media credentials in navigation history. Prevent recording twice from two windows.

Use responsive React with keyboard-first editing, drag and drop, native media where possible, upload controls and visible background status. A full game needs list virtualization, zoomable markers, fine stepping and multiselect actions with undo where permitted. Space plays, arrows step, Shift with arrows moves by one second, M marks, Escape exits tools. Disable shortcuts while typing and offer command help. After sign-out, clear private caches. Closing a tab may suspend transfers. Restore from persisted state or request the original file again and verify it. Confirm available local capacity before a download. Offer explicit online review when persistent offline storage is unavailable.

## Continuity and accessibility

- Save a checkpoint with owner, workspace, mode, decision version, permission phase, permitted playhead, active angle, layers, draft and last accepted revision. On another device, resume the newest accepted point. Mark local changes as pending. Opening a task never rewinds a newer accepted answer.
- Handle loading, no material, incomplete import, quota, permission denied, pending approval, partial sync, offline, content removed, provider outage and outdated client with a specific safe action. Avoid blank players and endless spinners.
- Support large text, contrast, color-independent player markers, reduced motion, adjustable playback, visible focus, keyboard-only use, VoiceOver, TalkBack, captions, editable descriptions and alternatives for dragging. Target WCAG 2.2 AA on the web. Keep the reveal boundary in captions and descriptions. Offer verbal or text explanations where the image alone is insufficient.
- Provide localized dates, zone names, 12/24-hour clocks, translated labels and editable team terms. Support right-to-left text without mirroring the pitch. Test long names and multilingual response notes. Editing an English transcript must never erase original audio.
- Release compatibility targets are iOS and iPadOS 17+, Android 10+, current and previous major Chrome, Edge, Firefox and Safari, plus current mobile Safari and Android Chrome. These are test targets pending measurements. State any actual limitations before offering an install.
