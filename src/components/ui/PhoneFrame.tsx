import type { ReactNode } from 'react';

export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="h-full max-h-[780px] w-full max-w-[390px] overflow-hidden rounded-[2.75rem] border-[10px] border-[#14213a] bg-[#14213a]">
      <div className="h-full overflow-y-auto rounded-[2.1rem]">{children}</div>
    </div>
  );
}
