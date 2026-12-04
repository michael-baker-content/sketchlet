# Sketchlet session handoff — December 4, 2026

Read this first, then `docs/releases/2026-12-03-security-validation.md` for detailed evidence. No credentials belong in these files or chat.

## Working preferences

- Michael handles **all Git commands**, npm commands, tests, builds, migrations, and servers. Supply commands; do not execute them for him, including read-only Git commands.
- Guide external dashboards one step at a time. Explain which page, field, and Save button to use. Do not assume familiarity with branches or OAuth setup.
- Preserve existing edits. Inspect files and ask Michael for Git status before changing source.
- Prefer the familiar add/commit/push workflow. Explain extra steps only when needed.
- Michael requested deferring further broad testing to part two. Do not restart completed test rounds. Finish the short live verification and exposed-credential cleanup first.
- Production rollout and owner-password rotation were explicitly authorized. Do not ask for the same authorization again. Coordinate actions to avoid breaking the running site.

## Current deployed state

Repository: `C:\Users\Michael\Documents\Apps\Drawing`

- Application/security source commit: `901b5e5` — Add timed moderation and restricted runtime database setup.
- Documentation checkpoint commit: `3de9a96` — Record Preview validation and Production rollout progress.
- Michael fast-forwarded local `main` to `3de9a96` and pushed `origin main` successfully.
- Michael confirmed the new **Production deployment is Ready and Current**. Expected source is `main` at `3de9a96`.
- This handoff and the latest validation-log corrections are subsequent local documentation edits, not part of that deployed commit. Michael has not yet committed them.
- Production migrations completed successfully using the full ordered migration runner, including the updated 009 linking function and migration 016 timed moderation.
- Production `sketchlet_runtime` was SQL-created without elevated memberships, received a distinct password, and the reviewed grants applied successfully.
- Vercel Production `DATABASE_URL` was replaced with the Production runtime connection before the new deployment. Production has no `DATABASE_URL_UNPOOLED` variable. Runtime identity has not yet been independently confirmed on the live deployment.
- Production storage settings were preserved. Existing bucket `drawings` is Private. A known object's authenticated existence check succeeded and unsigned read returned 403 earlier.
- `APP_ORIGIN=https://sketchlet.app`.
- Separate GitHub OAuth app **Sketchlet Production Admin** created. Homepage `https://sketchlet.app`; callback `https://sketchlet.app/api/admin/callback`; wildcard/device flow off, token expiration on.
- Production-only `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ADMIN_ORIGIN=https://sketchlet.app`, and `ADMIN_GITHUB_ID=11700587` were saved/confirmed before deployment. Actual Production admin sign-in has not yet been tested.

## Highest-priority unfinished item: exposed Production owner credential

The Production `neondb_owner` connection was accidentally pasted into chat during migration setup. **That credential is exposed and no password rotation has yet been confirmed.** Do not reproduce or rely on the pasted value. This is now a confirmed Production exposure, irrespective of uncertainty about the older incident.

The plan is to confirm the new live app works through runtime, then reset **production → neondb_owner** promptly. Runtime uses a separate password, so rotating owner should not affect it; check other consumers before assuming none. Sketchlet is the only known consumer, but Michael was not certain.

After owner reset, privately update local migration/maintenance connection references and invalidate stale copies. The app's Production `DATABASE_URL` must remain the runtime connection, not the new owner connection. Do not reset `sketchlet_runtime` by mistake. A code rollback does not undo credential rotation or migrations.

Temporary variable `SKETCHLET_PRODUCTION_OWNER_DATABASE_URL` was loaded in PowerShell and may remain until cleared or that shell closes. Temporary runtime password variable was explicitly removed. Clearing variables does **not** revoke the exposed password. Saved `.env.local`/`.env` files were not updated during the rollout and may still contain older owner connection settings; inspect relevant names without printing values before maintenance or local startup.

## Resume in this order

