'use client';
import { createAuthClient } from '@neon/auth/next';
export const authClient = createAuthClient();
export { authErrorCode, authErrorMessage } from './auth-errors';
