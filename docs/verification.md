# Milestone 1 verification

Blindside's first milestone covers enrollment, recovery and a private recording that the same player can reopen in the browser. The development build uses a local PostgreSQL database and a private file store. The video fixture is a six-second silent football animation created for this project.

| Surface | Observed result | Evidence |
| --- | --- | --- |
| Shared service | All 13 tests passed. They cover clock units, schema compatibility, concurrent retries, access checks, private reads, recoverable uploads and separation between environments. | [Contract and PostgreSQL checks](https://github.com/Hallab7/blindside/actions/runs/52276713253) |
| Web | Chromium entered through the public site, created and reopened a private session, played the clip, marked two seconds and renamed the session. Sign-out protected the original deep link. The owner recovered an unsent draft after switching to a contributor account in the same tab. | [Production browser journey](https://github.com/Hallab7/blindside/actions/runs/52276713168) |

Tests use the isolated verification database and local development mailbox. A field pilot still needs independent players and a live email delivery check. [Build and run instructions](development.md) · [Current release evidence](release-readiness.md).
