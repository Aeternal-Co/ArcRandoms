import { describe, expect, it } from 'vitest';
import { authErrorCode, authErrorMessage } from '../src/lib/auth-errors';
describe('safe provider error presentation', () => {
  it('recognizes the raw Better Auth code inside a normalized Neon SDK error', () => {
    const error = {
      code: 'email_not_confirmed',
      error: { code: 'EMAIL_NOT_VERIFIED', status: 403 },
    };
    expect(authErrorCode(error)).toBe('EMAIL_NOT_VERIFIED');
    expect(authErrorMessage(error)).toBe('Verify your email before signing in.');
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe(
      'Email or password is incorrect.',
    );
  });
  it('never displays raw upstream messages or arbitrary error codes', () => {
    for (const error of [
      new Error('private diagnostic'),
      { code: 'private diagnostic', message: 'private diagnostic' },
      null,
    ])
      expect(authErrorMessage(error)).not.toContain('private diagnostic');
  });
});
