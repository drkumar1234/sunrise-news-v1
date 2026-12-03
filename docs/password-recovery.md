# Owner password recovery

The login page links to /admin/forgot-password. Recovery requires the configured owner email, one unused high-entropy recovery code, and a new password of at least 12 characters. Employee recovery remains an owner-managed process.

Configure ADMIN_RECOVERY_CODE_HASHES as a secret containing a JSON array of SHA-256 hex digests of independent 32-byte random base64url recovery codes (up to 20). Keep the original codes in a private offline file, never in Git, browser storage, analytics, or public URLs. Email codes require the Resend configuration described below; private backup codes work independently. Regenerating the secret with fresh codes revokes all unused old codes.

A code is consumed atomically with the password update in sunrise-auth/owner-password-v1. Reuse and concurrent redemption are rejected. There are persisted per-client and global recovery limits. Passwords are stored as salted PBKDF2-SHA256 hashes at the Workers-supported 100,000-iteration ceiling, with a domain-separated bootstrap-secret pepper. Existing sessions are revoked through the credential-version check.

The stored owner credential overrides the initial ADMIN_PASSWORD while ADMIN_EMAIL and ADMIN_PASSWORD remain unchanged. Rotating either bootstrap credential in Cloudflare deliberately supersedes that override and revokes sessions. Keep the bootstrap secret after a successful reset; it is used as a pepper, not as an alternate accepted login password. No recovery request changes employee accounts, articles, or media.

## Recovery email delivery

Configure RESEND_API_KEY as a Cloudflare secret with sending access and RECOVERY_FROM_EMAIL as an approved sender address in Resend. The public recovery form posts only the submitted email to /api/auth/recovery-code. The server sends exclusively to the configured owner address; unknown addresses receive the same generic response and no email.

Only one current email code is stored as a SHA-256 hash, valid for 15 minutes after issue. Resending invalidates its predecessor. A delivered code is consumed atomically with the owner password update; a private-code reset also invalidates pending email codes. Failed delivery never returns success or enables a pending code. Requests have a 60-second per-owner cooldown plus persisted per-IP and global hourly caps. Neither codes nor provider errors are returned to the browser or logs. Private backup codes remain usable.
