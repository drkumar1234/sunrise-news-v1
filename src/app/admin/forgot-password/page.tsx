'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';
import { adminRequest } from '@/lib/admin-client';
export default function ForgotPasswordPage() {
  const [email,setEmail]=useState(''), [code,setCode]=useState(''), [password,setPassword]=useState(''), [confirmPassword,setConfirmPassword]=useState('');
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [done,setDone]=useState(false), [visible,setVisible]=useState(false);
  async function submit(event:React.FormEvent){
    event.preventDefault(); if(busy)return;
    if(password!==confirmPassword){setError('The new passwords must match.');return;}
    setBusy(true);setError('');
    try{await adminRequest('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,code:code.trim(),password,confirmPassword})});setCode('');setPassword('');setConfirmPassword('');setDone(true);}
    catch(cause){setError(cause instanceof Error?cause.message:'Unable to reset the password.');}finally{setBusy(false);}
  }
  return <main className="min-h-screen bg-slate-950 flex items-center justify-center p-5"><div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-5">
    <Logo variant="dark" size="lg" className="mx-auto"/>
    <h1 className="text-2xl font-black text-center">Reset owner password</h1>
    {done?<div className="space-y-4"><p role="status" className="bg-green-50 text-green-900 p-4 rounded-xl">Your password has been changed. Previous sessions have been revoked. Sign in with your new password.</p><Link href="/admin/login" prefetch={false} className="block text-center bg-brand-navy text-white rounded-xl p-3 font-bold">Return to sign in</Link></div>:<>
      <p className="text-sm text-slate-600">Use your owner email and one unused private recovery code. Each code works once. Employee accounts should contact the newsroom owner.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-semibold">Owner email address<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} disabled={busy} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/></label>
        <label className="block text-sm font-semibold">Recovery code<input type="password" autoComplete="off" required maxLength={128} value={code} onChange={event=>setCode(event.target.value)} disabled={busy} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/><span className="block text-xs font-normal text-slate-500 mt-1">Use a code from your private recovery file. This is not your login password.</span></label>
        <label className="block text-sm font-semibold">New password<input type={visible?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={1024} value={password} onChange={event=>setPassword(event.target.value)} disabled={busy} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/><span className="block text-xs font-normal text-slate-500 mt-1">At least 12 characters.</span></label>
        <label className="block text-sm font-semibold">Confirm new password<input type={visible?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={1024} value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} disabled={busy} className="block w-full border border-slate-300 rounded-xl p-3 mt-1"/></label>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={visible} onChange={event=>setVisible(event.target.checked)}/>Show new password</label>
        {error&&<p role="alert" className="bg-red-50 text-red-800 p-3 rounded-lg text-sm">{error}</p>}
        <button type="submit" disabled={busy} className="w-full bg-brand-navy text-white font-bold rounded-xl p-3 disabled:opacity-50">{busy?'Changing password…':'Set new password'}</button>
      </form><Link href="/admin/login" prefetch={false} className="block text-sm text-center text-brand-orange underline">Back to sign in</Link>
    </>}
  </div></main>;
}
