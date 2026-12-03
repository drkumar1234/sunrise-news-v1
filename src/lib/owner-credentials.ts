import 'server-only';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual, webcrypto } from 'node:crypto';
import { readJSON, mutateJSON } from './storage';

type PasswordRecord = { email: string; bootstrap: string; salt: string; hash: string; iterations: number };
type EmailCode = { hash: string; expiresAt: number; issuedAt: number; delivered: boolean; credentialHash?: string };
type RecoveryState = { credential?: PasswordRecord; usedCodes: string[]; emailCode?: EmailCode; lastEmailAt?: number };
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
  if (!ownerEmail || !bootstrap || !Array.isArray(hashes) || hashes.length > 20 || hashes.some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))) throw new RecoveryError('Password recovery is not configured. Contact the site owner.', 503);
  const codeHash = digest(code);
  const backupMatches = hashes.map(hash => timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(codeHash, 'hex'))).some(Boolean);
  const state = await readJSON('sunrise-auth', 'owner-password-v1', empty);
  const emailMatches = validEmailCode(state, codeHash);
  if (email.trim().toLowerCase() !== ownerEmail || (!backupMatches && !emailMatches)) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
  if (password.length < 12 || password.length > 1024 || !password.trim()) throw new RecoveryError('Use a password between 12 and 1024 characters.', 400);
  if (state.usedCodes.includes(codeHash)) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
  const salt = randomBytes(32).toString('hex');
  const credential: PasswordRecord = { email: ownerEmail, bootstrap: bootstrapId(ownerEmail, bootstrap), salt, hash: await derive(password, salt, 100000), iterations: 100000 };
  await mutateJSON('sunrise-auth', 'owner-password-v1', empty, current => {
    if (current.usedCodes.includes(codeHash) || (!backupMatches && !validEmailCode(current, codeHash))) throw new RecoveryError('Email or recovery code is incorrect, or the code has already been used.', 400);
    if (backupMatches) current.usedCodes.push(codeHash);
    delete current.emailCode;
    current.credential = credential;
  });
}

function validEmailCode(state: RecoveryState, hash: string) {
  return !!state.emailCode?.delivered && state.emailCode.hash === hash && state.emailCode.expiresAt > Date.now() && state.emailCode.credentialHash === state.credential?.hash;
}
/** Never construct a password-recovery destination from request Host/Origin headers. */
export function ownerRecoveryURL(): string {
  const configured = process.env.RECOVERY_SITE_URL || process.env.URL || process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  const fallback = process.env.SUNRISE_STORAGE === 'netlify'
    ? 'https://sunrise-news-v1.netlify.app'
    : process.env.SUNRISE_STORAGE === 'cloudflare' ? 'https://sunrise-news-v1.drkumarpdr.workers.dev' : undefined;
  try {
    const url = new URL(configured || fallback || '');
    const localDevelopment = process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || (url.protocol !== 'https:' && !(localDevelopment && url.protocol === 'http:'))) throw new Error('Invalid recovery origin.');
    return new URL('/admin/forgot-password', url.origin).toString();
  } catch { throw new RecoveryError('A trusted recovery site address must be configured.', 503); }
}
export async function emailOwnerRecoveryCode(email: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RECOVERY_FROM_EMAIL?.trim();
  if (!key || !from || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)) throw new RecoveryError('Recovery email delivery is not configured yet. Use a private backup code or contact the owner.',503);
  const ownerEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || !process.env.ADMIN_PASSWORD) throw new RecoveryError('Owner recovery is not configured.',503);
  // Never disclose whether a submitted address belongs to an account.
  if (email.trim().toLowerCase() !== ownerEmail) return;
  const recoveryURL = ownerRecoveryURL();
  const code = randomBytes(32).toString('base64url');
  const hash = digest(code), issuedAt = Date.now();
  await mutateJSON('sunrise-auth','owner-password-v1',empty,state=>{
    if (state.lastEmailAt && issuedAt - state.lastEmailAt < 60000) throw new RecoveryError('Wait 60 seconds before requesting another recovery email.',429);
    state.lastEmailAt = issuedAt;
    state.emailCode = {hash,issuedAt,expiresAt:issuedAt+15*60000,delivered:false,credentialHash:state.credential?.hash};
  });
  try {
    const response = await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'owner-recovery/'+randomUUID()},
      body:JSON.stringify({from,to:[ownerEmail],subject:'Sunrise News password recovery code',text:'Your Sunrise News recovery code is:\n\n'+code+'\n\nThis code expires in 15 minutes and works once. If you request another code, use the newest email. Enter it only on '+recoveryURL+' .\n\nIf you did not request this, ignore this email. Your password has not changed.'}),
    });
    const result = await response.json().catch(()=>null) as {id?:string}|null;
    if (!response.ok || !result?.id) throw new Error('Email provider did not accept the message.');
    await mutateJSON('sunrise-auth','owner-password-v1',empty,state=>{if(state.emailCode?.hash===hash)state.emailCode.delivered=true;});
  } catch {
    await mutateJSON('sunrise-auth','owner-password-v1',empty,state=>{if(state.emailCode?.hash===hash)delete state.emailCode;});
    throw new RecoveryError('The recovery email could not be sent. Please try again later or use a private backup code.',502);
  }
}
