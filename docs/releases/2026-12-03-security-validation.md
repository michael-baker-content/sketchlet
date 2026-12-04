# Security validation checkpoint — December 3, 2026

Results below were reported by Michael while he ran commands and used the dashboards. The agent reviewed and edited local source but did not execute npm commands, migrations, database connections, or deployments. This records observations, not a production release approval.

**Latest stopping point (December 4):** Production rollout was authorized and `main` at `3de9a96` was pushed; Michael confirmed the Production deployment Ready and Current. Live gallery/admin checks and exposed owner-password rotation are still unconfirmed. Earlier sections include historical states. Read [NEXT-SESSION.md](../NEXT-SESSION.md) first for the current resume sequence.

## Source and deployment state

- Current Production deployment: `Dc61iPjUk`, commit `5e8aa84` (`improved layout`), confirmed in Vercel.
- Prepared runtime-role, timed moderation, white-flag, and host redirect changes were initially uncommitted. They are now committed and pushed as `901b5e5` on `security-preview`, deployed to protected Preview only. Production remains on `5e8aa84` as last confirmed.
- Test database: disposable Neon branch `test`, created schema-only from Production, with one-day auto-delete. Check expiry before resuming; do not assume the branch or its credentials still exist.
- Test owner password reset confirmed. A separate SQL-created `sketchlet_runtime` login received its own password and the grants in `scripts/runtime-role-grants.sql`.
- Production credentials, database schema, bucket visibility, Vercel environment values, and firewall configuration were not changed during this session.

## Automated and SQL results

| Check | Reported result | Limits |
| --- | --- | --- |
| Initial owner-connected `npm run check` | Application tests and both database integration suites passed; unrelated `local-notes` slideshow test failed to import | Owner tests do not prove runtime permissions |
| Scoped test discovery rerun | 138 passed, 0 failed, 2 skipped | Database credentials had been removed; the two database suites skipped |
| Browser suite | 149 passed, 1 skipped | Mocked API tests, after installing the required Chromium browser |
| Build | 73 public files; no environment files or server source copied | Local build only |
| Full ordered migrations on test | `Sketchlet tables are ready.` | Includes replacement linking function from 009 and new migration 016 |
| Runtime grants on test | `Runtime grants applied successfully.` | Applied through owner connection in a single Neon transaction |
| Actual runtime-login SQL smoke check | `Runtime permission checks passed. Test rows rolled back.` | Placeholder object keys; identity sequences may advance; not full HTTP coverage |

The runtime SQL smoke check exercises account registration, avatar-key update, drawing/vote/profile writes, timed publication/report deduplication, guest transfer/linking, group actions, announcements, admin sessions, moderation and audit insertion. It checks denial of public table creation, app-table alteration, and audit updates/deletes. See `scripts/runtime-role-check.sql` for exact scope.

## Real local application checks

The local server used `sketchlet_runtime` on `test` plus the test branch's separately created private `drawings` bucket. Credentials were supplied through process environment variables; saved local environment files were not changed.

- Fresh guest finished all three rounds with the white flag and published a trio. Three images appeared in the timed gallery.
- Reporting produced the confirmation and the item appeared in the admin moderation queue.
- Admin review displayed all three images; hide succeeded and the trio disappeared from the refreshed public gallery.
- Public entry/image checks were reported as returning 404. The user did not paste the four individual output lines, so retain that distinction from the exact share-page output below.
- Restore returned the trio and images to public view. Hide and restore both appeared in admin audit history; the report remained open until separately resolved.
- Resolving moved the report from open to resolved.
- Public share page while restored: HTTP 200, drawing-specific title, `Cache-Control: private, no-store`.
- The same share page while hidden: HTTP 404, generic `sketchlet` title, `Cache-Control: no-store`. Individual Open Graph tags were not printed by this manual check.
- Trio restored to public afterward. Server stopped and `SKETCHLET_TEST_*` process variables removed.

### December 4 continuation

Michael confirmed the test branch had 21 hours remaining, reloaded test runtime/database and storage credentials into temporary variables, and restarted the local server with the same explicit test overrides. After these checks he stopped the server and removed the temporary `SKETCHLET_TEST_*` variables again.

- Guest untimed submission succeeded; its gallery image loaded after refresh.
- Signed-in Profile offered guest linking. After confirmation, the linked drawing appeared in the account and persisted after refresh.
- Signed-in avatar upload/save persisted after refresh.
- Group creation and description update succeeded. Multi-account membership actions were not exercised manually in this continuation.
- The account-owned drawing omitted self-rating controls. Another browser identity created a rating, changed it, and saw the updated value after reload without increasing the vote count.
- The regular browser initially showed a stale-session recovery message. Continuing as a guest through Profile allowed the rating check to proceed without clearing browser storage.
- Admin announcement draft creation persisted after reload. Editing that same draft also persisted; the draft was not published.
- A second guest untimed drawing was accessible and rateable from the signed-in account. Its original absence from the user's gallery view was not independently diagnosed.
- The normal guest browser issued a transfer code. The signed-in private browser reviewed it, saw the expected same-day conflict, chose the newer transferred drawing, and completed transfer. The newer drawing appeared in the account; refreshing the source guest Profile no longer showed it as owned work.
- No Production change, source commit, push, or Preview deployment was made.

