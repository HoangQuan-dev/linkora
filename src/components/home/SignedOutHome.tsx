'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { PageView } from '@/components/page/PageView';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import type { PageDraft } from '@/lib/page/schema';
import { THEME_PRESETS } from '@/lib/page/themes';
import { rememberWantedUsername } from '@/lib/page/wanted-username';

function useSamplePage(): PageDraft {
  const t = useTranslations('home');
  const link = (id: string, title: string, url: string, icon: string) => ({ id, type: 'link' as const, isVisible: true, content: { title, url, icon } });
  return {
    title: t('sampleTitle'),
    bio: t('sampleBio'),
    avatarUrl: '',
    theme: THEME_PRESETS[2].theme,
    blocks: [
      link('1', t('samplePhotos'), 'https://instagram.com/lanpham.photo', 'instagram'),
      link('2', t('sampleBooking'), 'https://lanpham.photo', 'camera'),
      link('3', t('sampleChat'), 'https://zalo.me', 'message-circle'),
      link('4', t('sampleCall'), 'tel:0900000000', 'phone'),
    ],
  };
}

export function SignedOutHome({ linkExpired, homePath }: { linkExpired: boolean; homePath: string }) {
  const t = useTranslations('home');
  const legal = useTranslations();
  const [authMode, setAuthMode] = useState<'signIn' | 'signUp' | null>(null);
  const [name, setName] = useState('');
  const sample = useSamplePage();

  function start(event: FormEvent) {
    event.preventDefault();
    rememberWantedUsername(name);
    setAuthMode('signUp');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-wall text-wall-ink">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <span className="wide text-xl font-extrabold">Linkora</span>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <button type="button" onClick={() => setAuthMode('signIn')} className="min-h-11 rounded-lg px-3 font-semibold underline underline-offset-4">
            {t('signIn')}
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl grow items-center gap-12 px-5 pt-6 pb-12 sm:px-8 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0">
          {linkExpired && (
            <p role="alert" className="mb-6 rounded-lg bg-white px-4 py-3">
              {t('linkExpired')}
            </p>
          )}
          <h1 className="wide max-w-[14ch] text-4xl leading-[1.12] font-extrabold sm:text-6xl">{t('title')}</h1>
          <p className="mt-5 max-w-[46ch] text-lg leading-relaxed">{t('intro')}</p>

          <form onSubmit={start} className="mt-9 max-w-xl">
            <label htmlFor="wanted-name" className="mb-2 block font-semibold">
              {t('nameLabel')}
            </label>
            <div className="plate flex items-center px-6 py-5 text-3xl sm:text-4xl">
              <span aria-hidden>/u/</span>
              <input
                id="wanted-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('namePlaceholder')}
                maxLength={30}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                className="w-full min-w-0 bg-transparent placeholder:text-white/70 focus:outline-none"
              />
            </div>
            <button type="submit" className="mt-4 min-h-12 rounded-lg bg-wall-ink px-6 text-lg font-semibold text-white">
              {t('start')}
            </button>
            <p className="mt-3">{t('trial')}</p>
          </form>
        </div>

        <div inert className="hidden h-[640px] justify-center lg:flex">
          <PhoneFrame>
            <PageView page={sample} emptyText="" />
          </PhoneFrame>
        </div>
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-6 px-5 pb-6 sm:px-8">
        {(['privacy', 'terms'] as const).map((page) => (
          <a key={page} href={`/${page}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {legal(`${page}.title`)}
          </a>
        ))}
      </footer>

      {authMode && <AuthDialog initialMode={authMode} onClose={() => setAuthMode(null)} onSignedIn={() => window.location.assign(homePath)} />}
    </div>
  );
}
