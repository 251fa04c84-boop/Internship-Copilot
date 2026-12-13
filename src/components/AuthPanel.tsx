import React, { useEffect, useState } from 'react';
import { supabaseClient } from '../utils/supabase';

export function AuthPanel() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseClient) return;

    let alive = true;
    void supabaseClient.auth.getSession().then(({ data }) => {
      if (alive) setSignedInEmail(data.session?.user.email ?? null);
    });

    const { data: listener } = supabaseClient.auth.onAuthStateChange(
      (_event, session) => {
        if (alive) setSignedInEmail(session?.user.email ?? null);
      }
    );

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setCooldownSeconds((remaining) => Math.max(0, remaining - 1)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  if (!supabaseClient) {
    return (
      <span role="status" className="text-xs text-amber-700 dark:text-amber-300">
        Sign-in configuration required
      </span>
    );
  }

  const sendLink = async () => {
    if (!supabaseClient || busy || cooldownSeconds > 0) return;
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setMessage('Enter your email address.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email: normalizedEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setCooldownSeconds(30);
      setMessage('If this address can receive sign-in links, an email has been requested. Check Inbox and Spam. Wait before requesting another link.');
    } catch (caught) {
      const authError = caught as { status?: number; code?: string; message?: string };
      const isRateLimited =
        authError.status === 429 ||
        authError.code === 'over_email_send_rate_limit' ||
        /rate.?limit|too many requests/i.test(authError.message ?? '');

      if (isRateLimited) {
        setCooldownSeconds(60);
        setMessage('Supabase is limiting email requests. Please wait at least 60 seconds before trying once more. The provider may require a longer wait.');
      } else if (
        authError.code === 'email_address_not_authorized' ||
        /email.*not authorized|not allowed to send/i.test(authError.message ?? '')
      ) {
        setMessage('Supabase email delivery is not authorized for this address. Configure a custom SMTP provider in Supabase Auth.');
      } else {
        setMessage('The sign-in request failed. Check your connection and Supabase Auth email settings, then try again later.');
      }
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabaseClient) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;
      setMessage('You have signed out.');
    } catch {
      setMessage('Sign-out failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="order-3 flex w-full flex-wrap items-center justify-end gap-2 sm:order-none sm:w-auto">
      {signedInEmail ? (
        <>
          <span className="max-w-36 truncate text-xs text-slate-600 dark:text-slate-300"
            title={signedInEmail}>
            {signedInEmail}
          </span>
          <button type="button" onClick={() => void signOut()} disabled={busy}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
            Sign out
          </button>
        </>
      ) : (
        <>
          <label className="sr-only" htmlFor="internpilot-auth-email">Email for sign-in</label>
          <input id="internpilot-auth-email" type="email" autoComplete="email"
            value={email} onChange={(event) => setEmail(event.target.value)}
            placeholder="Email for sign-in"
            className="w-32 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 sm:w-44" />
          <button type="button" onClick={() => void sendLink()}
            disabled={busy || cooldownSeconds > 0}
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">
            {busy ? 'Please wait…' : cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Email me a link'}
          </button>
        </>
      )}
      {message && <span role="status" aria-live="polite" className="w-full text-right text-xs text-slate-500">{message}</span>}
    </div>
  );
}