1. Ask whether any live checks or owner rotation occurred after this handoff. Do not infer completion.
2. Brief live check only: open `https://sketchlet.app`, timed gallery, and untimed gallery; refresh and confirm existing artwork loads without errors. These checks were requested but not yet reported.
3. Open `https://sketchlet.app/admin` and sign in via the new Production GitHub app. Confirm moderation loads. Check Vercel Production runtime logs for permission/missing-table/storage failures without sharing secret-bearing logs. If needed use a read-only database/session check to verify runtime use; do not run fixture tests.
4. Reset the exposed **Production owner** password in Neon once runtime operation is established; save the new owner credential privately, update local maintenance references, and verify the live galleries still work. Keep owner out of Vercel runtime settings. A routine reset here should work because owner already has a password.
5. Clear temporary Production credential variables and record actual verification/rotation results. Never mark the exposure resolved solely because deployment was Ready.
6. Verify `https://www.sketchlet.app/timed` redirects to `https://sketchlet.app/timed` when convenient. Broader test items below can remain part two.

## Completed validation — do not repeat wholesale

- Owner-connected test-branch integration suites passed. Scoped unit check: 138 passed, 0 failed, 2 database suites skipped after credentials were removed; those suites passed in the earlier connected run.
- Playwright: 149 passed, 1 skipped. Build: 73 public files, no environment files or backend source copied.
- Actual test runtime SQL smoke checks passed and rolled back test rows. File `scripts/runtime-role-check.sql` is **test-branch only**, never Production.
- Real local runtime/test-storage checks passed for timed publication/white flags/report/hide/restore/audit/resolve, hidden share-page 404 and generic title, guest untimed submission, account linking, avatars, group creation/settings, votes and vote updates, announcement draft creation/editing, and cross-browser transfer with a same-day conflict choice.
- Protected Vercel Preview on `security-preview` was tested: unauthenticated Edge InPrivate showed Vercel sign-in. Fresh guest trio uploaded; rows and three PNGs were independently found in Neon `test`.
- Separate **Sketchlet Preview Admin** app authenticated on the stable branch origin. Deployed report/hide/public share blocking/public round-0 blocking/restore/audit/resolve all passed. Trio was left public, report resolved.
- Existing **Sketchlet Local Admin** OAuth app was left on localhost callback.

## Preview and deferred work

- Disposable Neon branch `test` had a one-day expiry; last reported 21 hours remaining earlier in the session. It may be gone next session. Do not recreate it or redo tests unless needed.
- Preview variables are branch-specific to `security-preview`; accidental general-Preview duplicates were removed. To scope future variables, select the named branch only, not both general Preview and branch. Production entries are separate.
- Preview will stop working when its test database/storage expires. Keep its protection enabled. Clean up or replace stale branch credentials later; do not point Preview at Production to fix it.
- Stable Preview: `https://sketchlet-git-security-preview-michael-baker-contents-projects.vercel.app`.
- Broader live smoke coverage, deployed Preview Clerk sign-in, multi-account group HTTP actions, anonymous storage listing/writes, storage key scope, and all-round deployed hidden image/raw metadata checks remain limited/unverified.
- Vercel Firewall: system mitigations active, zero custom rules, bot protection inactive, OWASP offered as upgrade. No custom rate-limit rules were added. Tune from observed traffic later.
- Retention/reconciliation and Content Security Policy are later work.
- Production Neon history retention was six hours at preflight. A restore has not been tested; do not assume the pre-migration point remains available next session.

## PowerShell details

- `Read-Host -MaskInput` did not mask in Michael's shell. Use `Read-Host 'label' -AsSecureString`, then convert privately with `[System.Net.NetworkCredential]::new('', $secureVariable).Password` if a process environment variable is needed. Verify nonempty without printing the value.
- Enter one prompt command first; wait for it; paste only the secret at the prompt, not into the command text. Michael keeps labeled credentials in a Notepad file and does not use a password manager.
- Inline `node -e` lost nested quotes. Single-quoted here-strings piped to `node --input-type=module` worked.
- Migration runner loads local env and prefers `DATABASE_URL_UNPOOLED`; explicitly set **both** database variables in the child process when targeting a particular branch. Never leave a fallback that might select Production during tests.

## Suggested opening message next session

Continue Sketchlet from `docs/NEXT-SESSION.md`. I handle all Git/terminal commands. Production was deployed at `3de9a96`, but live verification and rotation of the exposed Production owner password were not confirmed. Start with those, one step at a time; defer broad tests to part two. Read the current handoff and preserve any new edits.
