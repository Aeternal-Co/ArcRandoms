import type { Metadata } from 'next';
import { SignInPanel } from '@/components/signin-panel';
export const metadata: Metadata = { title: 'Reset Password' };
export default function ForgotPasswordPage() {
  return <SignInPanel view="forgot-password" />;
}
