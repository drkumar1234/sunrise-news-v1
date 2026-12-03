# Netlify production publication and QA

The requested primary CMS is **https://sunrise-news-v1.netlify.app/admin**. The Cloudflare Worker is a separate deployment with separate data and authentication state. A green Cloudflare build, a successful Netlify preview, or access to the Worker does not prove this Netlify production URL has been updated.

**Confirmed account blocker (3 December 2026):** authenticated Netlify account inspection found exhausted deployable credits and paused production for the 10 November–9 December billing period. The older observed skipped jobs must not be diagnosed as a code-level skip rule without account evidence. Publishing requires the account owner to restore deployment availability or wait for the applicable account reset; this runbook performs no purchase or billing change.

**Confirmed data divergence:** the inspected Netlify snapshot contains 102 published articles, 145 revisions, 1 e-paper and 4 subscribers; the inspected Cloudflare status contains 51 articles, 72 revisions, 1 e-paper, 3 subscribers and 3 employees. Netlify contains newer/more content. Never overwrite it with the older Cloudflare database. Counts alone do not identify every conflict or establish employee/media equivalence.

## Release gates

1. Sign in to the Netlify account that owns `sunrise-news-v1`. Inspect **Deploys** and the most recent production deployment's skip reason. Do not assume whether a production lock, disabled publishing, an ignored build, or another setting caused the skip. Previously observed production jobs were skipped while previews completed.
2. Verify the intended GitHub main commit contains all approved fixes. Email recovery and the masthead were prepared in separate PRs; do not publish an arbitrary preview in place of the combined release. Require the checks for that exact commit.
3. Confirm the Netlify Functions runtime configuration, not just build-time configuration: `SUNRISE_STORAGE=netlify`, the owner's `ADMIN_EMAIL` and bootstrap `ADMIN_PASSWORD`, the intended `SESSION_SECRET` configuration (if supplied), and the recovery setup. Do not print values or rotate these as part of a deployment. Email recovery additionally needs `RESEND_API_KEY`, approved `RECOVERY_FROM_EMAIL`, and the Netlify canonical reset origin. Never use the Worker reset origin in a Netlify recovery email.
4. Reconcile current Netlify and Cloudflare records before calling either copy authoritative. Take private backups through the existing owner export workflow if a subsequent reconciliation is needed. Backups contain private records and employee password hashes: keep them outside Git and never attach them to a public issue. This runbook does not authorize importing, overwriting, deleting or copying records.
5. Publish a Netlify production build from the intended main commit using its existing Next.js adapter. Preserve existing site-wide Netlify Blobs and runtime secrets. Verify the published commit in Netlify after the job completes. Clearing a browser cache does not repair a skipped production deployment.
6. Run the checks below against **the Netlify URL** and complete the browser smoke tests. If a gate fails, report it explicitly; do not claim cutover complete from CI alone.

## Read-only status and reconciliation tool

From the repository root on Node 22:

```text
node scripts/production-readiness.cjs --minimum-employees 3 --output work/production-readiness.json
```

The script contacts only the two explicit production hosts named above and in `scripts/production-readiness.cjs`. Every request is GET. Redirects are not followed. No passwords are requested or sent; no login attempts, email sends, uploads, imports or database changes are performed. It does not retrieve the full private migration export.

With no owner sessions, the result is an intentionally incomplete public audit. An authorized operator may supply existing, short-lived owner sessions through **local environment variables** `SUNRISE_NETLIFY_SESSION` and `SUNRISE_CLOUDFLARE_SESSION`, each containing only `sunrise_admin=<existing token>`. Do not place tokens in command arguments, source, reports, CI artifacts, chat, screenshots, or persistent GitHub secrets. Obtain them only through the user's approved authenticated session workflow; this tool does not bypass sign-in. Clear local variables afterward.

If an owner has saved the status JSON shown by `/api/admin/migration`, it can be compared without transmitting that file:

```text
node scripts/production-readiness.cjs --netlify-status work/netlify-status.json --cloudflare-status work/cloudflare-status.json --output work/production-readiness.json
```

