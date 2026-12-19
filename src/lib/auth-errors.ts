/** Neon throws normalized errors and keeps the original Better Auth code in .error. */
export function authErrorCode(error: unknown): string {
  if (typeof error !== 'object' || !error) return '';
  if (
    'error' in error &&
    typeof error.error === 'object' &&
    error.error &&
    'code' in error.error &&
    typeof error.error.code === 'string'
  )
    return error.error.code;
  if (!('code' in error) || typeof error.code !== 'string') return '';
  if (error.code === 'invalid_credentials') return 'INVALID_EMAIL_OR_PASSWORD';
  if (error.code === 'email_not_confirmed') return 'EMAIL_NOT_VERIFIED';
  if (error.code === 'over_request_rate_limit' || error.code === 'over_email_send_rate_limit')
    return 'TOO_MANY_REQUESTS';
  return error.code;
}

export function authErrorMessage(error: unknown): string {
  switch (authErrorCode(error)) {
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_PASSWORD':
      return 'Email or password is incorrect.';
    case 'EMAIL_NOT_VERIFIED':
      return 'Verify your email before signing in.';
    case 'OTP_EXPIRED':
    case 'INVALID_OTP':
      return 'That code is invalid or expired. Request a new code.';
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
      return 'This reset link has expired. Request a new one.';
    case 'TOO_MANY_REQUESTS':
      return 'Too many attempts. Please wait before trying again.';
    default:
      return 'Unable to complete this request. Check your details and try again.';
  }
}
