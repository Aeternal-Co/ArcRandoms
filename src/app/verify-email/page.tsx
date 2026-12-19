import type { Metadata } from 'next';
import { SignInPanel } from '@/components/signin-panel';
export const metadata: Metadata = { title: 'Verify Email' };
export default function VerifyEmailPage() {
  return <SignInPanel view="verify-email" />;
}
