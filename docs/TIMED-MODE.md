# Three little drawings

The second daily game lives at `/timed`; `/timed-gallery` presents each published trio together. Untimed daily drawings, limits, streaks and free draw remain independent.

Home now features timed play. The top-nav **draw** link opens `/draw`, with timed first, then the original daily game at `/untimed`, then free draw. `/gallery` emphasizes timed trio previews above a separate untimed section; its previews load independently. The untimed archive lives at `/untimed-gallery`, while historical drawing/rating/gallery query links remain supported. This navigation change requires no database migration.

Each Eastern prompt date has one authored three-stage prompt: a subject, an action, and an additional condition. The initial calendar contains 14 curated trios in a deterministic rotation in `src/timed-game.js`. Expand this calendar by appending authored trios; the shared `sketchlet_timed_prompts` row preserves each started day's expansions for everyone across later calendar updates. Entries also retain their prompt snapshots.

Players have five minutes per round. The white flag beside the timer finishes the current round early, saving its snapshot and moving to the between-round or final review without the timeout animation. Between rounds players choose to continue the existing document or start blank, then explicitly start. Continuing retains editable strokes and the background but begins a new undo history on reload. Earlier round images are immutable snapshots. At zero, the active stroke finishes at its last accepted sample and drawing locks before a short completion animation; reduced motion skips it. Older unfinished two- and three-minute drafts receive the difference up to five minutes once when reopened, preserving time already spent. Completed snapshots remain final.

The countdown uses monotonic elapsed time rather than counting interval callbacks. It pauses manually, when hidden, on window blur and when leaving. Returning and reloading require explicit resume. The active document, completed PNGs, round, phase and remaining time are saved together in IndexedDB after document edits and once per second while running. Abrupt browser/device termination can lose up to the latest checkpoint and an unfinished stroke, as browser shutdown cannot guarantee asynchronous writes. Web Locks prevent simultaneous play of one session in multiple tabs; unsupported browsers cannot start a timed game. Draft storage is required for starting.

The server reserves one row per owner and Eastern date. This is daily participation, not verified timing. A registered unfinished session can finish and publish after midnight, remaining attached to its original date; the new day's game is independent. Earlier unfinished games appear on the entry screen. Missing local session data cannot restart a reserved game; drafts do not sync across devices. A published trio remains available by link across devices.

Publication is explicit and final. The three 1200px PNGs upload in separate bounded requests, each validated and re-encoded by the existing Sharp pipeline. The first accepted object for each round wins; retries do not replace it. Only after all three keys exist can publication expose the trio or its image endpoints. Uploads and publication use the existing identity resolution, origin policy, and rate limits. Unique object names and conditional database updates protect concurrent retries and publication. Cleanup removes only explicitly unreferenced uploads; ambiguous database failures retain objects for reconciliation, following existing daily submission policy.

Gallery pagination uses the prompt date and UUID together, avoiding duplicate-date skips. All prompt/name text is inserted using text nodes. Share cards are generated locally and can be downloaded before publication. Image sharing uses native file sharing or clipboard support when available; download remains the fallback. Public links use the site's wordmark social preview, rather than uploading card images.

Share cards use a square 1200×1200 canvas with a 2×2 layout: round 1 top left, round 2 top right, round 3 bottom left, and creator/date/branding bottom right. Each drawing is 440px square before the shared optical inset, with rounded frames and a numbered, shortened incremental caption beginning 20px beneath it. The first two captions end with ellipses; inserted adjective conditions have explicitly authored short labels. There is no separate bottom text. The lavender background, Unkempt caption fitting, gradient wordmark and preview dialog match untimed sharing; branding is horizontal within its quadrant. Readable `/t/prompt-slug~compact-id` links preserve every UUID bit through the shared drawing-link helpers; legacy `/timed-gallery?entry=UUID` links remain valid and open the canonical address. Server-rendered metadata credits the creator and final prompt, checks publication, and retains the shared wordmark preview image.

