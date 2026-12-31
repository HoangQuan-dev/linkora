'use client';

import { useState } from 'react';

type AvatarProps = { url: string; name: string; background: string; color: string };

export function Avatar({ url, name, background, color }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (url && url !== failedUrl) {
    return (
      // Owners paste addresses from any site, so next/image cannot optimize them
      // eslint-disable-next-line @next/next/no-img-element
      <img
        // An image can fail before React attaches onError
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0) setFailedUrl(url);
        }}
        src={url}
        alt=""
        width={104}
        height={104}
        className="size-26 rounded-full object-cover"
        onError={() => setFailedUrl(url)}
      />
    );
  }
  return (
    <div aria-hidden className="flex size-26 items-center justify-center rounded-full text-4xl font-bold" style={{ background, color }}>
      {[...name.trim()][0]?.toUpperCase()}
    </div>
  );
}
