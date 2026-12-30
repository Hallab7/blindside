# Local development

The first implemented operation creates a private session in PostgreSQL. Its OpenAPI 3.1 description is in [the session contract](../contracts/openapi.json). The browser’s TypeScript types are generated from the schema. The web submitter keeps the original command and operation ID when the service cannot confirm acceptance.

## Run the contract checks

Use Node 24.11.1 and PostgreSQL 18.3. Run the following from the repository root.

```sh
npm ci
npm run check:contracts
npm run typecheck
npm run test:local
```

The local test runner starts a password-protected disposable PostgreSQL cluster on loopback and shuts it down after the suite. Put the PostgreSQL tools on PATH or set `PG_BIN` to their bin directory. On Windows, for example, set `$env:PG_BIN = 'C:/Program Files/PostgreSQL/18/bin'` in PowerShell. CI can instead set `BLINDSIDE_TEST_DATABASE_URL` for an isolated database and run `npm test`.

Run `npm run generate` after a wire schema change and commit the generated types. An incompatible required field or clock representation requires a new schema version and an explicit upgrade path. The v1 reader rejects other versions and callers retain their original draft.

## Local environments

Run `node scripts/local-database.mjs up development` to initialize or reopen the persistent development database. Use `down development` to stop it while retaining the data. Each profile has its own loopback cluster, database role, credentials and private object directory under the ignored `.local/` folder. The service checks the actual connected database identity and applies migrations in a transaction. Set `PG_BIN` if PostgreSQL is outside PATH.

| Profile | PostgreSQL port | Database and role | Environment name |
| --- | --- | --- | --- |
| development | 55432 | blindside_development | development |
| verification | 55433 | blindside_verification | verification |
| pilot | 55434 | blindside_pilot | pilot |
| reviewer | 55435 | blindside_reviewer | reviewer |

The environment tests create and drop their own databases and roles inside the disposable test cluster. Use a dedicated test cluster for `npm test`.

## Run the notebook

After `npm ci`, run `npm run db:local -- up development`, then `npm run build:web` and `npm start`. Open [the local notebook](http://127.0.0.1:4310). For web editing, `npm run dev` starts the development server.

Use an address under your control. The development and verification profiles deliver sign-in codes to local files by default. After requesting a code, open `.local/objects/development/development-mail/<message-id>.json` and enter its code in the sign-in form. The sign-in form shows the exact file path and lets you copy it. Requesting a new code updates the path. The file is readable by the local developer and its contents expire for sign-in after ten minutes. Pilot and reviewer configurations require an explicitly configured TLS SMTP transport using `BLINDSIDE_SMTP_HOST` and `BLINDSIDE_MAIL_FROM`. Provider and hardware validation are still pending.

Create a private session, select an authorized MP4 or WebM of up to 32 MiB, confirm the storage permission and mark a time in the recording. The first upload implementation stores originals in the profile's private directory. A browser playback note uses microseconds on that recording's playback clock. Frame-verified synchronization belongs to a later milestone. Automated tests use a six-second synthetic fixture under `tests/fixtures/`.

## Browser verification

Initialize the separate verification profile and start `node --env-file=.local/verification/service.env service/start.mjs`. Install the browser with `npx playwright install chromium`. Run `node --env-file=.local/verification/service.env tests/browser/week-one.mjs` from a second terminal. The test exercises the production web build and writes desktop and mobile screenshots to `.local/browser-evidence/`.

## Team and contributor workflows

Teams and invitations opens the roster and private offers for the signed-in account. A manager can invite adults by role and season, remove a member or transfer responsibility after a recent sign-in. The owner of a recording can grant named members a trimmed review. Membership changes apply at every read.

For camera contributions, install FFmpeg with libx264 on the service host and put it on PATH, or set `BLINDSIDE_FFMPEG` to its executable. Each invitation is scoped to a recipient, session, period and camera angle. The contributor approves a range and expiry, and chooses whether to include audio. The local service renders just that range for the host. Accepted contributions are available in the original notebook. Withdrawing removes the service copy and its playback access.

## Full recordings and review media

To show a selected clip on the home page without sign-in, follow [the showcase setup](reviewer.md). The local service reads the chosen job and version from `project-showcase.json` in its private storage. The separate `project-review.txt` preference selects the owner’s session-library clip. Public builds contain no match video.

Inside a session, **Import a full recording** accepts a private MP4, MOV or WebM up to 20 GiB and 180 minutes. Select the same file after a pause to resume verified 4 MiB parts. The service inspects the assembled movie before attaching it. The timeline supports separate period clocks, attacking direction, marker correction and undo. Camera capture in a supported browser retains local fragments for later import.

In **Add a recording**, select the original once. The form shows its size and offers **Import full recording** for larger files. To resume after leaving the page, select the same original again. Short clips prepare source frames automatically. For larger files, **Prepare source frames** starts the index and silent 360p and 720p previews. Frame controls become available as soon as the index is ready. FFmpeg is required on the service host. The worker uses the packaged FFprobe on Windows and the system ffprobe on other hosts. `BLINDSIDE_FFPROBE` can select a compatible system installation. Reopening review media checks the current source grant. Unfinished uploads expire after 48 hours of inactivity.

## Browser draft recovery

Decision questions, choices, timings and unsaved notebook reflections are saved in the current browser tab. Return with the same account and recording to restore a draft. Confirm the outcome-clue check again after a reload. Publishing the decision or saving the reflection clears its draft.
