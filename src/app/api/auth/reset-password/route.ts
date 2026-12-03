import { createHash } from 'node:crypto';
import { requireSameOrigin, authClientAddress, json, apiError, SESSION_COOKIE, sessionCookieOptions, createSession } from '@/lib/auth';
import { consumeRateLimit } from '@/lib/storage';
import { RecoveryError, resetOwnerPassword } from '@/lib/owner-credentials';
import { readJson, onlyKeys, string } from '@/lib/validation';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const address = authClientAddress(request);
    if (!(await consumeRateLimit('owner-recovery-ip-' + createHash('sha256').update(address).digest('hex'), 8, 15 * 60000)) || !(await consumeRateLimit('owner-recovery-global', 30, 60 * 60000))) return json({ error: 'Too many recovery attempts. Please try again later.' }, 429);
    const input = await readJson(request, 8192);
    onlyKeys(input, ['email', 'code', 'password', 'confirmPassword']);
    const email = string(input.email, 'email', 254, true);
    const code = string(input.code, 'recovery code', 128, true);
    if (typeof input.password !== 'string' || input.password !== input.confirmPassword) return json({ error: 'The new passwords must match.' }, 400);
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(code)) return json({ error: 'Enter a complete recovery code.' }, 400);
    await resetOwnerPassword(email, code, input.password);
    // The password/code transaction has committed. A later session-store outage
    // must not make the user believe that their password was left unchanged.
    try {
      const token = await createSession();
      const response = json({ passwordChanged: true, signedIn: true, message: 'Password changed. You are signed in.' });
      response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
      return response;
    } catch (error) {
      console.error('Recovery password changed but session issuance failed:', error instanceof Error ? error.name : 'Unknown error');
      const response = json({ passwordChanged: true, signedIn: false, message: 'Your password has changed, but automatic sign-in is temporarily unavailable. Sign in with your new password when the server is available. The recovery code has been used.' });
      response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
      return response;
    }
  } catch (error) { return error instanceof RecoveryError ? json({ error: error.message }, error.status) : apiError(error); }
}
