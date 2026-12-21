import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiGet, apiPost } from '../api/client';
import { formatKes } from '../lib/format';
import type { RetentionItem, RetentionResponse } from '../types';

const STATUS_LABEL: Record<RetentionItem['status'], string> = {
  NO_ACTIVITY: 'No activity',
  SILENT: 'Silent',
  AT_RISK: 'At risk',
  ON_TRACK: 'On track',
  PAID: 'Paid',
};

const STATUS_CLASS: Record<RetentionItem['status'], string> = {
  NO_ACTIVITY: 'border-red-300 bg-red-50 text-red-900',
  SILENT: 'border-orange-300 bg-orange-50 text-orange-900',
  AT_RISK: 'border-amber-300 bg-amber-50 text-amber-900',
  ON_TRACK: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  PAID: 'border-stone-300 bg-stone-100 text-stone-700',
};

export function RetentionPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<RetentionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) { setLoading(true); return () => { cancelled = true; }; }
    if (!user?.schoolId) {
      setError('You must be logged in to view learner support.');
      setLoading(false);
      return () => { cancelled = true; };
    }
    setLoading(true);
    setError(null);
    void apiGet<RetentionResponse>(`/api/retention?schoolId=${encodeURIComponent(user.schoolId)}`)
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load learner support.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [authLoading, user?.schoolId, retryCount]);

  async function handleSendNudges() {
    setSending(true);
    setSendResult(null);
    try {
      const r = await apiPost<{
        scanned: number;
        enqueued: number;
        skippedNoPhone: number;
        skippedCooldown: number;
      }>('/api/retention/silence-alerts', {});
      setSendResult(
        `Scanned ${r.scanned} silent · ${r.enqueued} SMS queued · ${r.skippedCooldown} in cooldown · ${r.skippedNoPhone} no phone`,
      );
    } catch (e: unknown) {
      setSendResult(
        e instanceof Error ? e.message : 'Could not send nudges.',
      );
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <section aria-labelledby="retention-heading">
        <h1 id="retention-heading" className="text-xl font-bold text-stone-950">Learner support</h1>
        <p className="mt-4 text-base text-stone-800" role="status">Loading…</p>
      </section>
    );
  }

  if (error !== null || data === null) {
    return (
      <section aria-labelledby="retention-heading">
        <h1 id="retention-heading" className="text-xl font-bold text-stone-950">Learner support</h1>
        <div role="alert" className="mt-6 border border-red-300 bg-red-50 px-4 py-4 text-base text-red-950">
          <p>{error ?? 'Unable to load learner support.'}</p>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="mt-3 bg-emerald-800 px-4 py-2 text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  const { items, counts, term } = data;

  return (
    <section aria-labelledby="retention-heading">
      <h1 id="retention-heading" className="text-xl font-bold text-stone-950">Learner support</h1>
      <p className="mt-1 text-sm text-stone-800">
        Who is paying, who has gone quiet, and who may need a phone call.
        No learner is sent home for fees — this view is for support, not exclusion.
      </p>

      {term !== null && (
        <p className="mt-3 text-sm text-stone-700">
          <span className="font-semibold">{term.name}</span> · ends {term.endDate} ·{' '}
          <span className="font-semibold">{term.daysRemaining} days</span> remaining
        </p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {([
          ['paid', 'Paid'],
          ['onTrack', 'On track'],
          ['atRisk', 'At risk'],
          ['silent', 'Silent'],
          ['noActivity', 'No activity'],
        ] as const).map(([key, label]) => (
          <div key={key} className="border border-stone-300 bg-white px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">{label}</dt>
            <dd className="mt-1 text-2xl font-bold text-stone-950">{counts[key]}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSendNudges}
          disabled={sending || counts.silent === 0}
          className="bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
        >
          {sending ? 'Sending…' : 'Send reminders to silent parents'}
        </button>
        {sendResult !== null && (
          <p className="text-sm text-stone-800" role="status">
            {sendResult}
          </p>
        )}
      </div>

      <h2 className="mt-8 text-lg font-bold text-stone-950">Learners</h2>

      {items.length === 0 ? (
        <p className="mt-3 border border-stone-300 bg-white px-4 py-6 text-base text-stone-800">
          No learners in this school yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li key={item.studentId} className="border border-stone-300 bg-white px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-base font-semibold text-stone-950">{item.studentName}</p>
                  <p className="text-sm text-stone-700">
                    Admission <span className="font-mono">{item.admissionNo}</span>
                  </p>
                </div>
                <span className={`inline-block rounded border px-2 py-1 text-xs font-bold uppercase tracking-wide ${STATUS_CLASS[item.status]}`}>
                  {STATUS_LABEL[item.status]}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-stone-800 sm:grid-cols-4">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">Balance</dt>
                  <dd className="font-bold text-stone-950">{formatKes(item.balanceMinor)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">Paid</dt>
                  <dd>{formatKes(item.paidMinor)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">Payments</dt>
                  <dd>{item.depositCount}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">Last payment</dt>
                  <dd>
                    {item.daysSinceLastDeposit === null
                      ? '—'
                      : item.daysSinceLastDeposit === 0
                        ? 'Today'
                        : `${item.daysSinceLastDeposit} day${item.daysSinceLastDeposit === 1 ? '' : 's'} ago`}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-sm text-stone-700">{item.statusReason}</p>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-8 text-xs text-stone-600">
        This view supports intervention. No learner may be refused attendance
        for non-payment. Use it to decide who to call, not who to exclude.
      </p>
    </section>
  );
}