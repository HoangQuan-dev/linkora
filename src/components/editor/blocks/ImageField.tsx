'use client';

import { ImagePlus, LoaderCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ImageError, uploadImage } from '@/lib/images';
import { cn } from '@/lib/utils';

type UploadButtonProps = {
  label: string;
  /** How many pictures may be chosen at once. */
  max?: number;
  onUploaded: (url: string) => void;
  onBusy?: (busy: boolean) => void;
};

export function UploadButton({ label, max = 1, onUploaded, onBusy }: UploadButtonProps) {
  const t = useTranslations('images');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function upload(files: File[]) {
    const report = (running: boolean) => {
      setBusy(running);
      onBusy?.(running);
    };
    report(true);
    const problems = files.length > max ? [t('tooMany', { max })] : [];
    for (const file of files.slice(0, max)) {
      try {
        onUploaded(await uploadImage(file));
      } catch (error) {
        problems.push(t(error instanceof ImageError ? error.reason : 'upload', { name: file.name }));
      }
    }
    setErrors(problems);
    report(false);
  }

  const Icon = busy ? LoaderCircle : ImagePlus;
  return (
    <div className="space-y-2">
      <label className={buttonClass('secondary', cn('has-focus-visible:outline-3 has-focus-visible:outline-link', busy ? 'opacity-60' : 'cursor-pointer'))}>
        <Icon className={cn('size-5', busy && 'animate-spin')} aria-hidden />
        {busy ? t('uploading') : label}
        <input
          type="file"
          accept="image/*"
          multiple={max > 1}
          disabled={busy}
          className="sr-only"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            if (files.length) void upload(files);
          }}
        />
      </label>
      {errors.map((error) => (
        <Notice key={error} tone="bad">
          {error}
        </Notice>
      ))}
    </div>
  );
}

type ImageFieldProps = { label: string; url: string; onChange: (url: string) => void; onBusy?: (busy: boolean) => void };

export function ImageField({ label, url, onChange, onBusy }: ImageFieldProps) {
  const t = useTranslations('images');
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 font-semibold">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- pictures can come from any address */}
        {url && <img src={url} alt="" className="size-20 rounded-lg border border-line object-cover" />}
        <UploadButton label={t(url ? 'replace' : 'choose')} onUploaded={onChange} onBusy={onBusy} />
        {url && (
          <Button variant="quiet" onClick={() => onChange('')}>
            {t('remove')}
          </Button>
        )}
      </div>
    </div>
  );
}
