'use client';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { Github, ShieldCheck, Bookmark, Dice5 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from './app-provider';
export function SignInPanel() {
  const { account, accountLoading, accountError } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('error'))
      setError('Sign-in could not be completed. Please try again.');
  }, []);
  return (
    <div className="page-width signin-page">
      <section className="signin-card">
        <div className="signin-emblem">
          <Bookmark size={30} strokeWidth={1.2} />
        </div>
        <div className="eyebrow muted">KEEP YOUR FAVORITES CLOSE</div>
        <h1>Welcome back, raider.</h1>
        <p>
          Save your randomizers. Keep your rules.
          <br />
          Come back ready for another raid.
        </p>
        <div className="signin-benefits">
          <span>
            <Bookmark size={16} />
            Custom rules
          </span>
          <span>
            <Dice5 size={16} />
            Reusable presets
          </span>
        </div>
        {account.user ? (
          <>
            <p className="success-message">
              Youâ€™re signed in{account.user.name ? ` as ${account.user.name}` : ''}.
            </p>
            <Link className="button button-primary" href="/my-randomizers">
              Open My Randomizers
            </Link>
          </>
        ) : (
          <button
            className="button button-light github-button"
            disabled={accountLoading || !account.configured || busy}
            onClick={() => {
              setBusy(true);
              void signIn('github', { callbackUrl: '/my-randomizers' }).catch(() => {
                setBusy(false);
                setError('Sign-in is unavailable. Please try again.');
              });
            }}
          >
            <Github size={19} />
            {accountLoading
              ? 'Checking sign-inâ€¦'
              : busy
                ? 'Opening GitHubâ€¦'
                : 'Continue with GitHub'}
          </button>
        )}
        {!accountLoading && !account.configured && !accountError && (
          <div className="auth-unconfigured" role="status">
            Account saves arenâ€™t connected on this installation yet. All randomization features
            are ready to use as a guest.
          </div>
        )}
        {(error || accountError) && (
          <p className="error-message" role="alert">
            {error || accountError}
          </p>
        )}
        <div className="signin-security">
          <ShieldCheck size={17} />
          <span>
            Uses your GitHub account. We never ask for your ARC Raiders credentials or connect to
            your game.
          </span>
        </div>
        <Link className="text-button" href="/custom">
          Continue as a guest
        </Link>
      </section>
    </div>
  );
}
