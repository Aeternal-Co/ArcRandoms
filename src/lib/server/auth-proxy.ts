import { z } from 'zod';
import { appOrigin, publicAuthConfig } from './auth-config';
import { getNeonAuth } from './neon-auth';
import { failure, HttpError, privateHeaders, readJson, verifyOrigin } from './http';

const email = z.email().max(320);
const password = z.string().min(1).max(128);
const newPassword = z.string().min(12, 'Use at least 12 characters for your password.').max(128);
const callback = z
  .string()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value, appOrigin()!);
      return url.origin === appOrigin() && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Use an Arc Randoms return address.');
const schemas = {
  'sign-up/email': z
    .object({
      name: z.string().trim().min(1).max(200),
      email,
      password: newPassword,
      callbackURL: callback.optional(),
    })
    .strict(),
  'sign-in/email': z
    .object({
      email,
      password,
      callbackURL: callback.optional(),
      rememberMe: z.boolean().optional(),
    })
    .strict(),
  'sign-in/social': z
    .object({
      provider: z.literal('google'),
      callbackURL: callback,
      errorCallbackURL: callback.optional(),
      newUserCallbackURL: callback.optional(),
      disableRedirect: z.boolean().optional(),
    })
    .strict(),
  'sign-out': z.object({}).strict(),
  'request-password-reset': z.object({ email, redirectTo: callback }).strict(),
  'reset-password': z.object({ newPassword, token: z.string().min(1).max(2048) }).strict(),
  'email-otp/send-verification-otp': z
    .object({ email, type: z.literal('email-verification') })
    .strict(),
  'email-otp/verify-email': z.object({ email, otp: z.string().regex(/^\d{6,8}$/) }).strict(),
};
const safeCodes = new Set([
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_PASSWORD',
  'EMAIL_NOT_VERIFIED',
  'OTP_EXPIRED',
  'INVALID_OTP',
  'INVALID_TOKEN',
  'TOKEN_EXPIRED',
  'TOO_MANY_REQUESTS',
]);

export async function neonAuthHandler(request: Request, path: string[]) {
  try {
    const auth = getNeonAuth();
    if (!auth) throw new HttpError(503, 'Account access is unavailable. Please try again later.');
    const endpoint = path.join('/');
    let forwarded = request;
    if (request.method === 'POST') {
      verifyOrigin(request);
      if (!Object.hasOwn(schemas, endpoint)) throw new HttpError(404, 'Unknown sign-in request.');
      if (endpoint === 'sign-in/social' && !publicAuthConfig().methods.google)
        throw new HttpError(400, 'Google sign-in is unavailable. Use your email and password.');
      const parsed = schemas[endpoint as keyof typeof schemas].safeParse(await readJson(request));
      if (!parsed.success)
        throw new HttpError(400, 'Check your details. New passwords need 12–128 characters.');
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      forwarded = new Request(request.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(parsed.data),
      });
    } else if (request.method !== 'GET' || !['get-session', 'verify-email'].includes(endpoint)) {
      throw new HttpError(404, 'Unknown sign-in request.');
    }
    const response = await auth
      .handler()
      [request.method === 'GET' ? 'GET' : 'POST'](forwarded, { params: Promise.resolve({ path }) });
    for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
    if (response.status >= 400) {
      const data = await response.json().catch(() => null);
      const code =
        response.status === 429
          ? 'TOO_MANY_REQUESTS'
          : safeCodes.has(data?.code)
            ? data.code
            : 'AUTH_FAILED';
      response.headers.delete('content-length');
      return new Response(
        JSON.stringify({
          code,
          message: 'Unable to complete the account request. Please try again.',
        }),
        { status: response.status, headers: response.headers },
      );
    }
    return response;
  } catch (error) {
    return failure(error);
  }
}
