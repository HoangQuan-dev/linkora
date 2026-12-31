import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function AddressPlate({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('plate inline-flex min-w-0 items-center px-4 py-2 text-lg tracking-wide', className)}>{children}</span>;
}
