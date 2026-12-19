'use client';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { Github, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { authClient, authErrorCode, authErrorMessage } from '@/lib/auth-client';
import { useApp } from './app-provider';

export type AuthView = 'signin' | 'signup' | 'forgot-password' | 'reset-password' | 'verify-email';
const titles: Record<AuthView, string> = {
  signin: 'Sign in',
  signup: 'Create an account',
  'forgot-password': 'Reset your password',
  'reset-password': 'Choose a new password',
  'verify-email': 'Verify your email',
};
const actions: Record<AuthView, string> = {
  signin: 'Sign in',
  signup: 'Create account',
  'forgot-password': 'Send reset link',
  'reset-password': 'Save new password',
  'verify-email': 'Verify email',
};

export function SignInPanel({ view = 'signin' }: { view?: AuthView }) {
  const { account, accountLoading, accountError } = useApp();
  const [step, setStep] = useState(view);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setResetToken(query.get('token') ?? '');
    if (query.get('error')) setError('Sign-in could not be completed. Please try again.');
  }, []);
  const unavailable = accountLoading || !account.configured || account.authMode !== 'neon';
  const socialView = step === 'signin' || step === 'signup';
  const newPassword = step === 'signup' || step === 'reset-password';
  const passwordView = step === 'signin' || newPassword;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || busy) return;
    setError('');
    setNotice('');
    if (newPassword && password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }
    setBusy('email');
    try {
      if (step === 'signup') {
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          callbackURL: `${window.location.origin}/auth/callback`,
        });
        if (result.error) throw result.error;
        setPassword('');
        setConfirmation('');
        const session = await authClient.getSession();
        if (session.error) throw session.error;
        if (session.data?.user) {
          window.location.assign('/my-randomizers');
          return;
        }
        setStep('verify-email');
        setNotice(
          'Account created. Enter your email verification code, or follow the verification link in your email.',
        );
      } else if (step === 'signin') {
        const result = await authClient.signIn.email({ email: email.trim(), password });
        if (result.error) throw result.error;
        window.location.assign('/my-randomizers');
      } else if (step === 'forgot-password') {
        const result = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (result.error) throw result.error;
        setNotice('If an account exists for this email, a password reset link has been sent.');
      } else if (step === 'reset-password') {
        if (!resetToken) {
          setError('This reset link is missing or expired. Request a new one.');
          return;
        }
        const result = await authClient.resetPassword({ newPassword: password, token: resetToken });
        if (result.error) throw result.error;
        setPassword('');
        setConfirmation('');
        setResetToken('');
        window.history.replaceState(null, '', '/reset-password');
        setStep('signin');
        setNotice('Password updated. Sign in with your new password.');
      } else {
        const result = await authClient.emailOtp.verifyEmail({ email: email.trim(), otp: code });
        if (result.error) throw result.error;
        setCode('');
        const session = await authClient.getSession();
        if (session.error) throw session.error;
        if (session.data?.user) {
          window.location.assign('/my-randomizers');
          return;
        }
        setStep('signin');
        setNotice('Email verified. You can now sign in.');
      }
    } catch (err) {
      if (authErrorCode(err) === 'EMAIL_NOT_VERIFIED') setStep('verify-email');
      setError(authErrorMessage(err));
    } finally {
      setBusy('');
    }
  }

  async function social(provider: 'google' | 'github') {
    setBusy(provider);
    setError('');
    setNotice('');
    try {
      if (provider === 'github') await signIn('github', { callbackUrl: '/my-randomizers' });
      else {
        const result = await authClient.signIn.social({
          provider: 'google',
          callbackURL: `${window.location.origin}/auth/callback`,
          errorCallbackURL: `${window.location.origin}/signin?error=oauth`,
        });
        if (result.error) throw result.error;
      }
    } catch {
      setError('Sign-in is unavailable. Please try again.');
      setBusy('');
    }
  }

  async function resendCode() {
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setBusy('resend');
    setError('');
    setNotice('');
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: email.trim(),
        type: 'email-verification',
      });
      if (result.error) throw result.error;
      setNotice('If verification is needed, a new code has been sent.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="page-width signin-page">
      <section className="signin-card">
        <div className="signin-emblem">
          <UserRound size={30} strokeWidth={1.2} />
        </div>
        <h1>{titles[step]}</h1>
        <p>
          {socialView
            ? 'Save and reuse your custom randomizers.'
            : step === 'verify-email'
              ? 'Enter the code sent to your email, or follow your verification link.'
              : 'Use the email address for your Arc Randoms account.'}
        </p>
        {account.user && step !== 'reset-password' ? (
          <>
            <p className="success-message">
              You’re signed in{account.user.name ? ` as ${account.user.name}` : ''}.
            </p>
            <Link className="button button-primary" href="/my-randomizers">
              Open My Randomizers
            </Link>
          </>
        ) : (
          <>
            {account.authMode !== 'github' && (
              <form className="auth-form" onSubmit={submit}>
                <fieldset disabled={Boolean(busy) || unavailable}>
                  {step === 'signup' && (
                    <label htmlFor="auth-name">
                      Name
                      <input
                        id="auth-name"
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={200}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    </label>
                  )}
                  {step !== 'reset-password' && (
                    <label htmlFor="auth-email">
                      Email
                      <input
                        id="auth-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={320}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </label>
                  )}
                  {passwordView && (
                    <label htmlFor="auth-password">
                      {newPassword ? 'New password' : 'Password'}
                      <input
                        id="auth-password"
                        name="password"
                        type="password"
                        autoComplete={newPassword ? 'new-password' : 'current-password'}
                        required
                        minLength={newPassword ? 12 : 1}
                        maxLength={128}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        aria-describedby={newPassword ? 'password-help' : undefined}
                      />
                    </label>
                  )}
                  {newPassword && (
                    <>
                      <small id="password-help">Use 12–128 characters.</small>
                      <label htmlFor="auth-confirmation">
                        Confirm password
                        <input
                          id="auth-confirmation"
                          name="password-confirmation"
                          type="password"
                          autoComplete="new-password"
                          required
                          maxLength={128}
                          value={confirmation}
                          onChange={(event) => setConfirmation(event.target.value)}
                        />
                      </label>
                    </>
                  )}
                  {step === 'verify-email' && (
                    <label htmlFor="auth-code">
                      Verification code
                      <input
                        id="auth-code"
                        name="code"
                        type="text"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6,8}"
                        required
                        minLength={6}
                        maxLength={8}
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                      />
                    </label>
                  )}
                  <button className="button button-primary" type="submit">
                    {busy === 'email'
                      ? 'Please wait…'
                      : accountLoading
                        ? 'Checking sign-in…'
                        : actions[step]}
                  </button>
                </fieldset>
              </form>
            )}
            {step === 'signin' && account.authMode !== 'github' && (
              <div className="auth-links">
                <Link href="/forgot-password">Forgot password?</Link>
                <Link href="/verify-email">Verify email</Link>
              </div>
            )}
            {step === 'reset-password' && (
              <Link className="text-button" href="/forgot-password">
                Request a new reset link
              </Link>
            )}
            {step === 'verify-email' && (
              <button
                className="text-button"
                disabled={unavailable || Boolean(busy)}
                onClick={() => void resendCode()}
              >
                {busy === 'resend' ? 'Sending…' : 'Send a new verification code'}
              </button>
            )}
            {socialView && account.methods?.google && (
              <button
                className="button button-light auth-social"
                disabled={accountLoading || Boolean(busy)}
                onClick={() => void social('google')}
              >
                <span aria-hidden="true" className="google-mark">
                  G
                </span>
                {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
              </button>
            )}
            {socialView && account.methods?.github && (
              <button
                className="button button-light auth-social"
                disabled={accountLoading || Boolean(busy)}
                onClick={() => void social('github')}
              >
                <Github size={19} />
                {busy === 'github' ? 'Opening GitHub…' : 'Continue with GitHub'}
              </button>
            )}
            {step === 'signup' ? (
              <p className="auth-switch">
                Already have an account? <Link href="/signin">Sign in</Link>
              </p>
            ) : (
              <p className="auth-switch">
                <Link href="/signup">Create an account</Link>
                {step !== 'signin' && (
                  <>
                    {' '}
                    · <Link href="/signin">Back to sign in</Link>
                  </>
                )}
              </p>
            )}
          </>
        )}
        {!accountLoading && !account.configured && !accountError && (
          <div className="auth-unconfigured" role="status">
            Account access is unavailable on this installation. All randomization features are ready
            to use as a guest.
          </div>
        )}
        {notice && (
          <p className="auth-notice" role="status">
            {notice}
          </p>
        )}
        {(error || accountError) && (
          <p className="error-message" role="alert">
            {error || accountError}
          </p>
        )}
        <div className="signin-security">
          <ShieldCheck size={17} />
          <span>
            Only an Arc Randoms account is needed. Never enter your ARC Raiders game credentials.
          </span>
        </div>
        <Link className="text-button" href="/custom">
          Continue as a guest
        </Link>
      </section>
    </div>
  );
}
