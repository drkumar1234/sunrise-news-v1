import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual, webcrypto } from 'node:crypto';
import { readJSON, mutateJSON } from './storage';

type PasswordRecord = { email: string; bootstrap: string; salt: string; hash: string; iterations: number };
type RecoveryState = { credential?: PasswordRecord; usedCodes: string[] };
const empty = (): RecoveryState => ({ usedCodes: [] });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const bootstrapId = (email: string, password: string) => digest(email + '\0' + password);
export async function ownerPasswordRecord(email: string, bootstrap: string) {
  const state = await readJSON('sunrise-auth', 'owner-password-v1', empty);
  const record = state.credential;
  return record?.email === email && record.bootstrap === bootstrapId(email, bootstrap) ? record : null;
}
async function derive(password: string, salt: string, iterations: number) {
  if (!process.env.ADMIN_PASSWORD) throw new Error('Owner password configuration missing.');
  // Workers caps each PBKDF2 operation at 100,000 iterations. The bootstrap
  // secret is a separate, domain-separated pepper, never stored with the hash.
  const key = await webcrypto.subtle.importKey('raw', createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('owner-password-v1\0').update(password).digest(), 'PBKDF2', false, ['deriveBits']);
  const value = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(salt, 'hex'), iterations }, key, 256);
  return Buffer.from(value).toString('hex');
}
export async function verifyOwnerPassword(password: string, record: PasswordRecord) {
  if (record.iterations !== 100000 || !/^[a-f0-9]{64}$/.test(record.hash) || !/^[a-f0-9]{64}$/.test(record.salt)) throw new Error('Invalid stored owner credential.');
  return timingSafeEqual(Buffer.from(await derive(password, record.salt, record.iterations), 'hex'), Buffer.from(record.hash, 'hex'));
}
export class RecoveryError extends Error { constructor(message: string, readonly status: number) { super(message); } }
export async function resetOwnerPassword(email: string, code: string, password: string) {
  const ownerEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const bootstrap = process.env.ADMIN_PASSWORD;
  let hashes: string[];
  try { hashes = JSON.parse(process.env.ADMIN_RECOVERY_CODE_HASHES || '[]'); } catch { throw new RecoveryError('Password recovery is not configured. Contact the site owner.', 503); }
  if (!ownerEmail || !bootstrap || !Array.isArray(hashes) || !hashes.length || hashes.length > 20 || hashes.some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))) throw new RecoveryError('Password recovery is not configured. Contact the site owner.', 503);
  const codeHash = digest(code);
  const matches = hashes.map(hash => timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(codeHash, 'hex'))).some(Boolean);
  if (email.trim().toLowerCase() !== ownerEmail || !matches) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
  if (password.length < 12 || password.length > 1024 || !password.trim()) throw new RecoveryError('Use a password between 12 and 1024 characters.', 400);
  const state = await readJSON('sunrise-auth', 'owner-password-v1', empty);
  if (state.usedCodes.includes(codeHash)) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
  const salt = randomBytes(32).toString('hex');
  const credential: PasswordRecord = { email: ownerEmail, bootstrap: bootstrapId(ownerEmail, bootstrap), salt, hash: await derive(password, salt, 100000), iterations: 100000 };
  await mutateJSON('sunrise-auth', 'owner-password-v1', empty, current => {
    if (current.usedCodes.includes(codeHash)) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
    current.usedCodes.push(codeHash);
    current.credential = credential;
  });
}