The timed gallery link lives with the shared footer links. Gallery play/browse actions sit in a padded row below the drawings, outside the heading strip. During play, large high-contrast countdown numerals sit on a cream inset panel. A small rocking pencil follows the remaining ink bar; pause stops the rocking, and reduced motion removes animation and transitions. The same timer moves between desktop, mobile and full-screen controls.

Homepage gallery previews omit usernames and retain abbreviated image captions. The gallery hub and dedicated timed gallery group entries by date and the full three-stage prompt, newest date first. Date and quoted progression appear once above the group's cards. Cards show the artist, three images without visible captions, and an expand button. The expanded native modal contains the larger images, context, drawing link, copy link, download card and share image actions; Escape/close returns focus to the triggering button. Pagination merges into existing groups and deduplicates entries. Full round prompts remain in image alternative text. Untimed prompt covers credit the specific cover artist rather than attributing the whole prompt group. Home previews use smaller square thumbnails to sit closer in size to untimed previews; the timed listing uses compact cards rather than full-width rows. Share-card and link-preview attribution remain unchanged.

## Scope boundaries

Timed entries have their own table and do not appear in daily ratings, untimed personal-gallery queries, streaks, or account-linking conflict reviews. Profile has a separate **your timed drawings** section using `/api/timed/mine`: the resolved guest or verified account identity selects published trios, newest first, five per page using the date/UUID cursor. It reuses the timed gallery cards, expand dialog and sharing controls. Hidden trios appear only as owner notices, without images or sharing. Unpublished games remain on the timed play page. Timed history loads independently of name editing and untimed history, supports retry, and is cleared on identity changes; its responses are private and uncached. No new migration or runtime grants are needed.

Guest-to-account transfers apply to untimed drawings only; signing in does not claim timed guest trios. Visitors can report a published trio from its expanded view. Reports join the shared admin queue, and the timed trios filter lets an administrator review all three images and hide or restore the entry. Hiding removes the trio from public listings, links, and image endpoints while keeping the daily submission and audit history. It cannot recall downloaded or externally shared images.

Visibility and report status are independent: hide/restore preserves open or resolved reports; resolving neither hides nor restores a trio. Admin feedback states **saved. report status unchanged.** for visibility changes and **report resolved.** for resolution. See [admin verification](ADMIN.md#verify-the-update) for public-path checks and the focused mocked regression.

## Release checks (run by Michael)

Michael runs commands, tests, builds, migrations, and servers. This reusable checklist is not a statement of completed verification. The [security checkpoint](releases/2026-12-03-security-validation.md) records dated evidence; the [handoff](NEXT-SESSION.md) distinguishes subsequent reports from open questions.

1. `npm run check`
2. `npm run test:browser`
3. `npm run build`
4. Before real API checks, use the migration owner to apply the full ordered set to the intended isolated development/preview database, including `015_timed_game.sql` and `016_timed_moderation.sql`. Run the app with that environment's runtime login and separate storage. See [deployment instructions](DEPLOYMENT.md#separate-runtime-and-migration-database-roles) for connection selection. Production migrations are a separate release step; fixtures are test-only.

Manual review on a phone and tablet:

- Start all three rounds; verify the next prompt remains hidden until its round, and compare keep versus fresh.
- Pause mid-stroke; switch apps, return, refresh, and close/reopen. Confirm explicit resume and preserved remaining time.
- Open the same daily session in two tabs; confirm the second cannot draw.
- Let time run out mid-stroke, including line previews and full-screen mode. Confirm no undo, fill, clear or drawing after expiry.
- Finish each round early with the white flag; confirm one snapshot per round, the next screen, and no timeout animation.
- Inspect normal and full-screen timer visibility at 320×650 and on portrait tablets. Check keyboard focus, one completion announcement and reduced motion.
- Finish a prior-date session after Eastern midnight and start the new day's game independently.
- Download and share the card; publish with an interrupted round-upload request, retry, and verify all three images retain their order.
- Open the link as another guest and signed-in account. Unpublished entries/images must be inaccessible; published entries must be final.
- Recheck untimed submission, free draw and existing guest/account behavior.
