'use client';

import { ImagePlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FileButton } from '@/components/ui/FileButton';
import { Notice } from '@/components/ui/Notice';
import { ImageError, uploadImage } from '@/lib/images';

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

  return (
    <div className="space-y-2">
      <FileButton icon={ImagePlus} label={busy ? t('uploading') : label} accept="image/*" multiple={max > 1} busy={busy} onFiles={upload} />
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
