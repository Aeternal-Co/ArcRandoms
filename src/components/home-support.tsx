'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Coffee, ExternalLink, Mail, ShieldCheck } from 'lucide-react';
import { tipCents, type SupportConfig } from '@/lib/support';
import { ContactVerification } from './contact-verification';

export function HomeSupport({ config: initialConfig }: { config: SupportConfig }) {
  const [config, setConfig] = useState(initialConfig);
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/support', { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json();
        if (
          typeof body.stripeConfigured === 'boolean' &&
          (body.turnstileSiteKey === null || typeof body.turnstileSiteKey === 'string') &&
          !abort.signal.aborted
        )
          setConfig({
            stripeConfigured: body.stripeConfigured,
            turnstileSiteKey: body.turnstileSiteKey,
          });
      })
      .catch(() => {
        /* Keep the safe server-rendered configuration. */
      });
    return () => abort.abort();
  }, []);
  const [amount, setAmount] = useState('5');
  const [tipBusy, setTipBusy] = useState(false);
  const [tipError, setTipError] = useState('');
  const [checking, setChecking] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState('');
  const [contactError, setContactError] = useState('');
  const verifying = useRef(false);
  const checkoutAttempt = useRef<{ amount: string; id: string } | null>(null);

  async function tip(event: FormEvent) {
    event.preventDefault();
    setTipError('');
    try {
      tipCents(amount);
      setTipBusy(true);
      if (checkoutAttempt.current?.amount !== amount)
        checkoutAttempt.current = { amount, id: crypto.randomUUID() };
      const response = await fetch('/api/tips/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount, requestId: checkoutAttempt.current!.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to open checkout.');
      const url = new URL(body.url);
      if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com')
        throw new Error('Unable to open checkout.');
      checkoutAttempt.current = null;
      window.location.assign(url.href);
    } catch (error) {
      setTipError(error instanceof Error ? error.message : 'Unable to open checkout.');
    } finally {
      setTipBusy(false);
    }
  }
  const reveal = useCallback(async (token: string) => {
    if (verifying.current) return;
    verifying.current = true;
    setChecking(true);
    setContactError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const body = await response.json();
      if (!response.ok || typeof body.email !== 'string')
        throw new Error(body.error || 'Unable to reveal the email address.');
      setEmail(body.email);
      setChallengeOpen(false);
    } catch (error) {
      setContactError(
        error instanceof Error ? error.message : 'Verification failed. Please try again.',
      );
      setAttempt((value) => value + 1);
    } finally {
      verifying.current = false;
      setChecking(false);
    }
  }, []);
  return (
    <>
      <section id="support" className="home-support-section" aria-labelledby="support-title">
        <div className="support-copy">
          <Coffee className="section-symbol" size={34} />
          <h2 id="support-title">Consider buying me a coffee!</h2>
          <p>If Arc Randoms helps you plan your next raid, you can support its development.</p>
        </div>
        <form className="tip-form" onSubmit={tip}>
          <label htmlFor="tip-amount">
            Tip amount <span>USD</span>
          </label>
          <div className="tip-amount">
            <span aria-hidden="true">$</span>
            <input
              id="tip-amount"
              type="number"
              inputMode="decimal"
              min="0.50"
              max="999999.99"
              step="0.01"
              required
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setTipError('');
              }}
              aria-describedby="tip-help"
            />
          </div>
          <p id="tip-help" className="field-help">
            $5 suggested. Choose any amount from $0.50 USD.
          </p>
          <button
            className="button button-primary"
            type="submit"
            disabled={!config.stripeConfigured || tipBusy}
          >
            <Coffee size={17} />
            {tipBusy ? 'Opening checkout…' : 'Buy me a coffee'}
            <ExternalLink size={14} />
          </button>
          <p className="field-help">
            {config.stripeConfigured
              ? 'Secure checkout with Stripe.'
              : 'Tips are not available yet. Check back soon.'}
          </p>
          {tipError && (
            <p className="error-message" role="alert">
              {tipError}
            </p>
          )}
        </form>
      </section>
      <section id="contact" className="home-contact-section" aria-labelledby="contact-title">
        <div className="support-copy">
          <span className="eyebrow muted">CONTACT</span>
          <h2 id="contact-title">Ryan Kane</h2>
          <p>Creator of Arc Randoms. Have feedback, a bug report, or a question? Get in touch.</p>
        </div>
        <div className="contact-actions">
          {email ? (
            <a className="contact-email" href={`mailto:${email}`}>
              <Mail size={20} />
              {email}
            </a>
          ) : (
            <>
              <p>
                <ShieldCheck size={18} />
                Complete a quick verification to reveal my email.
              </p>
              {!challengeOpen && (
                <button
                  className="button button-outline"
                  disabled={!config.turnstileSiteKey}
                  onClick={() => setChallengeOpen(true)}
                >
                  <Mail size={17} />
                  Reveal email
                </button>
              )}
              {challengeOpen && config.turnstileSiteKey && (
                <ContactVerification
                  key={attempt}
                  siteKey={config.turnstileSiteKey}
                  onToken={reveal}
                />
              )}
              {!config.turnstileSiteKey && (
                <p className="field-help">Email verification is temporarily unavailable.</p>
              )}
              {checking && <p role="status">Verifying…</p>}
            </>
          )}
          {contactError && (
            <p className="error-message" role="alert">
              {contactError}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
