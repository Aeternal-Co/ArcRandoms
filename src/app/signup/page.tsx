import type { Metadata } from 'next';
import { SignInPanel } from '@/components/signin-panel';
export const metadata: Metadata = { title: 'Create Account' };
export default function SignUpPage() {
  return <SignInPanel view="signup" />;
}
