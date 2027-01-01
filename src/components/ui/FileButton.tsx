import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonClass } from './Button';

type FileButtonProps = {
  icon: LucideIcon;
  label: string;
  accept: string;
  multiple?: boolean;
  /** Shows that a file is on its way. */
  busy: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
};

export function FileButton({ icon, label, accept, multiple, busy, disabled = busy, onFiles }: FileButtonProps) {
  const Icon = busy ? LoaderCircle : icon;
  return (
    <label className={buttonClass('secondary', cn('has-focus-visible:outline-3 has-focus-visible:outline-link', disabled ? 'opacity-60' : 'cursor-pointer'))}>
      <Icon className={cn('size-5', busy && 'animate-spin motion-reduce:animate-none')} aria-hidden />
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // The same file can be chosen again after a problem
          event.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}
