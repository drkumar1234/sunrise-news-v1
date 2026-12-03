import { createHash } from 'node:crypto';
import { requireSameOrigin, json, apiError } from '@/lib/auth';
import { consumeRateLimit } from '@/lib/storage';
import { emailOwnerRecoveryCode, RecoveryError } from '@/lib/owner-credentials';
import { readJson, onlyKeys, string } from '@/lib/validation';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    requireSameOrigin(request);
    const address=process.env.SUNRISE_STORAGE==='cloudflare'?request.headers.get('cf-connecting-ip')||'unknown':'local';
    if(!(await consumeRateLimit('recovery-email-ip-'+createHash('sha256').update(address).digest('hex'),5,60*60000))||!(await consumeRateLimit('recovery-email-global',20,60*60000)))return json({error:'Too many recovery email requests. Please try again later.'},429);
    const input=await readJson(request,2048);onlyKeys(input,['email']);const email=string(input.email,'email',254,true);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'Enter a valid owner email address.'},400);
    await emailOwnerRecoveryCode(email);
    return json({message:'If this address is the registered owner, a recovery email has been requested. Check your inbox and spam folder. Use the newest code within 15 minutes.'});
  }catch(error){return error instanceof RecoveryError?json({error:error.message},error.status):apiError(error);}
}