The preceding bullet describes the local testing phase. Commit, push, and Preview deployment followed as recorded below.

## December 4 protected Preview validation

- Michael created and pushed `security-preview` at `901b5e5`. Working tree was clean before this documentation update; this update itself is not part of that deployed commit.
- Test runtime `DATABASE_URL`, test storage `AWS_*`, and `DRAWINGS_BUCKET=drawings` were saved in Vercel for the named branch `security-preview` only. Accidental general-Preview duplicates for `DATABASE_URL` and `AWS_ACCESS_KEY_ID` were removed. The general Preview checkbox and named branch must not both be selected when adding future branch-only variables.
- Redeployment loaded the new environment settings and reached Ready. An unauthenticated Edge InPrivate visit to the generated deployment URL showed Vercel sign-in. An authenticated browser loaded Sketchlet.
- On deployed Preview, a fresh guest finished three rounds with the white flag, published a trio, and loaded all three images. Reporting submitted a spam report.
- A read-only query on Neon `test` confirmed entry `9850db44-94a3-4428-b196-2c11bd6a159f` was published with one open report. Neon test storage contained its three PNGs under `timed/<entry-id>/`. This confirms both database and storage routing for that upload.
- Preview admin initially displayed `Admin sign-in is not available yet`, consistent with absent branch admin settings.
- Created a separate GitHub OAuth app, `Sketchlet Preview Admin`. Existing `Sketchlet Local Admin` retained homepage `http://localhost:5173` and callback `/api/admin/callback`. Wildcard matching and device flow were left off for Preview; expiring GitHub user tokens were left enabled.
- Saved `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ADMIN_ORIGIN`, and `ADMIN_GITHUB_ID=11700587` to the named Preview branch only, then redeployed. `ADMIN_ORIGIN` uses the stable branch origin below, matching the separate app's exact callback.
- GitHub admin authentication succeeded on the stable branch URL. The test trio's spam report was reviewed and hidden. Public share page displayed `drawing or gallery not found`; public round 0 returned `{"error":"timed drawing not found"}`. Separate public round 1/2 requests and raw metadata were not repeated in this deployed check.
- Restoring returned all three public images. Activity listed hide and restore. Resolving moved the report to resolved and recorded a separate resolve action. The older resolved local report and draft announcement were visible because Preview and local checks used the same disposable database.
- The trio was left public with its report resolved. Production database, credentials, configuration, and deployment were not changed.

Stable Preview origin: `https://sketchlet-git-security-preview-michael-baker-contents-projects.vercel.app`

Preview callback: `https://sketchlet-git-security-preview-michael-baker-contents-projects.vercel.app/api/admin/callback`

## Live dashboard and storage observations

- Production bucket `drawings`: visibility Private. Known existing PNG verified with an authenticated HEAD; unsigned GET returned 403. This proves denial of that object's anonymous read, not all anonymous operations or credential scope.
- Vercel Authentication: active, Standard Protection. Initially no Preview was available; subsequent unauthenticated access check required Vercel login as recorded above. Trusted-source configuration showed Preview token access; bypass behavior and exceptions were not independently audited.
- Firewall: system mitigations active, zero custom rules, bot protection inactive, OWASP upgrade offered. No custom route rate-limit rule was verified or configured. The displayed number 332 was not interpreted without its metric label.
- Initially all inspected application environment variables were scoped to Production; branch-only Preview values were subsequently added as recorded above. Production `DATABASE_URL` is Secret and unreadable; its actual username was not conclusively inspected. No Sketchlet Neon resource was found in Vercel Storage; integration management remains unconfirmed.

## Remaining work and rollout constraints

- Production's possible use of the earlier exposed password remains unknown. Resetting the new test password does not resolve Production exposure. Sketchlet is the only known consumer, but Michael was not certain there are no others.
- Real runtime-login HTTP checks now cover guest untimed submission/rating, signed-in account registration/linking, cross-browser transfer with a same-day conflict, avatar save/reload, group creation/settings, announcement draft create/edit, and timed moderation. Multi-account group approval/removal/ownership transfer remain covered by database tests/SQL smoke rather than manual HTTP checks. Avatar removal, signed-in fresh submission, transfer expiry/replay, and announcement publication/scheduling were not separately exercised in this manual session.
- Protected Preview database/storage uploads, guest timed play/reporting, and separate GitHub admin authentication/moderation are now verified. Clerk sign-in and account flows on deployed Preview were not configured/tested; their real HTTP checks were local with the test runtime role. Production GitHub OAuth callback/settings still need read-only review before assuming deployed admin is configured there.
- Anonymous listing/writes, storage key scope, custom firewall thresholds, and the live `www` redirect remain unverified. Retention/reconciliation and CSP remain later work.
- Do not execute `runtime-role-check.sql` against Production: it is a disposable-branch test.
- When rollout is authorized: apply the full migration set with an owner connection, provision a separate Production runtime password and grants, update Production `DATABASE_URL`, deploy reviewed source, and verify live functionality before rotating the owner password. Coordinate every owner-credential consumer and redeploy as needed. Update local maintenance credentials privately.
- A Vercel code rollback does not restore a rotated database password or undo migrations. Keep a documented, working recovery path; never rely on the exposed credential as the long-term rollback secret.

