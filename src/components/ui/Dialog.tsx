'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';

type DialogProps = {
  title: string;
  children: ReactNode;
  /** Leave out when the person has to choose one of the actions. */
  onClose?: () => void;
};

export function Dialog({ title, children, onClose }: DialogProps) {
  const t = useTranslations('common');
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.showModal();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      // Browsers close a dialog after repeated Escape presses, whatever onCancel says
      onClose={() => (onClose ? onClose() : ref.current?.showModal())}
      // Not onClick: selecting text and letting go outside the box also counts as a click
      onMouseDown={(event) => event.target === ref.current && onClose?.()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-surface text-ink"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="wide text-xl font-bold">
            {title}
          </h2>
          {onClose && (
            <IconButton label={t('close')} onClick={onClose} className="-mt-2 -mr-2">
              <X className="size-5" aria-hidden />
            </IconButton>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
