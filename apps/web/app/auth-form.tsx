'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { adoptSession, AuthSession, publicApi } from '../lib/api';
import { supabase } from '../lib/supabase';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(null); setInfo(null);
    try {
      if (!signup) {
        const session = await publicApi<AuthSession>('/login', { identifier: email.trim(), password });
        await adoptSession(session);
        router.replace('/today');
        return;
      }
      const { data, error: signUpError } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password });
      if (signUpError) throw signUpError;
      if (!data.session) { setInfo('Check your inbox for the confirmation email. Once confirmed, come back and sign in.'); return; }
      router.replace('/today');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

  return <main className="auth-page">
    <div className="auth-panel"><div className="auth-panel-inner"><Link href="/" className="auth-brand"><img src="/brand-icon.png" alt="" width="42" height="42"/><span>MY LIFE <b>OS</b></span></Link><div className="auth-story"><span>YOUR LIFE, IN ONE PLACE</span><h2>Make space for<br/><em>what matters.</em></h2><p>Bring your goals, habits, money, and everyday decisions into a clearer rhythm.</p></div><div className="auth-photo"><img src="https://images.pexels.com/photos/7552361/pexels-photo-7552361.jpeg?auto=compress&cs=tinysrgb&w=1100" alt="Person writing plans in a notebook"/></div><p className="auth-panel-bottom">Design your life. Execute your goals. Become better.</p></div></div>
    <div className="auth-form-panel"><div className="auth-top-link"><Link href="/">Back to website</Link><span>{signup ? 'Already have an account?' : 'New to MY LIFE OS?'} <Link href={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create one'}</Link></span></div><div className="auth-form-wrap"><span className="auth-eyebrow">{signup ? 'BEGIN HERE' : 'WELCOME BACK'}</span><h1>{signup ? 'Your next chapter starts here.' : 'Welcome back.'}</h1><p className="auth-subtitle">{signup ? 'Create your account and start building a life that feels more intentional.' : 'Pick up where you left off. Your plans are waiting for you.'}</p><form onSubmit={submit} className="auth-form"><label htmlFor="auth-email">Email address</label><input id="auth-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={event=>setEmail(event.target.value)}/><label htmlFor="auth-password">Password</label><div className="auth-password"><input id="auth-password" type={showPassword?'text':'password'} required minLength={8} autoComplete={signup?'new-password':'current-password'} placeholder={signup?'At least 8 characters':'Enter your password'} value={password} onChange={event=>setPassword(event.target.value)}/><button type="button" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?'Hide':'Show'}</button></div>{signup && <p className="auth-hint">Use at least 8 characters. You may need to confirm your email before signing in.</p>}{error && <p className="auth-alert error" role="alert">{error}</p>}{info && <p className="auth-alert success" role="status">{info} <Link href="/login">Go to sign in</Link></p>}<button className="auth-submit" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'}<span aria-hidden="true">↗</span></button></form><p className="auth-switch">{signup?'Already have an account?':'Do not have an account yet?'} <Link href={signup?'/login':'/signup'}>{signup?'Sign in':'Create your account'}</Link></p></div><div className="auth-bottom">MY LIFE OS <span>Personal planning, at your pace.</span></div></div>
  </main>;
}
