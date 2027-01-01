'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ComponentProps } from 'react';
import { IconButton } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';

export function PasswordField(props: ComponentProps<typeof TextField>) {
  const t = useTranslations('auth');
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <TextField required minLength={6} {...props} type={visible ? 'text' : 'password'} className="pr-12" />
      <IconButton label={t(visible ? 'hidePassword' : 'showPassword')} onClick={() => setVisible(!visible)} className="absolute top-7.5 right-0.5">
        <Icon className="size-5" aria-hidden />
      </IconButton>
    </div>
  );
}
