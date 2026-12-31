import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { env } from '@/lib/env';
import './globals.css';

const archivo = Archivo({ variable: '--font-archivo', subsets: ['latin', 'latin-ext', 'vietnamese'], axes: ['wdth'] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  const title = t('metaTitle');
  const description = t('metaDescription');
  return { metadataBase: new URL(env.siteUrl), title, description, openGraph: { title, description, type: 'website' } };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eaeff5' },
    { media: '(prefers-color-scheme: dark)', color: '#101a2c' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()}>
      <body className={`${archivo.variable} font-sans antialiased`}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
