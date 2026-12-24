import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../api/client';
import { formatTimestamp } from '../lib/format';
import type { SmsOutboxRow } from '../types';

const STATUS_CLASS: Record<SmsOutboxRow['status'], string> = {
  PENDING: 'border-amber-300 bg-amber-50 text-amber-900',
  SENT: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  FAILED: 'border-red-300 bg-red-50 text-red-900',
  SKIPPED: 'border-stone-300 bg-stone-100 text-stone-700',
};

export function SmsLogPage() {
  const [rows, setRows] = useState<SmsOutboxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draining, setDraining] = useState(false);
  const [drainResult, setDrainResult] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void apiGet<{ items: SmsOutboxRow[] }>('/api/sms/outbox')
      .then((r) => { if (!cancelled) setRows(r.items); })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load SMS log.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [retryCount]);

  async function handleDrain() {
    setDraining(true);
    setDrainResult(null);
    try {
      const r = await apiPost<{ processed: number; sent: number; failed: number }>(
        '/api/sms/drain',
        {},
      );
      setDrainResult(`Sent ${r.sent} of ${r.processed} (${r.failed} failed)`);
      setRetryCount((c) => c + 1);
    } catch (e: unknown) {
      setDrainResult(e instanceof Error ? e.message : 'Failed to drain the outbox.');
    } finally {
      setDraining(false);
    }
  }

  if (loading) {
    return (
      <section aria-labelledby="sms-heading">
        <h1 id="sms-heading" className="text-xl font-bold text-stone-950">SMS log</h1>
        <p className="mt-4 text-base text-stone-800" role="status">Loading…</p>
      </section>
    );
  }

  if (error !== null) {
    return (
      <section aria-labelledby="sms-heading">
        <h1 id="sms-heading" className="text-xl font-bold text-stone-950">SMS log</h1>
        <div role="alert" className="mt-6 border border-red-300 bg-red-50 px-4 py-4 text-base text-red-950">
          <p>{error}</p>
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

  return (
    <section aria-labelledby="sms-heading">
      <h1 id="sms-heading" className="text-xl font-bold text-stone-950">SMS log</h1>
      <p className="mt-1 text-sm text-stone-800">
        Messages queued and sent to parents. In development the sender only prints
        to the server console — the queue logic is the same when a real provider
        is plugged in.
      </p>

      <div className="mt-4">
        <button
          type="button"
          onClick={handleDrain}
          disabled={draining}
          className="bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
        >
          {draining ? 'Draining…' : 'Drain pending now'}
        </button>
        {drainResult !== null && (
          <p className="mt-2 text-sm text-stone-800" role="status">{drainResult}</p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 border border-stone-300 bg-white px-4 py-6 text-base text-stone-800">
          No SMS queued yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.outboxId} className="border border-stone-300 bg-white px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm text-stone-800">{r.phone}</p>
                <span className={`inline-block rounded border px-2 py-1 text-xs font-bold uppercase tracking-wide ${STATUS_CLASS[r.status]}`}>
                  {r.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-stone-900">{r.body}</p>
              <dl className="mt-2 flex flex-wrap gap-x-4 text-xs text-stone-600">
                <div><dt className="inline font-semibold">Template: </dt><dd className="inline">{r.templateName}</dd></div>
                <div><dt className="inline font-semibold">Attempts: </dt><dd className="inline">{r.attempts}</dd></div>
                <div><dt className="inline font-semibold">Created: </dt><dd className="inline">{formatTimestamp(r.createdAt)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}