Only the backend name, five nonnegative counts, and two SHA-256 fingerprints are accepted from a status file. Extra fields are discarded. Offline files are marked as such and cannot prove the live runtime backend or authenticated access.

For a strictly offline comparison of a private raw database snapshot against a status file:

```text
node scripts/production-readiness.cjs --offline-only --netlify-database work/netlify-database-private.json --cloudflare-status work/cloudflare-status.json --output work/reconciliation-summary.json
```

The database file must be a direct database object with the four expected collections, not an employee/authentication export. The script calculates counts and the raw application-compatible fingerprint in memory, discards all record values, and performs no network requests in this mode. A raw database has no employee registry; the report explicitly leaves employee reconciliation incomplete. Do not publish the input file. This mode exits `2` because it cannot prove live readiness.

Reports contain only host addresses, check outcomes, HTTP statuses, counts, and hashes. Public story text, employee names/emails, cookies and response bodies are never written. The public article read is capped at 1,000 records; changed totals, duplicate IDs, incomplete pagination, or larger collections are reported as unverified rather than equal. Public differences and private database/employee hash differences require review; matching counts alone are insufficient. Different ordering or metadata may change hashes and does not by itself justify overwriting either backend.

Exit codes: `0` means the automated Netlify gates passed and both snapshots agree; `2` means an unmet gate, unverified state or reconciliation difference; `1` means the audit could not complete. Exit `0` still does not replace the manual browser checks below.

The script validates the existing owner session, runtime backend and canonical recovery origin via owner-only `/api/admin/deployment-status`, generator links/pages, email-recovery configuration/control, original masthead hash, public counts/hashes, and active employees' public author name/photo/designation projection. That diagnostics endpoint reads raw stored snapshots without running the content seed/migration path and returns no records, credential values, API keys, email addresses or code hashes. The CLI requires at least three active employees by default; use `--minimum-employees` only after reviewing a legitimate roster change. It does not prove that the browser actually lists every author option or that a photo loads successfully; inspect those in the browser.

## Browser smoke tests after publishing

- Open the Netlify production login in a fresh browser context. Confirm the visible address, sign in using the current Netlify credentials, then reload the dashboard. Do not reuse a Cloudflare session as evidence.
- Confirm **Generate E-Paper** beside **Manage Employees** and in the sidebar/menu. Open it; ensure the full published-story list loads, 9 selections cannot generate, 10–15 can, and a 16th selection is blocked. Reorder selected stories.
- Generate and download a PDF from actual published stories. Inspect every page, the supplied masthead, date above it, required dimensions, readable Telugu text and source photo quality. Verify no story is silently truncated. This is a browser/PDF output check, not a GET-only script claim.
- Open Assigned Author in the story editor. Verify all active employees, their designations and photos against the employee directory. Check an existing published article and public author profile without modifying real news.
- Verify public e-paper archive, its PDF, public photos and existing stories on Netlify. Compare both stores' counts/hashes before declaring migration reconciliation complete. The existing import endpoint only imports into Cloudflare; it is not a reverse migration tool.
- With the owner's explicit recovery-email request, send one recovery email from the production form. Verify provider acceptance and actual inbox/spam delivery, correct Netlify reset origin, resend cooldown, and newest-code-only behavior. Mock email tests are not delivery evidence. The user must enter and submit their own new password and confirm successful Netlify login afterward.
- Check Netlify deploy/function logs for the tested requests. Investigate any 5xx, session failures or missing Blobs runtime configuration. Keep Cloudflare's Error 1102 diagnosis separate from the Netlify production release.

## Existing CI scope

`.github/workflows/validate.yml` runs unit tests and an isolated built Cloudflare/workerd test, then packages a Cloudflare release. Netlify preview bot success confirms a Netlify build/deploy, not the private production smoke flow or production storage configuration. The readiness script's unit tests use deterministic HTTP fixtures and do not claim live coverage. Record the published Netlify commit, audit time and separate manual smoke results in a private release receipt.
