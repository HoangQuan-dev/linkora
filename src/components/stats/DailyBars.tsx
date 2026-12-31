import { useFormatter } from 'next-intl';

type DailyBarsProps = { label: string; days: { date: string; value: number }[] };

export function DailyBars({ label, days }: DailyBarsProps) {
  const format = useFormatter();
  const max = Math.max(...days.map((day) => day.value), 1);
  const dateText = (date: string) => format.dateTime(new Date(`${date}T00:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <figure aria-hidden>
      <figcaption className="mb-2 flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted tabular-nums">{format.number(max)}</span>
      </figcaption>
      <div className="flex h-28 items-end gap-0.5 border-t border-b border-t-line border-b-field-line">
        {days.map(({ date, value }) => (
          <div key={date} className="group relative flex h-full flex-1 items-end justify-center hover:bg-ground">
            <div className="w-full max-w-6 rounded-t bg-enamel" style={{ height: `${(value / max) * 100}%` }} />
            <span className="pointer-events-none absolute bottom-full z-10 hidden rounded bg-ink px-2 py-1 text-xs whitespace-nowrap text-surface group-hover:block">
              {dateText(date)}: {format.number(value)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>{dateText(days[0].date)}</span>
        <span>{dateText(days[days.length - 1].date)}</span>
      </div>
    </figure>
  );
}
