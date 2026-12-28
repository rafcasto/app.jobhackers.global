/** A tab's headline numbers: the value leads, its label recedes. */
export default function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="card flex divide-x divide-jh-line py-4" aria-label="Totals">
      {items.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-1 flex-col-reverse justify-end gap-1 px-4 sm:px-5">
          <dt className="text-xs text-jh-mute sm:text-sm">{label}</dt>
          <dd className="font-display text-2xl font-semibold leading-none text-jh-ink tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How much of the total one row is: ink on a mist track. The number is always written beside it. */
export function ShareBar({ part, total }: { part: number; total: number }) {
  const pct = total > 0 ? (part / total) * 100 : 0;
  return <span className="mt-2 block h-1.5 max-w-md overflow-hidden rounded-pill bg-jh-line" aria-hidden><span className="block h-full rounded-pill bg-jh-ink" style={{ width: `${part > 0 ? Math.max(pct, 1) : 0}%` }} /></span>;
}
