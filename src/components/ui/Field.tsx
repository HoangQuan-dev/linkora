import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type FieldProps = { label: string; hint?: string; error?: string | null };
type ControlProps = { id: string; className: string; 'aria-describedby'?: string; 'aria-invalid'?: true };

function Field({ label, hint, error, children }: FieldProps & { children: (props: ControlProps) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {children({
        id,
        className: cn('w-full rounded-lg border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted', error ? 'border-bad' : 'border-field-line'),
        'aria-describedby': note ? `${id}-note` : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {note && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cn('mt-1.5 text-sm', error ? 'text-bad' : 'text-muted')}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, className, ...props }: FieldProps & ComponentProps<'input'>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <input {...props} {...control} className={cn(control.className, className)} />}
    </Field>
  );
}

export function TextArea({ label, hint, error, ...props }: FieldProps & ComponentProps<'textarea'>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <textarea rows={4} {...props} {...control} />}
    </Field>
  );
}

export function SelectField({ label, hint, error, ...props }: FieldProps & ComponentProps<'select'>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <select {...props} {...control} />}
    </Field>
  );
}
