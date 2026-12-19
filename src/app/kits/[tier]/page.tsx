import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { KitRoller } from '@/components/kit-roller';
import type { KitTier } from '@/lib/types';
import { KIT_PRESENTATION } from '@/lib/kit-presentation';
export async function generateMetadata({
  params,
}: {
  params: Promise<{ tier: string }>;
}): Promise<Metadata> {
  const { tier } = await params;
  if (!['green', 'blue', 'pink'].includes(tier)) notFound();
  return { title: `${KIT_PRESENTATION[tier as KitTier].name} Kit Randomizer` };
}
export default async function KitPage({ params }: { params: Promise<{ tier: string }> }) {
  const { tier } = await params;
  if (!['green', 'blue', 'pink'].includes(tier)) notFound();
  return <KitRoller key={tier} tier={tier as KitTier} />;
}
