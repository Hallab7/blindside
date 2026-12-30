# Website and browser notebook

[Product specification](spec.md) · [Local development](development.md) · [Release evidence](release-readiness.md)

| Public route | Required result |
| --- | --- |
| `/` | Explain one real football decision in a few seconds, show an original still with permission and provide Start and Sign in. Never imply availability without evidence. |
| `/how-it-works` and `/coaches` | Explain filming, a one-camera alternative, angle verification, coaching, permissions and equipment. |
| `/privacy`, `/terms`, `/accessibility`, `/support` | Describe capture, retention, reporting, opt-outs, accessibility, help, account removal and a nonmember withdrawal path. |
| `/join` | Explain an invitation before accepting. Handle expiry or wrong account without showing private media. |

Authenticated routes under `/notebook` cover Today, sessions, capture, studio, practice, library, team, inbox, device settings, storage, billing limits, account and help. Restore return locations after sign-in and check access before resolving a deep link. Support browser history, tab reload, direct URL entry and multiple signed-in tabs. Do not put media credentials in navigation history. Prevent recording twice from two windows.

Use a full-width header with section links on desktop and a menu on narrow screens. The previous notebook URLs redirect to the corresponding pages.

Use responsive React with keyboard-first editing, drag and drop, native media where possible, upload controls and visible background status. A full game needs list virtualization, zoomable markers, fine stepping and multiselect actions with undo where permitted. Space plays, arrows step, Shift with arrows moves by one second, M marks, Escape exits tools. Disable shortcuts while typing and offer command help. After sign-out, clear private caches. Closing a tab may suspend transfers. Restore from persisted state or request the original file again and verify it. Confirm available local capacity before a download. Offer explicit online review when persistent offline storage is unavailable.

## Continuity and accessibility

- Save a checkpoint with owner, workspace, mode, decision version, permission phase, permitted playhead, active angle, layers, draft and last accepted revision. On another device, resume the newest accepted point. Mark local changes as pending. Opening a task never rewinds a newer accepted answer.
- Handle loading, no material, incomplete import, quota, permission denied, pending approval, partial sync, offline, content removed, provider outage and outdated client with a specific safe action. Avoid blank players and endless spinners.
- Support large text, contrast, color-independent player markers, reduced motion, adjustable playback, visible focus, keyboard-only use, VoiceOver, TalkBack, captions, editable descriptions and alternatives for dragging. Target WCAG 2.2 AA on the web. Keep the reveal boundary in captions and descriptions. Offer verbal or text explanations where the image alone is insufficient.
- Provide localized dates, zone names, 12/24-hour clocks, translated labels and editable team terms. Support right-to-left text without mirroring the pitch. Test long names and multilingual response notes. Editing an English transcript must never erase original audio.
- Release compatibility targets are current and previous major Chrome, Edge, Firefox and Safari, plus current mobile Safari and Android Chrome. See the release record for measured browser coverage.
