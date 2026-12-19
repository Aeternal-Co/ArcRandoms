import type { Metadata } from 'next';
import { SignInPanel } from '@/components/signin-panel';
export const metadata: Metadata = {
  title: 'Choose New Password',
  robots: { index: false, follow: false },
};
export default function ResetPasswordPage() {
  return <SignInPanel view="reset-password" />;
}
