/**
 * Format a backend amount as Kenyan shillings, e.g. "KES 1,500".
 *
 * IMPORTANT: although the backend field is named amountMinor, the pilot
 * stores WHOLE KES units — 2000 means KES 2,000 and 150000 means
 * KES 150,000. Do not divide by 100.
 */
export function formatKes(amountMinor: number | string): string {
  const value = typeof amountMinor === 'string' ? amountMinor.trim() : amountMinor;

  if (typeof value === 'number' && !Number.isInteger(value)) {
    throw new Error(`formatKes: expected whole KES units, got ${value}`);
  }

  const bigintValue = BigInt(value);
  const negative = bigintValue < 0n;
  const digits = (negative ? -bigintValue : bigintValue).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return `${negative ? '-' : ''}KES ${grouped}`;
}

/** Format an ISO timestamp for a phone screen, e.g. "12 Jan 2026, 9:41 AM". */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
