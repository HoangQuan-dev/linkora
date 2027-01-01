import type { Theme } from './schema';

const DIRECTIONS = {
  'to-r': 'to right',
  'to-br': 'to bottom right',
  'to-b': 'to bottom',
  'to-bl': 'to bottom left',
  'to-l': 'to left',
  'to-tl': 'to top left',
  'to-t': 'to top',
  'to-tr': 'to top right',
} as const;

export const GRADIENT_DIRECTIONS = Object.keys(DIRECTIONS) as (keyof typeof DIRECTIONS)[];

export function gradientCss({ from, to, direction }: NonNullable<Theme['backgroundGradient']>): string {
  return `linear-gradient(${DIRECTIONS[direction]}, ${from}, ${to})`;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** The preferred color if it reads well (WCAG AA) on the background, otherwise black or white. */
export function readableOn(background: string, preferred: string): string {
  if (contrast(background, preferred) >= 4.5) return preferred;
  return contrast(background, '#000000') >= contrast(background, '#ffffff') ? '#000000' : '#ffffff';
}

function preset(name: string, [primaryColor, backgroundColor, textColor, cardColor]: string[], gradientTo?: string) {
  const theme: Theme = {
    primaryColor,
    backgroundColor,
    textColor,
    cardColor,
    ...(gradientTo && { backgroundGradient: { from: backgroundColor, to: gradientTo, direction: 'to-br' as const } }),
  };
  return { name, theme };
}

export const THEME_PRESETS = [
  preset('Ocean', ['#0ea5e9', '#f0f9ff', '#0f172a', '#ffffff'], '#e0f2fe'),
  preset('Sunset', ['#f59e0b', '#fef3c7', '#0f172a', '#ffffff'], '#fed7aa'),
  preset('Forest', ['#10b981', '#ecfdf5', '#0f172a', '#ffffff'], '#d1fae5'),
  preset('Dark Mode', ['#8b5cf6', '#0f0f23', '#f8fafc', '#1e1e2e'], '#1a1a2e'),
  preset('Minimal', ['#6b7280', '#ffffff', '#111827', '#f9fafb']),
  preset('Neon', ['#00ff88', '#0a0a0a', '#ffffff', '#1a1a1a'], '#1a1a1a'),
  preset('Aurora', ['#ff6b9d', '#667eea', '#ffffff', '#ffffff'], '#764ba2'),
  preset('Midnight', ['#6366f1', '#0f172a', '#f8fafc', '#1e293b'], '#1e293b'),
];