### Production sequence (authorized; deployed, live verification and owner rotation pending)

1. Read-only preflight: confirm current Production deployment/commit, existing schema, role privileges, migration owner connection, production admin/auth origins, and recovery/PITR availability. Confirm remaining owner-credential consumers to the extent possible.
2. Apply the full ordered migration set to Production through the owner, explicitly setting both database connection variables for that command. Do not run database integration tests or the runtime smoke fixture on Production.
3. Create the unprivileged Production `sketchlet_runtime` login with a unique password and run the reviewed grants in one transaction. Perform read-only runtime connection checks; preserve a functioning recovery connection.
4. Set only Production `DATABASE_URL` to that Production runtime connection. Keep Production storage/auth settings. Merge reviewed source to `main` and deploy using Production settings. Do not directly promote the tested Preview with its test credentials or Preview admin OAuth app.
5. Verify live galleries, existing image access, submissions, auth/admin moderation, logs and the host-specific `www` redirect. Resolve failures before retiring the old credential.
6. Rotate the Production owner password to invalidate any possible exposed copy, update private local migration/maintenance consumers, and confirm the app continues working through runtime. This is a coordinated live change, not an automatic side effect of the Preview rollout.

### Authorized Production setup progress — December 4

- Michael explicitly authorized the Production rollout after read-only preflight.
- Production preflight: `neondb`, owner `neondb_owner`, timed table present, moderation table and runtime role initially absent. Owner can create roles and public-schema objects and owns the drawing table. Neon reports six hours of history retention; a restore was not performed/tested.
- Production `APP_ORIGIN` confirmed as `https://sketchlet.app`; no Production `DATABASE_URL_UNPOOLED` entry exists. Initially no Production admin settings were found. Subsequently a Production `ADMIN_ORIGIN` entry was present and confirmed correct; no cause for that UI/state discrepancy was established.
- Created separate `Sketchlet Production Admin` OAuth app with homepage `https://sketchlet.app` and exact callback `https://sketchlet.app/api/admin/callback`. Production-only client ID, client secret, admin origin, and admin GitHub ID were saved/confirmed in Vercel. Do not reuse Preview credentials.
- Full ordered migrations applied to Production: `Sketchlet tables are ready.` Production `sketchlet_runtime` created through SQL, given a distinct password, and grants applied successfully through the owner connection.
- Production `DATABASE_URL` replaced with the Production `sketchlet_runtime` connection and saved as Secret. Deployment has not yet picked up this change at this checkpoint.
- An owner connection credential was accidentally included in pasted terminal output during this phase. It is exposed and must be invalidated. It is intentionally not reproduced in this document. Do not defer its rotation with optional part-two tests.
- `Read-Host -MaskInput` did not mask input in Michael's PowerShell version. Use `Read-Host -AsSecureString`, then a non-printing secure-string conversion for temporary process variables. Production runtime password was captured this way, set successfully, and its temporary plaintext environment variable removed.
- Michael requested deferring additional broad tests to part two and proceeding to the live update. Remaining immediate steps: deploy reviewed source through `main` with Production settings, perform brief live checks, rotate the exposed owner credential and clear/update local maintenance references. Production runtime fixture tests are excluded.
- Current local branch remains `security-preview` at `901b5e5`, with only this checkpoint document modified. No main merge/push or new Production deployment is yet confirmed.

That preceding bullet records the pre-deployment state. Subsequently Michael committed the checkpoint as `3de9a96`, fast-forwarded local `main`, pushed `main`, and confirmed the new Production deployment Ready and Current. No post-deployment live checks or owner-password rotation were reported before pausing. He reiterated that he handles **all Git commands**, including inspection; future sessions should provide them rather than execute them. Broader testing is deferred by request.

## Setup issues to avoid repeating

- Neon Console reset rejected a SQL-created passwordless role with `cannot update password for role without password`. Initial password was set via SQL through the test owner connection, with secret input supplied at a masked PowerShell prompt.
- PowerShell stripped nested quotes in a `node -e` command. Passing JavaScript via a single-quoted here-string into `node --input-type=module` worked.
- SQL Editor grants attempts produced a failed-transaction state with no captured original error. `ROLLBACK` cleared it; later application through the Neon driver succeeded. Do not attribute the earlier failure to a specific cause without evidence.
- The migration runner uses `DATABASE_URL_UNPOOLED` ahead of `DATABASE_URL`; both were explicitly overridden with the test owner connection for test migrations.
