# Deploy Blindside on Vercel

Import **Hallab7/blindside** at the repository root. The [project configuration](../vercel.json) builds one Linux image containing Next.js, the Node API, FFmpeg and ffprobe. The web service serves pages and `/v1` from the same origin. Vercel starts a media worker in the same production project using the same image and environment. Leave the framework, build and output overrides at their repository defaults. [Container runtime](https://vercel.com/docs/functions/runtimes/container) · [Daemons](https://vercel.com/docs/daemons)

## Connect PostgreSQL and email

1. Fill in the ignored root `.env` on your PC. For a new checkout, copy [.env.example](../.env.example) to `.env`.
2. In the Vercel project, open **Settings → Environment Variables** and import the populated values into **Production**. To test sign-in on a preview, add the values to **Preview** using its own database or database branch. A database cloned from another live environment includes that environment's binding. Start the preview with an empty database.
3. Deploy or redeploy after saving the settings. Migrations run at startup. The first configured deployment creates the schema using the supplied database login. A preview without the settings can display the public website.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your hosted PostgreSQL connection string including the database, user, password and provider TLS parameters. Use a direct or session-pooled URL. The login must own the dedicated schema or have permission to create and alter its tables. PostgreSQL 18 is the tested version. |
| `BLINDSIDE_SMTP_HOST` | SMTP hostname from the email provider. |
| `BLINDSIDE_DATABASE_CA` | For a provider with a private root CA, set this to its PEM certificate and use `sslmode=verify-full` in the connection URL. |
| `BLINDSIDE_SMTP_PORT` | `587` for STARTTLS or `465` for implicit TLS. |
| `BLINDSIDE_SMTP_USER`, `BLINDSIDE_SMTP_PASSWORD` | Provider-issued SMTP credentials. |
| `BLINDSIDE_MAIL_FROM` | An approved sender address, for example `Blindside <training@your-domain.com>`. |
| `BLINDSIDE_ORIGIN` | Optional custom HTTPS origin, without a trailing slash. Standard Vercel deployment, branch and production domains are recognized automatically when system environment variables are available. |

Sign-in codes arrive by email and expire after ten minutes. Request a code, sign in, create a notebook session, upload a permitted clip, prepare it for review and play the result. Opening the same session in a new browser session exercises the shared database.

## Media and jobs

PostgreSQL stores the notebook, upload parts, original media and rendered reviews. Browser video uploads use 4 MiB parts for larger recordings. Camera contributions and audio notes also split large requests. Video playback reads the requested byte range. Temporary decoder files use container scratch space. The database must have enough storage for originals, generated media, and transient copies during upload completion. Configure database backups and retain removal-journal records across point-in-time restores.

Background preparation, reminders and expiry run in the production daemon. Preview deployments can render an authorized review when its owner opens the session. The worker uses Vercel compute quota while running. Test your largest recordings against the selected plan’s scratch space, execution time and database capacity before relying on long-match imports. [Daemon availability and usage](https://vercel.com/docs/daemons) · [Function limits](https://vercel.com/docs/functions/limitations)

## Optional homepage film and guest exercise

Hosting starts with an empty notebook. A local clip on a PC does not travel with the Git repository. To feature a recording cleared for public viewing, upload it through the hosted notebook, prepare a review, then set `BLINDSIDE_SHOWCASE_JOB` and `BLINDSIDE_SHOWCASE_VERSION` to its ready job ID and exact version. The service rechecks the source before serving the movie or poster.

The separate guest exercise can use a second PostgreSQL database in the same hosting account. Set `BLINDSIDE_REVIEWER_DATABASE_URL` to its dedicated connection, seed it using the [reviewer instructions](reviewer.md) with `BLINDSIDE_ENV=hosted`, and set `BLINDSIDE_REVIEWER_LESSON` to the resulting ID. Use the same Vercel project and environment identifiers when seeding so the database binding matches. Redeploy after changing a selection.
