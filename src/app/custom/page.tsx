import type { Metadata } from 'next';
import { CustomWorkbench } from '@/components/custom-workbench';
export const metadata: Metadata = { title: 'Custom Randomizers' };
export default function CustomPage() {
  return <CustomWorkbench />;
}
