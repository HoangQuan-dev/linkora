import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Notice({ tone, children }: { tone: 'good' | 'bad'; children: ReactNode }) {
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={cn('rounded-lg border px-3.5 py-2.5 text-sm', tone === 'bad' ? 'border-bad text-bad' : 'border-good text-good')}>
      {children}
    </p>
  );
}
