# Optional connected services

The local notebook runs with PostgreSQL, private local media and FFmpeg. Partner transports are disabled until configured. The development mailbox is local. Reviewer trials have a separate database and an optional email-free entry.

## Personal preparation

Local preparation runs with the service even after the browser closes. Choosing the Sprite runtime requires `SPRITES_TOKEN`. It uses the official Fly SDK, creates or reuses a name derived from the account ID and sends bounded candidate identifiers and timing ranges to that Sprite. The scheduler checks eligibility again before publishing and whenever the player opens the resulting set. See [Fly's Sprite guide](https://docs.sprites.dev/working-with-sprites/).

For optional partner calls, `BLINDSIDE_CONNECTORS` is an operator-provided JSON map keyed by internal account UUID. Each entry can contain `box`, `boxUpload` and `deepgram`. Give each entry the HTTPS `gateway` returned for the authorized account's restricted connector. For Box reads add a `files` array of approved file ID strings. For uploads add a `folder` string containing the approved destination folder ID. The read gateway targets the Box API and the upload gateway targets the Box upload host. The application checks file versions and range boundaries. Use the authenticated Box readback to verify the destination in a live rehearsal. Raw partner credentials stay in the provider's control plane. [Fly connector discovery](https://docs.fly.io/sprites/sprites-2/connectors) · [Box downloads](https://developer.box.com/guides/downloads/file)

Deepgram uses a separate, explicit owner approval for a single audio note. A caller can correct the returned transcript before saving a reflection. Submitted work with an uncertain result is recorded for follow-up. The application checks the operation and input identity before contacting the provider again.

## Notifications

A user enables alerts per installation and event class. The service observes quiet hours, one primary device with optional mirrors, event cancellation and prior delivery receipts. Remote copy is generic. An accepted provider receipt is recorded as sent. Inbox acknowledgment is a separate action.

| Transport | Service configuration |
| --- | --- |
| Web Push | `BLINDSIDE_VAPID_PUBLIC`, `BLINDSIDE_VAPID_PRIVATE`, `BLINDSIDE_VAPID_SUBJECT`. Production requires a secure browser origin. |
| APNs | `BLINDSIDE_APNS_KEY_FILE`, `BLINDSIDE_APNS_KEY_ID`, `BLINDSIDE_APNS_TEAM`, comma-separated `BLINDSIDE_APNS_TOPICS`. Sandbox is the default. A distribution environment can set `BLINDSIDE_APNS_PRODUCTION=1`. |
| FCM | `BLINDSIDE_FCM_PROJECT` and an authorized Google application credential file through `GOOGLE_APPLICATION_CREDENTIALS`. |

The native schedule screen registers the installation after the player picks event classes, quiet hours and a primary device. The Apple pilot target includes a push entitlement. Configure its matching App ID and provisioning profile before signing. For a sandbox pilot, use the development entitlement and sandbox service endpoint together. For Android, supply the matching Firebase Android app resources in the flavor source set (including `google_app_id`, `google_api_key`, `project_id` and `gcm_defaultSenderId`). The local builds use the inbox and OS-scheduled timer reminders without these resources.

Live partner and remote notification receipts remain open. [Apple registration](https://developer.apple.com/documentation/uikit/uiapplication/registerforremotenotifications()) · [Android client setup](https://firebase.google.com/docs/cloud-messaging/android/client)
