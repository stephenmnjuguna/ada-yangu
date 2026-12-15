import type { Classification } from '../types';

const BADGE: Record<
  Classification,
  { label: string; glyph: string; classes: string }
> = {
  GREEN: {
    label: 'Match found',
    glyph: '✓',
    classes: 'border-emerald-800 bg-emerald-100 text-emerald-950',
  },
  AMBER: {
    label: 'Check payer history',
    glyph: '▲',
    classes: 'border-amber-800 bg-amber-100 text-amber-950',
  },
  RED: {
    label: 'No match found',
    glyph: '✕',
    classes: 'border-red-800 bg-red-100 text-red-950',
  },
};

/**
 * Classification badge. Meaning is carried three ways at once — a distinct
 * shape, a colour, and a text label — so it never rests on colour alone
 * and stays readable in bright sunlight and for colour-blind users.
 */
export function StatusBadge({ classification }: { classification: Classification }) {
  const badge = BADGE[classification];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-sm font-semibold ${badge.classes}`}
    >
      <span aria-hidden="true" className="text-base leading-none">
        {badge.glyph}
      </span>
      {badge.label}
    </span>
  );
}
