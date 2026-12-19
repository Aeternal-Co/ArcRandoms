import type { Metadata } from 'next';
import { CustomWorkbench } from '@/components/custom-workbench';
export const metadata: Metadata = { title: 'Custom Randomizers' };
export default async function CustomPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const { edit } = await searchParams;
  const editId = typeof edit === 'string' ? edit : undefined;
  return <CustomWorkbench key={editId ?? 'draft'} editId={editId} />;
}
