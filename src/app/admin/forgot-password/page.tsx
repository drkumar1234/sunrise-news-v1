'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';
import { adminRequest } from '@/lib/admin-client';
export default function ForgotPasswordPage() {
  const [email,setEmail]=useState(''), [code,setCode]=useState(''), [password,setPassword]=useState(''), [confirmPassword,setConfirmPassword]=useState('');
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [done,setDone]=useState(false), [visible,setVisible]=useState(false);
  const [signedIn,setSignedIn]=useState(false),[successMessage,setSuccessMessage]=useState('');
  const [sending,setSending]=useState(false),[sent,setSent]=useState(false),[cooldown,setCooldown]=useState(0),[emailStatus,setEmailStatus]=useState('');
  useEffect(()=>{if(cooldown<=0)return;const timer=setTimeout(()=>setCooldown(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(timer);},[cooldown]);
  async function sendCode(){
    if(sending||busy||cooldown>0)return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){setError('Enter your owner email address first.');return;}
    setSending(true);setError('');setEmailStatus('');
    try{const result=await adminRequest<{message:string}>('/api/auth/recovery-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});setEmailStatus(result.message);setCode('');setSent(true);setCooldown(60);}
    catch(cause){setError(cause instanceof Error?cause.message:'Unable to send a recovery email.');}finally{setSending(false);}
  }
  async function submit(event:React.FormEvent){
    event.preventDefault(); if(busy||sending)return;
    if(password!==confirmPassword){setError('The new passwords must match.');return;}
    setBusy(true);setError('');
    try{const result=await adminRequest<{passwordChanged:boolean;signedIn:boolean;message:string}>('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,code:code.trim(),password,confirmPassword})});setSignedIn(result.signedIn===true);setSuccessMessage(result.message);setCode('');setPassword('');setConfirmPassword('');setDone(true);}
    catch(cause){setError(cause instanceof Error?cause.message:'Unable to reset the password.');}finally{setBusy(false);}
  }
  return <main className="min-h-screen bg-slate-950 flex items-center justify-center p-5"><div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-5">
    <Logo variant="dark" size="lg" className="mx-auto"/>
    <h1 className="text-2xl font-black text-center">Reset owner password</h1>
    {done?<div className="space-y-4"><p role="status" className="bg-green-50 text-green-900 p-4 rounded-xl">{signedIn ? 'Your password has been changed. Previous sessions have been revoked, and you are now signed in.' : successMessage}</p><Link href={signedIn ? '/admin' : '/admin/login'} prefetch={false} className="block text-center bg-brand-navy text-white rounded-xl p-3 font-bold">{signedIn ? 'Continue to dashboard' : 'Sign in with new password'}</Link></div>:<>
      <p className="text-sm text-slate-600">Enter your owner email and request a recovery code. Emailed codes expire in 15 minutes and work once. Employee accounts should contact the newsroom owner.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-semibold">Owner email address<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} disabled={busy||sending} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/></label>
        <button type="button" onClick={sendCode} disabled={busy||sending||cooldown>0} className="w-full border border-brand-orange text-brand-orange font-bold rounded-xl p-3 disabled:opacity-50">{sending?'Sending…':cooldown>0?`Resend available in ${cooldown}s`:sent?'Resend Recovery Code':'Send Recovery Code'}</button>
        {emailStatus&&<p role="status" className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3">{emailStatus}</p>}
        <label className="block text-sm font-semibold">Recovery code<input type="password" autoComplete="off" required maxLength={128} value={code} onChange={event=>setCode(event.target.value)} disabled={busy||sending} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/><span className="block text-xs font-normal text-slate-500 mt-1">Paste the code from the newest recovery email. A private backup code also works.</span></label>
        <label className="block text-sm font-semibold">New password<input type={visible?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={1024} value={password} onChange={event=>setPassword(event.target.value)} disabled={busy||sending} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/><span className="block text-xs font-normal text-slate-500 mt-1">At least 12 characters.</span></label>
        <label className="block text-sm font-semibold">Confirm new password<input type={visible?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={1024} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} disabled={busy||sending} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/></label>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={visible} onChange={event=>setVisible(event.target.checked)}/>Show new password</label>
        {error&&<p role="alert" className="bg-red-50 text-red-800 p-3 rounded-lg text-sm">{error}</p>}
        <button type="submit" disabled={busy||sending} className="w-full bg-brand-navy text-white font-bold rounded-xl p-3 disabled:opacity-50">{busy?'Changing password…':'Set new password'}</button>
      </form><Link href="/admin/login" prefetch={false} className="block text-sm text-center text-brand-orange underline">Back to sign in</Link>
    </>}
  </div></main>;
}
