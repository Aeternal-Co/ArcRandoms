import type { Metadata } from 'next';
import { SavedLibrary } from '@/components/saved-library';
export const metadata: Metadata = { title: 'My Randomizers' };
export default function MyRandomizersPage() {
  return <SavedLibrary />;
}
