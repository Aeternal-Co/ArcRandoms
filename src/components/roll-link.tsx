'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useApp } from './app-provider';

export function RollLink({
  href,
  children,
  ...props
}: {
  href: string;
  children: ReactNode;
  className?: string;
  'aria-current'?: 'page';
}) {
  const { prepareRoll } = useApp();
  return (
    <Link {...props} href={href} onNavigate={() => prepareRoll(href)}>
      {children}
    </Link>
  );
}
