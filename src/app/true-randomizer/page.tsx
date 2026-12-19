import type { Metadata } from 'next';
import { TrueRandomizer } from '@/components/true-randomizer';

export const metadata: Metadata = {
  title: 'True Randomizer',
  description: 'Random ARC Raiders weapons, levels, attachments and combat supplies.',
};

export default function TrueRandomizerPage() {
  return <TrueRandomizer />;
}
