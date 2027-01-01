'use client';

import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { env } from '@/lib/env';
import { copyToClipboard } from '@/lib/utils';
import { useEditor } from './EditorContext';

export function QrDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const username = useEditor((state) => state.username);
  const [image, setImage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const url = `${env.siteUrl}/u/${username}`;

  useEffect(() => {
    void QRCode.toDataURL(url, { width: 1024, margin: 2 }).then(setImage);
  }, [url]);

  return (
    <Dialog title={t('qr.title')} onClose={onClose}>
      <p>{t('qr.body')}</p>
      <div className="mx-auto aspect-square w-60">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated in the browser */}
        {image && <img src={image} alt={t('qr.alt', { url })} className="rounded-lg" />}
      </div>
      <p className="text-center text-sm text-muted wrap-anywhere">{url}</p>
      <div className="flex flex-col gap-2">
        <a href={image ?? undefined} download={`linkora-${username}.png`} className={buttonClass()}>
          {t('qr.download')}
        </a>
        <Button variant="secondary" onClick={async () => setCopied(await copyToClipboard(url))}>
          {t(copied ? 'common.copied' : 'common.copy')}
        </Button>
      </div>
    </Dialog>
  );
}
