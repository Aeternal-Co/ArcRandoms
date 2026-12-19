import type { Metadata } from 'next';
import { CustomRoller } from '@/components/custom-roller';

export const metadata: Metadata = { title: 'Roll Custom Randomizer' };

export default async function CustomRollPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const { id } = await searchParams;
  const savedId = id === undefined ? undefined : typeof id === 'string' ? id : '';
  return <CustomRoller key={savedId ?? 'draft'} savedId={savedId} />;
}
