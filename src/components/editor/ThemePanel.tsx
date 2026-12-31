'use client';

import { useTranslations } from 'next-intl';
import type { Theme } from '@/lib/page/schema';
import { gradientCss, readableOn, THEME_PRESETS } from '@/lib/page/themes';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';

const COLORS = ['primaryColor', 'backgroundColor', 'textColor', 'cardColor'] as const;

export function ThemePanel() {
  const t = useTranslations('editor');
  const theme = useEditor((state) => state.draft.theme);
  const setTheme = useEditor((state) => state.setTheme);

  function setColor(name: (typeof COLORS)[number], value: string) {
    // A gradient covers the background color, so choosing a color removes it
    setTheme({ ...theme, [name]: value, ...(name === 'backgroundColor' && { backgroundGradient: undefined }) });
  }

  return (
    <>
      <section>
        <h2 className="wide mb-3 text-lg font-bold">{t('presets')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {THEME_PRESETS.map((preset) => (
            <PresetButton key={preset.name} {...preset} isSelected={isSameTheme(preset.theme, theme)} onSelect={() => setTheme(preset.theme)} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="wide mb-3 text-lg font-bold">{t('customColors')}</h2>
        <div className="divide-y divide-line rounded-xl border border-line bg-surface">
          {COLORS.map((name) => (
            <label key={name} className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4">
              <span className="font-semibold">{t(name)}</span>
              <span className="flex items-center gap-3 text-muted uppercase tabular-nums">
                {theme[name]}
                <input type="color" value={theme[name]} onChange={(event) => setColor(name, event.target.value)} className="h-9 w-14 cursor-pointer rounded border border-field-line bg-surface p-0.5" />
              </span>
            </label>
          ))}
        </div>
      </section>
    </>
  );
}

function isSameTheme(a: Theme, b: Theme) {
  return COLORS.every((name) => a[name] === b[name]) && a.backgroundGradient?.to === b.backgroundGradient?.to;
}

type PresetButtonProps = { name: string; theme: Theme; isSelected: boolean; onSelect: () => void };

function PresetButton({ name, theme, isSelected, onSelect }: PresetButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className={cn('overflow-hidden rounded-xl border-2 bg-surface text-left', isSelected ? 'border-enamel' : 'border-line hover:border-field-line')}
    >
      <span
        aria-hidden
        className="flex h-24 flex-col items-center justify-center gap-1.5 px-4"
        style={{ backgroundColor: theme.backgroundColor, backgroundImage: theme.backgroundGradient && gradientCss(theme.backgroundGradient) }}
      >
        <span className="mb-1 size-6 rounded-full" style={{ background: theme.primaryColor }} />
        {[0, 1].map((row) => (
          <span key={row} className="flex h-3.5 w-full items-center rounded px-1.5" style={{ background: theme.cardColor }}>
            <span className="h-1 w-1/2 rounded-full" style={{ background: readableOn(theme.cardColor, theme.textColor) }} />
          </span>
        ))}
      </span>
      <span className="block px-3 py-2 text-sm font-semibold">{name}</span>
    </button>
  );
}
