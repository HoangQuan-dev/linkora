'use client';

import { useTranslations } from 'next-intl';
import { TextArea, TextField } from '@/components/ui/Field';
import { LIMITS, pageDraftSchema } from '@/lib/page/schema';
import { useEditor } from './EditorContext';

export function ProfilePanel() {
  const t = useTranslations('editor');
  const { title, bio, avatarUrl } = useEditor((state) => state.draft);
  const updateProfile = useEditor((state) => state.updateProfile);
  const isAvatarValid = pageDraftSchema.shape.avatarUrl.safeParse(avatarUrl).success;

  return (
    <>
      <TextField
        label={t('title')}
        value={title}
        maxLength={LIMITS.title}
        error={title.trim() ? null : t('titleRequired')}
        onChange={(event) => updateProfile({ title: event.target.value })}
      />
      <TextArea label={t('bio')} placeholder={t('bioPlaceholder')} value={bio} maxLength={LIMITS.bio} onChange={(event) => updateProfile({ bio: event.target.value })} />
      <TextField
        label={t('avatarUrl')}
        type="url"
        inputMode="url"
        value={avatarUrl}
        maxLength={LIMITS.url}
        hint={t('avatarHint')}
        error={isAvatarValid ? null : t('avatarInvalid')}
        onChange={(event) => updateProfile({ avatarUrl: event.target.value.trim() })}
      />
    </>
  );
}
