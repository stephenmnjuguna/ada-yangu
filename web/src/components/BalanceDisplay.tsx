import { formatKes } from '../lib/format';

interface BalanceDisplayProps {
  /** Whole KES units as stored by the backend — see src/lib/format.ts. */
  obligationMinor: number | string;
  paidMinor: number | string;
  balanceMinor: number | string;
}

export function BalanceDisplay({
  obligationMinor,
  paidMinor,
  balanceMinor,
}: BalanceDisplayProps) {
  const rows: Array<{ label: string; value: string; emphasis?: boolean }> = [
    { label: 'Fees for the term', value: formatKes(obligationMinor) },
    { label: 'Paid so far', value: formatKes(paidMinor) },
    { label: 'Balance remaining', value: formatKes(balanceMinor), emphasis: true },
  ];

  return (
    <dl className="divide-y divide-stone-200 border border-stone-300 bg-white">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-baseline justify-between gap-4 px-4 py-3"
        >
          <dt className="text-sm text-stone-800">{row.label}</dt>
          <dd
            className={
              row.emphasis
                ? 'text-lg font-bold text-stone-950'
                : 'text-base font-semibold text-stone-900'
            }
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
