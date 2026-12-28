# Reviewer exercise

The exercise runs in a separate PostgreSQL database and private media directory. Each start creates a fresh temporary player. Reset deletes the previous reviewer account and its first answer. The two perspectives are original illustrations rendered from the same positions and source clock.

## Run locally

1. Bring up the reviewer database with `npm run db:local -- up reviewer`.
2. Generate the two silent clips with `python scripts/make-reviewer-fixtures.py .local/reviewer-fixtures --ffmpeg <ffmpeg-executable>`. The script requires Pillow.
3. Set `BLINDSIDE_FFMPEG` to your FFmpeg executable. Run `node --env-file=.local/reviewer/service.env scripts/seed-reviewer.mjs .local/reviewer-fixtures`.
4. Build the website with `npm run build:web`. Set `BLINDSIDE_TRIAL_ONLY=1` and start `node --env-file=.local/reviewer/service.env service/start.mjs`. Open `http://127.0.0.1:4313/trial`.
5. Run `node --env-file=.local/reviewer/service.env tests/browser/reviewer.mjs` to check reset, account isolation, the reveal gate and second-angle playback.

To capture the walkthrough from the running reviewer app, run `node --env-file=.local/reviewer/service.env scripts/record-reviewer.mjs`. It plays the original exercise, records a first response, changes camera, saves a reflection and resets. The script writes a silent MP4 with selectable English captions and a separate WebVTT file under `.local/release/`.

## Ninety-second walkthrough

| Time | Reviewer action |
| --- | --- |
| 0–15 s | Start the exercise. Watch the approach to the receiver and pause as needed. |
| 15–40 s | Choose a next action, give a reason and commit. The text controls work with a keyboard. |
| 40–65 s | Read the recorded outcome. Switch cameras and inspect the support player's run from the far side. |
| 65–90 s | Add a reflection and reset. The next player receives a blank decision. |

The exercise demonstrates phase-limited media and the Blindside decision service. It uses a generated clock reference. Independent field synchronization, live partner calls, a juror trial and event submission remain unverified. No submission has been made.
