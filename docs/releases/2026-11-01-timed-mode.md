# Timed drawing and mode navigation release

Status: local changes prepared for review. The latest full checks, browser suite and build have not been run by the agent. Nothing was committed, pushed, migrated or published by the agent.

## What ships together

- Three three-minute timed rounds, expanding prompts, keep/fresh choices, pause, local recovery and independent daily participation.
- An animated, accessible timer that respects reduced motion; older unfinished two-minute drafts gain the extra minute once.
- Home's timed-game hero and side-by-side gallery previews above Michael's notes.
- `/draw` mode chooser, `/untimed` for the original daily game, and `/untimed-gallery` for its archive. Existing prompt, rating, personal-gallery and drawing URLs remain supported.
- Timed gallery groups ordered by newest prompt date, with one date/prompt heading per group, pagination that merges groups, and compact artist/expand controls. Expanded dialogs contain sharing actions.
- A square trio card with numbered images in a 2×2 layout, abbreviated captions, creator/date and horizontal gradient branding. Readable trio URLs retain full IDs and use creator-specific wordmark metadata.
- Untimed cover-artist attribution, shared rendering helpers, updated routing, documentation and test coverage.

## Before committing

Run from the repository root:

```powershell
npm run check
npm run test:browser
npm run build
```

The browser suite uses local fixtures, not a running server or a production database. Inspect failures before committing; earlier timed-only successes do not validate the current full working tree.

Restart the local server after these backend/template changes. Check home, `/draw`, both galleries, a complete timed game, draft recovery, grouped pagination and expanded sharing on a phone and desktop. Confirm the original untimed draft/submission flow and free draw still work.

Review `git diff` and `git status --short` before staging. Source, migrations, tests, release notes and the announcement draft belong in the commit. Local credentials, `dist/`, dependencies and browser output remain ignored. Preserve any unrelated local edits.

Suggested commit message: `Add timed drawing game and refresh mode navigation and galleries`

## Database and deployment

Verify that `015_timed_game.sql` has been applied to the database used by the intended deployment. Vercel's build does not run migrations. If migration is still needed, Michael runs `npm run db:migrate` against the reviewed target; do not change production data as part of preparing this commit.

No new dependency, environment setting or storage service is required. New page routes and public modules are registered in both the local server and Vercel configuration.

Timed entries remain outside untimed ratings, streaks, personal-gallery queries, guest-to-account transfers, and the current admin drawing/report queues. See [timed-mode scope](../TIMED-MODE.md#scope-boundaries) when deciding the rollout audience.

## Publish Michael's note after the feature is live

The publish-ready copy is in [three little drawings](../announcement-drafts/three-little-drawings.md). Its first heading supplies the title, the short-description section supplies the homepage preview, and only the message section belongs in the announcement body.

Use the existing `/admin` announcement editor to save a draft, preview both the message and home description, and publish once the new routes are deployed and working. Repository Markdown files are editorial source material; committing or deploying this file does not create a database announcement. Check that the new note appears on Info and below the galleries on home. See [announcement workflow](../ANNOUNCEMENTS.md).
