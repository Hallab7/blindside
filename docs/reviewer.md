# Reviewer exercise

On the local homepage, choose **Try the decision**, then **Start exercise** to watch the approach and commit to a choice before the reveal. **Watch full replay** plays the entire featured recording without signing in. The current clip includes broadcast replays. It supplies one source clock.

## Select a recording

1. Prepare a 720p review copy in the session editor. Choose a clip you have permission to show to visitors to your local app.
2. Run `npm run db:local -- up reviewer`. In a local JSON file, enter `question`, `options`, `outcome`, and the three integer millisecond offsets `startMs`, `cutMs` and `endMs`. Check the cut against the footage.
3. With FFmpeg available, run `node --env-file=.local/reviewer/service.env scripts/seed-reviewer.mjs <720.mp4> <decision.json>`. This imports the actual file and publishes the approach and reveal. Retain the returned lesson UUID. Re-running the same input is safe.
4. Save a JPEG frame as `showcase-poster.jpg` beside the selected 720p file. Example: `ffmpeg -ss 1 -i 720.mp4 -frames:v 1 -q:v 3 showcase-poster.jpg`.
5. In `.local/objects/development/project-showcase.json`, set `job` and `version` to the two UUID directories following `review-media/` in the clip path. Set `reviewerLesson` to the lesson UUID. Restart the development server. Removing this file disables the local showcase and its mounted exercise.

The development server serves the selected movie and poster at fixed URLs and checks that the source is still available. A fresh browser can play them without a notebook account. The mounted exercise uses separate reviewer database credentials, cookies and guest records. Reset starts a new guest and removes the previous first response.

## Verify or record

Open `/trial` on the running development service. With the service's environment and port, run `node --env-file=.local/development/service.env tests/browser/reviewer.mjs` to verify commit, reveal, reset and isolation. Run `scripts/record-reviewer.mjs` with the same environment to record the 90-second walkthrough and English captions in `.local/release/`. On a custom port set `BLINDSIDE_PORT` first. Keep recorded media local to the workspace unless separately cleared for distribution.
