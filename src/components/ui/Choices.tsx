import { cn } from '@/lib/utils';

type ChoicesProps<Value> = {
  label: string;
  options: { value: Value; label: string }[];
  value: Value;
  disabled?: boolean;
  onChange: (value: Value) => void;
};

/** A row of buttons of which one is chosen. */
export function Choices<Value extends string | number | null>({ label, options, value, disabled, onChange }: ChoicesProps<Value>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 rounded-lg border px-4 font-semibold disabled:opacity-50',
            option.value === value ? 'border-enamel bg-enamel text-white' : 'border-field-line bg-surface',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
