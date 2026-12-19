import type { Metadata } from 'next';
import { SignInPanel } from '@/components/signin-panel';
export const metadata: Metadata = { title: 'Sign In' };
export default function SignInPage() {
  return <SignInPanel />;
}
