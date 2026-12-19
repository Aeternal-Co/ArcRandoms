'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AudioLines, VolumeX, Menu, X, LogOut } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useState } from 'react';
import { useApp } from './app-provider';
import { authClient } from '@/lib/auth-client';

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>
        ARC<span className="brand-light">RANDOMS</span>
      </span>
    </span>
  );
}
export function Header() {
  const pathname = usePathname();
  const { account, muted, toggleMute } = useApp();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  async function logout() {
    setSigningOut(true);
    setSignOutError('');
    try {
      if (account.authMode === 'neon') {
        const result = await authClient.signOut();
        if (result.error) throw result.error;
        window.location.assign('/');
      } else await signOut({ callbackUrl: '/' });
    } catch {
      setSigningOut(false);
      setSignOutError('Unable to sign out. Please try again.');
    }
  }
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" aria-label="Arc Randoms home">
          <Brand />
        </Link>
        <button
          className="icon-button mobile-menu"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          aria-label="Main navigation"
          className={open ? 'nav open' : 'nav'}
          onClick={() => setOpen(false)}
        >
          <Link className={pathname === '/' ? 'nav-link active' : 'nav-link'} href="/">
            Home
          </Link>
          <Link className={pathname === '/custom' ? 'nav-link active' : 'nav-link'} href="/custom">
            Custom Randomizers
          </Link>
          <Link
            className={pathname === '/my-randomizers' ? 'nav-link active' : 'nav-link'}
            href="/my-randomizers"
          >
            My Randomizers
          </Link>
          <span className="nav-divider" />
          <button
            className="icon-button"
            onClick={toggleMute}
            title={muted ? 'Enable sound effects' : 'Mute sound effects'}
            aria-label={muted ? 'Enable sound effects' : 'Mute sound effects'}
            aria-pressed={!muted}
          >
            {muted ? <VolumeX size={17} /> : <AudioLines size={17} />}
          </button>
          {account.user ? (
            <button
              className="button button-small button-outline"
              disabled={signingOut}
              onClick={() => void logout()}
            >
              <LogOut size={14} /> {signingOut ? 'Signing out…' : 'Sign Out'}
            </button>
          ) : (
            <Link className="button button-small button-outline" href="/signin">
              Sign In
            </Link>
          )}
        </nav>
        {signOutError && (
          <p className="error-message" role="alert">
            {signOutError}
          </p>
        )}
      </div>
    </header>
  );
}
export function Footer() {
  const { catalogNote } = useApp();
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <Link href="/">
          <Brand />
        </Link>
        <a
          className="game-wordmark"
          href="https://arcraiders.com"
          target="_blank"
          rel="noreferrer"
          aria-label="Official ARC Raiders website"
        >
          <img
            src="/brand/arc-raiders.svg"
            alt="ARC Raiders"
            width="125"
            height="15"
            loading="lazy"
          />
        </a>
      </div>
      <div className="footer-bottom">
        <p>
          Unofficial fan project. Not affiliated with or endorsed by Embark Studios. ARC Raiders and
          game assets belong to their respective owners. Equip your loadout manually.
        </p>
        <div>
          <a href="https://metaforge.app/arc-raiders" target="_blank" rel="noreferrer">
            Item data: MetaForge
          </a>
          <span>{catalogNote}</span>
        </div>
      </div>
    </footer>
  );
}
