import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  primary: 'bg-enamel text-white hover:bg-enamel-deep',
  secondary: 'border border-field-line bg-surface text-ink hover:bg-ground',
  quiet: 'text-link hover:bg-ground',
  danger: 'bg-bad text-surface hover:opacity-90',
};

type ButtonProps = ComponentProps<'button'> & { variant?: keyof typeof VARIANTS };

export function buttonClass(variant: keyof typeof VARIANTS = 'primary', className?: string) {
  return cn(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    className,
  );
}

export function Button({ variant, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

/** Icon-only, so the label is required. */
export function IconButton({ label, className, ...props }: Omit<ComponentProps<'button'>, 'aria-label'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ground hover:text-ink disabled:opacity-30', className)}
      {...props}
    />
  );
}
