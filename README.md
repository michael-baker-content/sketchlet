# sketchlet

a crying dog. a laughing kite. your interpretation.

Sketchlet is a daily drawing playground with a soft spot for the old web: purple panels, chunky buttons, handwritten type, and room for a very silly drawing. A quick doodle belongs here just as much as something you've spent an hour on.

[**play today's timed game →**](https://sketchlet.app/timed)

## a little drawing every day

This update adds the timed game, a mode chooser, grouped galleries and trio sharing. See the [release checklist](docs/releases/2026-11-01-timed-mode.md) and the [new note from Michael](docs/announcement-drafts/three-little-drawings.md).

Home features **three little drawings**, the three-round timed game. The **draw** navigation link opens [all drawing modes](https://sketchlet.app/draw): timed, untimed, and free draw. The original daily game now lives at `/untimed`, with the same drafts, prompt dates, submissions, and streaks. The rules below describe that untimed game.

Everyone gets the same action-and-noun prompt. It changes at **midnight Eastern time**, including daylight saving time.

Draw, erase, change your mind, and keep going. Your unfinished canvas saves automatically in this browser. Each day's draft stays attached to its own prompt, so yesterday's kite won't accidentally become today's flower.

Starting fresh? Today's page shows the prompt and a few instructions with a **begin drawing** button. Editor files prepare in the background while you read. An existing draft—including a background-only edit—opens straight into the workspace; a completed day opens your submitted drawing.

When you're ready:

- **save to gallery** publishes your drawing after a confirmation. You get one submission per day, and it's final once saved.
- **download** keeps a PNG on your device. It doesn't publish anything or use your daily submission.

Each published drawing has its own shareable link, where you can return to see its ratings. Links include the prompt name and a compact identifier; use **copy link** beside the rating button to share one. **Share card** creates a retro PNG focused on your drawing, with a creator-and-prompt caption, date, and vertical sketchlet branding. The rounded card uses solid borders and omits ratings and the URL. Preview it, copy the image, or download it when your browser does not support image copying. Cards are generated on your device and are not uploaded. Older UUID links still work. Drawing on consecutive days builds your participation streak.

## three little drawings

The separate **three little drawings** game at `/timed` offers three five-minute rounds: a subject, then an action, then another twist. Pause whenever you need, or tap the white flag beside the timer to save your drawing and finish the round early. Between rounds, keep your drawing or start fresh. Review all three together, download a share card, or explicitly publish to the separate timed gallery. Each daily trio is independent of your regular daily submission. See [timed mode behavior and release checks](docs/TIMED-MODE.md).

Its unfinished session saves on this device and can be finished after midnight, attached to the original prompt date. Each started day has the same stored prompt progression for everyone. Timed participation remains separate from untimed submissions and streaks.

The square 1200x1200 share card arranges the three images in reading order, with abbreviated captions and a fourth quadrant for creator, date and branding. Public trio links use a readable prompt slug and full compact identifier; link previews use the shared wordmark.

Visitors can report a published trio from its expanded view. Admin review shows all three images and supports hide/restore. Visibility and report status are separate: hiding or restoring does not resolve a report, and resolving does not change visibility. See [admin review and verification](docs/ADMIN.md).

## inside the pencil case

The canvas is square, with a 1200 × 1200 pixel export and support for mouse, touch, and pen input. Its display is capped at 400 CSS pixels across normal and full-screen modes, keeping desktop drawing space closer to phone sizes. Smaller screens still shrink it to fit. The size slider spans 5–96 image pixels in one-pixel steps; old drafts keep their original sizes.

| pick | what's inside |
| --- | --- |
| color | 24 colors for both ink and background, from soft pastels to midnight, navy, and forest |
| size | a slider from fine to bold, with a live preview; each tool remembers its size while the editor is open |
| shape | circle, square, and rough |
| drawing tools | brush, marker, pencil, spray, line, fill, dashed, dotted |
| second thoughts | eraser, undo, redo, and an undoable clear |

Ink and background controls share one palette order: white-ish and black-ish neutrals first, then earth tones, then ROYGBIV hue families. Each family runs from light to dark. The same 24 color values remain available, including in older drawings.

Shapes work across every brush style and the eraser. Marker strokes are translucent, pencil grain builds up as you draw over it, and spray scatters small shaped dots that scale continuously with the size slider. Previously saved strokes up to size 120 remain readable even though the current slider stops at 96.

Choose **line** in drawing tools, drag to preview, and release to commit a solid line using your selected size and shape. **Fill** colors the connected area you tap; size and shape are disabled for fill. A small color tolerance includes softened edges, but gaps in pencil or spray boundaries remain openings. Each line or fill is one undo step. The draw/erase selector still switches to the regular eraser.

Drawing and erasing follow your input without an added animation delay. The drawing workspace suppresses text selection and the canvas's long-press menu to keep gestures focused on drawing. Undo remembers up to 60 edits during the current session. **Ctrl/Cmd+Z** undoes; **Ctrl/Cmd+Shift+Z** redoes.

Desktop, phone, tablet and full-screen controls share the same order: tools, drawing tools, then brush shape. A wide brush-size slider sits beside compact foreground/background colors. Its cream beveled thumb stays readable regardless of ink choice, with a fixed-width pixel readout above the rail. A small preview tile splits cream test paper from muted charcoal so light and dark ink remain visible; contrasting outlines preserve circle, square, and rough shapes. Erasing shows a hollow dashed footprint rather than a red ink sample. Desktop uses draw/erase icon buttons and disclosure palettes; mobile and full-screen use dropdowns and palette dialogs. Color controls keep accessible names. Full-screen mode puts the drawing workspace in charge: no page scrolling, no header, and no submission buttons in the way. Close it to return to the normal page with your canvas and history intact.

Finger, mouse, and stylus marks land directly at the contact point. While a finger is down, a subtle dashed halo surrounds it to help locate the touch; the guide disappears on release and is never included in saved images. Contrasting cursor outlines help on light and dark backgrounds.

## take a look around

The [gallery hub](https://sketchlet.app/gallery) leads with timed trios, then presents untimed drawings in a separate section. Each has its own gallery. The [untimed gallery](https://sketchlet.app/untimed-gallery) groups drawings by prompt. Each prompt's preview shows its highest-rated drawing, or its newest submission if nobody has rated one yet.

Home shows a timed-gallery preview on the left and an untimed preview on the right, stacking on narrow screens, before Michael's notes. The untimed introduction's **recent favorites** still puts drawings from the past 14 days first, then fills any remaining spots with older favorites. Up to four drawings appear, each with at least two ratings and an average of four stars or better.

The timed gallery groups trios by date and prompt, newest first, and shares each heading across the artists' cards. **Expand** opens a larger view and its sharing options; on phones it uses an accessible icon beside the artist's name. Homepage previews stay compact and name-free, while gallery pages credit creators. Untimed prompt covers credit the artist of the displayed cover.

You can rate drawings **before making your own**. Add a name to your profile, then give drawings 1–5 stars or skip. The queue mixes today's drawings, older prompts, under-rated entries, and favorites. Your own drawings stay out of the queue, and you can revise an earlier vote from a drawing's page.

Old untimed prompts remain open for looking and rating; new untimed submissions belong to today's prompt. Timed games already started on an earlier day can still be finished and published for that day.

## your little corner

You can draw as a guest, remembered by a browser cookie, or sign in with email or Google to keep your submitted drawings together across devices. Unfinished drafts remain on the device where you started them.

If your sign-in expires, a **welcome back** panel offers sign-in or an explicit choice to continue as a guest. Your account drawings stay saved; the site never silently switches new submissions to a guest identity.

Your profile holds an optional display name and a preview of your five most recent drawings, with a link to **your gallery** for the full collection. Changing your name updates the attribution on earlier drawings too. Names aren't unique or verified; leaving yours blank displays “anonymous.” A name is required for rating.

You can also add a profile photo for your own interface. Guest photos stay in the browser. Account photos sync privately across signed-in devices and are never shown to other visitors. An existing browser photo is uploaded only after you select it for your account and save your profile.

A few things to keep in mind:

- Drafts and guest profile photos live on this device; private account photos live in object storage.
- Published drawings, names, and votes live on the server.
- Clearing cookies or switching browsers or domains creates a different guest identity. Typing the same name does not reconnect your old drawings.
- Old drafts stay separate, but there isn't an interface for reopening them yet.

## behind the doodles

Sketchlet uses **HTML, CSS, and JavaScript**, with the Canvas API doing the drawing. **Unkempt** supplies the handwriting, **IBM Plex Sans** makes longer explanations readable, and **IBM Plex Mono** handles technical content. Beveled controls, hand-drawn dividers, and shaded diamond tiles supply the nostalgia.

**Vercel** serves the site and its Node.js API. **Neon Postgres** stores prompts, drawings, guest profiles, and votes. PNGs live in a private **Neon Object Storage** bucket and are served through the API. **Sharp** validates and re-encodes submitted images.

The database enforces one drawing per guest per prompt and one editable vote per guest per drawing. Server-side checks block self-voting, and shared request limits help curb abuse. Without accounts, these are browser-based rules—not proof that each visitor is a different person.

Public page metadata is rendered server-side for social crawlers. All shared links advertise a lavender wordmark with a small pixel brush, rendered with the bundled Unkempt Bold font, never submitted artwork or ratings. The favicon remains unchanged. Home uses “sketchlet - a little drawing every day”; drawing link titles credit the creator, such as “Michael drew a singing kite on sketchlet,” regardless of who sends the link. Social descriptions stay short, and X cards request a wide image to fit the wordmark. Artwork sharing remains an explicit **share card** action, whose caption omits the site suffix because the card already includes branding. Messaging apps decide the final layout and may retain cached previews.

The main pieces are:

- `src/studio.js`, `src/model.js`, and `src/brushes.js`: canvas, tools, undo, and shared stroke-spacing rules.
- `src/draft-storage.js`: shared access to daily and independently stored free-draw IndexedDB drafts.
- `src/free-draw-page.js`: `/free-draw` offers a persistent practice canvas with the same tools, full-screen mode, and PNG download. Completed drawings offer a blank canvas or a flattened copy of the submitted image; confirmation protects an existing practice draft. The original gallery entry is unchanged. Opening the bare URL restores the saved practice canvas. `src/editor-loader.js` shares editor loading with the daily page.
- `src/canvas-cache.js` and `src/pointer-input.js`: reuse rendered strokes and map batched pointer samples to canvas coordinates.
- `backend/page-shell.mjs`: shared HTML shell for home, gallery, profile, free draw, admin, and information pages, generated during the build and rendered directly by the page server.
- `backend/mode-pages.mjs`: shared server-rendered mode descriptions, timed home hero, draw chooser, and differentiated gallery sections.
- `src/home-page.js`: legacy gallery-link handling and independent gallery previews on the timed home introduction; no editor or daily-status loading.
- `src/untimed-page.js`: original daily game; submission status is checked before loading an editor.
- `src/gallery-hub.js`: independent timed/untimed previews with localized failures; each section stays navigable if its preview request fails.
- `src/timed-game.js`, `src/timed-page.js`, and `src/timed-storage.js`: prompt progression, round state, countdown and atomic local recovery.
- `src/timed-gallery-view.js`, `src/timed-view.js`, and `src/timed-gallery-page.js`: grouped entries, pagination, accessible expand dialogs and shared image rendering.
- `src/timed-card.js` and `src/share-card.js`: local trio cards and shared caption/branding rules for both games.
- `backend/timed-game.mjs` and `db/015_timed_game.sql`: independent timed sessions, immutable round uploads and final trio publication.
- `src/gallery-page.js`: gallery and shared-drawing pages, independent of the editor and today's status request.
- `src/editor.html`: drawing markup shared by untimed, timed and free draw. `src/submission.js` adds untimed daily submission controls only.
- `src/gallery.js`: daily page presentation and community/personal galleries. `src/profile-page.js` owns account and profile management.
- `src/api-client.js` and `src/page-startup.js`: API requests and conditional untimed-game startup.
- `src/text-format.js`: singular/plural count labels and creator captions shared by gallery text, share cards, and link metadata.
- `backend/social.mjs`, `backend/social-data.mjs`, and `api/pages.js`: crawler-friendly page metadata and generated social preview images.
- `backend/admin-auth.mjs`, `backend/admin-store.mjs`, and `src/admin-moderation.js`: administrator sign-in, submission/report review, hide/restore, name clearing, and private audit history. See [admin setup](docs/ADMIN.md).
- `backend/gallery-handler.mjs`: public API behavior with injectable database/storage dependencies for tests; `backend/api.mjs` connects the real services. `backend/storage.mjs` shares image delivery between public visibility checks and authenticated admin review.
- `src/report-dialog.js` and `src/moderation-options.js`: visitor reporting and shared report/removal categories.
- `src/styles/`: base styles, playful details, retro surfaces, page layouts, and loading styles, loaded in that order. Dropdown surfaces and cursors are shared across drawing layouts.
- `backend/` and `db/`: local server, API, validation, storage access, and database migrations.
- `api/`, `scripts/`, and `vercel.json`: hosting, social-preview rendering, local development, and the public-file build.
- `docs/`: design notes and deployment instructions.

## still on the sketchpad

Daily prompts now follow a [26-week curated calendar](docs/PROMPTS.md), mixing simple visual twists, familiar named subjects, and occasional pairs or trios. Existing prompt galleries retain their original titles.

Sketchlet is an early version. Optional accounts, reviewed guest-drawing transfers, and the first group membership controls are implemented. Group drawing feeds and admin group management are next; community-suggested prompts and old-draft recovery remain future work.

The `/admin` page supports owner-only GitHub sign-in, submission and report review, reversible drawing removal, display-name clearing, and an activity log. Visitors can report drawings without logging in. Hidden drawings remain that day's submission and cannot be replaced. Guest restrictions, prompt management, and email alerts are still planned.

Untimed gallery browsing currently covers up to 90 prompt dates and 200 drawings per prompt. Your profile previews five untimed drawings; your personal gallery loads in pages of 24. Profile also has a separate **your timed drawings** section for the active guest or signed-in account, loading published trios five at a time with the shared gallery cards and sharing controls. Hidden trios show an owner notice without images or sharing. The public timed gallery loads 24 entries at a time and merges them into date/prompt groups. Timed reporting and admin moderation are implemented; timed ratings and timed guest-work transfers remain future work.

## keeping the pencils sharp

The admin panel includes an announcement editor with drafts, previews, scheduled publishing, and unpublishing. Published posts appear on Info, and the latest title appears on home. See [announcement setup and usage](docs/ANNOUNCEMENTS.md).

The new [three little drawings note](docs/announcement-drafts/three-little-drawings.md) is prepared for publication after deployment. Announcements live in the database: committing this Markdown file alone does not publish it. The [release checklist](docs/releases/2026-11-01-timed-mode.md) covers validation, migration verification and publishing order.

The dedicated `/profile` page contains name/photo editing, personal drawings, optional account controls, and group creation/membership management. Clerk sessions map to internal Neon accounts. Guest work from this browser or another address can be linked after explicit review and confirmation. Users choose which drawing to keep for each overlapping date; unselected drawings remain stored but hidden. See [account setup](docs/ACCOUNTS.md) and [group membership setup and verification](docs/GROUPS.md) before release.

The shared footer links to About, Privacy, and Community & Terms. These are visibly marked drafts, readable without JavaScript, and excluded from search indexing. Review the [public-page publication checklist](docs/PUBLIC-PAGES.md) before treating them as final policies. Deploying the current build makes the drafts publicly accessible.

The footer also links to a standalone Contact page connected to Formspree. Successful submissions show an inline thank-you message and a return-home link; errors preserve the message. A hosted fallback supports spam challenges and visitors without JavaScript. See [contact setup and delivery checks](docs/CONTACT.md). It requires no new dependency or database table.

Maintenance uses Node.js 22.20 or newer. Local credentials belong in `.env.local`; `.env.example` lists the required settings.

Use the restricted runtime database login for the app and a separate owner connection for migrations. See [runtime and migration roles](docs/DEPLOYMENT.md#separate-runtime-and-migration-database-roles). Source documentation describes implementation, not proof that a particular deployment or external setting has been verified. The [security validation checkpoint](docs/releases/2026-12-03-security-validation.md) records dated results and their limits; [NEXT-SESSION.md](docs/NEXT-SESSION.md) distinguishes later reports from open questions.

| command | purpose |
| --- | --- |
| `npm ci` | install the locked dependencies |
| `npm run dev` | start the local site at localhost:5173 |
| `npm run check` | check JavaScript syntax and run tests |
| `npm run test:browser` | check page flows, tool synchronization, and drawing regression cases in desktop and phone Chromium |
| `npm run build` | assemble the public files in `dist/` |
| `npm run db:migrate` | apply database migrations when needed |

Stop the existing local server before restarting after backend changes. Run checks and a build before pushing; Vercel builds from source and does not run migrations. Credentials and generated build output stay out of Git.

The browser checks in `checks/browser/` serve the real page assets through Playwright and replace API responses with fixtures. They need no running server or database, and cannot submit drawings or votes to Neon. Playwright is included in the locked dependencies; after `npm ci`, install its browser once with `npx playwright install chromium`. Browser tests run in desktop and phone configurations, so names appear twice. Touch-only cases are intentionally skipped in the desktop configuration.

Drawing checks compare incremental pencil rendering against full replay pixel-for-pixel and verify reduced grain operations, pointer batching, and tool state across layouts. These guard correctness and repeated work; they do not measure real-phone responsiveness. See the [drawing release checks](docs/DEPLOYMENT.md#drawing-performance-release-checks) before assessing performance on a device.

[Deployment and release checks](docs/DEPLOYMENT.md) · [Admin setup](docs/ADMIN.md) · [Design direction](docs/DESIGN.md)
