'use client';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function ContactVerification({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [size, setSize] = useState<'compact' | 'flexible'>('compact');
  useEffect(() => {
    if (!container.current) return;
    const element = container.current;
    const update = () => setSize(element.clientWidth >= 300 ? 'flexible' : 'compact');
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!ready || !container.current) return;
    if (!window.turnstile) {
      setError('Verification could not load. Refresh the page to try again.');
      return;
    }
    const api = window.turnstile;
    let id: string;
    try {
      id = api.render(container.current, {
        sitekey: siteKey,
        action: 'contact_email',
        theme: 'dark',
        size,
        callback: onToken,
        'error-callback': () =>
          setError('Verification could not load. Refresh the page to try again.'),
        'expired-callback': () => setError('Verification expired. Refresh the page to try again.'),
      });
    } catch {
      setError('Verification could not load. Refresh the page to try again.');
      return;
    }
    return () => {
      try {
        api.remove(id);
      } catch {
        /* Already removed by the provider. */
      }
    };
  }, [ready, siteKey, onToken, size]);
  return (
    <>
      <Script
        id="arc-contact-verification"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() =>
          setError('Verification could not load. Check your connection and try again.')
        }
      />
      {!ready && !error && <p role="status">Loading verification…</p>}
      <div ref={container} className="contact-challenge" />
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
