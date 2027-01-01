import type { ReactNode } from 'react';

export function MessageScreen({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6">
      <h1 className="wide text-3xl font-bold">{title}</h1>
      <p className="text-lg text-muted">{body}</p>
      {children}
    </main>
  );
}
