import { createBrowserSupabase } from '@/lib/supabase/browser';

const MAX_SIDE = 1600;

export class ImageError extends Error {
  constructor(readonly reason: 'unreadable' | 'upload') {
    super(reason);
  }
}

/** Shrinks a picture and stores it. Redrawing also removes the place and camera details phones add. */
export async function uploadImage(file: File): Promise<string> {
  const picture = await shrink(file);
  const supabase = createBrowserSupabase();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ImageError('upload');

  const bucket = supabase.storage.from('page-images');
  const path = `${data.session.user.id}/${crypto.randomUUID()}`;
  const { error } = await bucket.upload(path, picture, { contentType: picture.type, cacheControl: '31536000' });
  if (error) throw new ImageError('upload');
  return bucket.getPublicUrl(path).data.publicUrl;
}

async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new ImageError('unreadable');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  // Safari cannot write WebP and answers with PNG instead, which is far too big for photos
  const webp = await toBlob(canvas, 'image/webp');
  const blob = webp?.type === 'image/webp' ? webp : await toJpeg(canvas);
  if (!blob) throw new ImageError('unreadable');
  return blob;
}

/** JPEG has no transparency; without a white background those parts turn black. */
function toJpeg(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (context) {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return toBlob(canvas, 'image/jpeg');
}

function toBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
}
