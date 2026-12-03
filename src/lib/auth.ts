import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { consumeRateLimit, readJSON, mutateJSON, StorageConflictError, usesNetlifyStorage } from './storage';
import { ownerPasswordRecord, verifyOwnerPassword } from './owner-credentials';
import { authenticateEmployee, employeeRecords } from './employees';

export type AdminUser = { id: string; name: string; role: 'super_admin' | 'editor' };
export const SESSION_COOKIE = 'sunrise_admin';
export const SESSION_SECONDS = 8 * 60 * 60;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } });
}

export function apiError(error: unknown) {
  if (error instanceof ApiError) return json({ error: error.message }, error.status);
  if (error instanceof StorageConflictError) return json({ error: error.message }, 409);
  if (error instanceof Error && error.name === 'DatabaseValidationError' && 'status' in error) {
    return json({ error: error.message }, error.status === 409 ? 409 : 400);
  }
  console.error('CMS request failed:', error instanceof Error ? error.name : 'Unknown error');
  return json({ error: 'The request could not be completed. Please try again.' }, 500);
}

async function signingSecret(): Promise<string> {
  if (process.env.SESSION_SECRET) {
    if (process.env.SESSION_SECRET.length < 32) throw new ApiError(503, 'The session signing secret must contain at least 32 characters.');
    return process.env.SESSION_SECRET;
  }
  const existing = await readJSON<{ secret?: string }>('sunrise-auth', 'signing-key-v1', () => ({}));
  if (existing.secret && existing.secret.length >= 32) return existing.secret;
  const candidate = randomBytes(48).toString('base64url');
  return mutateJSON<{ secret?: string }, string>('sunrise-auth', 'signing-key-v1', () => ({}), data => {
    if (!data.secret) data.secret = candidate;
    if (data.secret.length < 32) throw new ApiError(503, 'The stored session signing secret is invalid.');
    return data.secret;
  });
}

async function configuration() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new ApiError(503, 'Administrator sign-in is not configured. Contact the site owner.');
  }
  const record = await ownerPasswordRecord(email, password);
  return { email, password: record ? record.salt + ':' + record.hash : password, record, secret: await signingSecret() };
}

function equal(a: string, b: string) {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

function credentialVersion(email: string, password: string, secret: string) {
  return createHmac('sha256', secret).update(`${email}\0${password}`).digest('base64url');
}

function owner(): AdminUser {
  return { id: 'site-owner', name: 'Sunrise News Owner', role: 'super_admin' };
}

export async function createSession(now = Date.now(), user: AdminUser = owner()) {
  const { email, password, secret } = await configuration();
  const employee = user.id === 'site-owner' ? null : (await employeeRecords()).find(item => item.id === user.id && !item.removedAt);
  if (user.id !== 'site-owner' && !employee) throw new ApiError(401, 'Employee access has been removed.');
  const payload = Buffer.from(JSON.stringify({
    sub: user.id, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + SESSION_SECONDS,
    version: employee ? credentialVersion(employee.email, employee.passwordHash, secret) : credentialVersion(email, password, secret),
  })).toString('base64url');
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}

export async function verifySession(token: string, now = Date.now()): Promise<AdminUser | null> {
  if (token.length > 2048) return null;
  const { email, password, secret } = await configuration();
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0])) return null;
  const expected = createHmac('sha256', secret).update(parts[0]).digest('base64url');
  if (!equal(parts[1], expected)) return null;
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); }
  catch { return null; }
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return null;
  const { exp, iat, sub, version } = claims as Record<string, unknown>;
  const seconds = Math.floor(now / 1000);
  if (typeof exp !== 'number' || typeof iat !== 'number' || typeof sub !== 'string' || typeof version !== 'string'
    || !Number.isInteger(exp) || !Number.isInteger(iat) || exp <= seconds || iat > seconds + 30
    || exp - iat !== SESSION_SECONDS) return null;
  if (sub === 'site-owner') return equal(version, credentialVersion(email, password, secret)) ? owner() : null;
  // Storage/configuration failures must propagate as retriable server errors.
  // They do not prove that a correctly signed session is invalid.
  const employee = (await employeeRecords()).find(item => item.id === sub && !item.removedAt);
  if (!employee || !equal(version, credentialVersion(employee.email, employee.passwordHash, secret))) return null;
  return { id: employee.id, name: employee.name, role: employee.role };
}

export async function getSession(request: Request): Promise<AdminUser | null> {
  const cookie = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;
  return verifySession(cookie.slice(SESSION_COOKIE.length + 1));
}

export function requireSameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') throw new ApiError(403, 'Cross-site request rejected.');
  const origin = request.headers.get('origin');
  if (!origin) throw new ApiError(403, 'A same-origin browser request is required.');
  const allowed = [new URL(request.url).origin];
  for (const value of [process.env.SITE_URL, process.env.URL, process.env.DEPLOY_PRIME_URL]) {
    if (value) { try { allowed.push(new URL(value).origin); } catch { /* Ignore invalid deployment metadata. */ } }
  }
  if (!allowed.includes(origin)) throw new ApiError(403, 'Cross-site request rejected.');
}

export async function requireAdmin(request: Request): Promise<AdminUser> {
  const user = await getSession(request);
  if (!user) throw new ApiError(401, 'Please sign in to the newsroom.');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) requireSameOrigin(request);
  return user;
}

export function sessionCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', maxAge: SESSION_SECONDS };
}

export async function requireOwner(request: Request) {
  const user = await requireAdmin(request);
  if (user.role !== 'super_admin') throw new ApiError(403, 'Only the site owner can manage employees.');
  return user;
}

/** Use only the client-address header supplied by the configured hosting edge. */
export function authClientAddress(request: Request): string {
  if (process.env.SUNRISE_STORAGE === 'cloudflare') return request.headers.get('cf-connecting-ip') || 'unknown';
  if (usesNetlifyStorage()) return request.headers.get('x-nf-client-connection-ip') || 'unknown';
  return 'local';
}

export async function authenticate(request: Request, email: string, password: string) {
  requireSameOrigin(request);
  const config = await configuration();
  const address = authClientAddress(request);
  const key = createHmac('sha256', config.secret).update(address).digest('hex');
  if (!(await consumeRateLimit(`login-ip-${key}`, 8, 15 * 60_000))
    || !(await consumeRateLimit('login-global', 60, 60 * 60_000))) {
    throw new ApiError(429, 'Too many sign-in attempts. Please try again later.');
  }
  const emailMatches = equal(email.trim().toLowerCase(), config.email);
  if (emailMatches) {
    const passwordMatches = config.record ? await verifyOwnerPassword(password, config.record) : equal(password, config.password);
    if (passwordMatches) return owner();
    throw new ApiError(401, 'Email or password is incorrect.');
  }
  const employee = await authenticateEmployee(email, password);
  if (!employee || emailMatches) throw new ApiError(401, 'Email or password is incorrect.');
  return { id: employee.id, name: employee.name, role: employee.role } satisfies AdminUser;
}
