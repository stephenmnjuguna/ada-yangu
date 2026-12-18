import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiGet, ApiError } from '../api/client';
import { formatKes, formatTimestamp } from '../lib/format';
import type { StatementResponse, StatementEntry } from '../types';

const ENTRY_LABEL: Record<StatementEntry['entryType'], string> = {
  DEPOSIT: 'Payment',
  REVERSAL: 'Correction',
  ADJUSTMENT: 'Adjustment',
  CARRY_FORWARD: 'Carried forward',
};

export function StatementPage() {
  const { token } = useParams<'token'>();
  const [statement, setStatement] = useState<StatementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    if (!token) {
      setLoading(false);
      setError('This link is incomplete. Please open the full link from the school.');
      return () => { cancelled = true; };
    }

    setLoading(true);
    setError(null);
    setNotFound(false);

    void apiGet<StatementResponse>(`/api/statements/${encodeURIComponent(token)}`)
      .then((response) => {
        if (!cancelled) setStatement(response);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load your statement. Please try again.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [token, retryCount]);

  if (loading) {
    return (
      <section aria-labelledby="statement-heading">
        <h1 id="statement-heading" className="text-xl font-bold text-stone-950">
          Payment history
        </h1>
        <p className="mt-4 text-base text-stone-800" role="status">
          Loading your statement…
        </p>
      </section>
    );
  }

  if (notFound) {
    return (
      <section aria-labelledby="statement-heading">
        <h1 id="statement-heading" className="text-xl font-bold text-stone-950">
          Payment history
        </h1>
        <div
          role="alert"
          className="mt-6 border border-red-300 bg-red-50 px-4 py-4 text-base text-red-950"
        >
          <p>This link is invalid or has expired.</p>
          <p className="mt-2 text-sm">Contact the school bursar for a new link.</p>
        </div>
      </section>
    );
  }

  if (error !== null || statement === null) {
    return (
      <section aria-labelledby="statement-heading">
        <h1 id="statement-heading" className="text-xl font-bold text-stone-950">
          Payment history
        </h1>
        <div
          role="alert"
          className="mt-6 border border-red-300 bg-red-50 px-4 py-4 text-base text-red-950"
        >
          <p>{error ?? 'Unable to load your statement.'}</p>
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

  const obligation = BigInt(statement.obligationMinor);
  const paid = BigInt(statement.paidMinor);
  const balance = BigInt(statement.balanceMinor);
  const isCredit = balance < 0n;

  return (
    <section aria-labelledby="statement-heading">
      <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
        {statement.school.name}
      </p>
      <h1 id="statement-heading" className="mt-1 text-xl font-bold text-stone-950">
        Payment history
      </h1>
      <p className="mt-1 text-sm text-stone-800">
        {statement.student.name} · Admission {statement.student.admissionNo}
      </p>

      <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="border border-stone-300 bg-white px-4 py-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">
            Owed
          </dt>
          <dd className="mt-1 text-2xl font-bold text-stone-950">
            {formatKes(obligation.toString())}
          </dd>
        </div>
        <div className="border border-stone-300 bg-white px-4 py-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">
            Paid
          </dt>
          <dd className="mt-1 text-2xl font-bold text-emerald-800">
            {formatKes(paid.toString())}
          </dd>
        </div>
        <div className="border border-stone-300 bg-white px-4 py-4">
          <dt className="text-xs font-semibold uppercase tracking-wide text-stone-600">
            {isCredit ? 'Credit' : 'Balance'}
          </dt>
          <dd className="mt-1 text-2xl font-bold text-stone-950">
            {formatKes((isCredit ? -balance : balance).toString())}
          </dd>
        </div>
      </dl>

      <h2 className="mt-8 text-lg font-bold text-stone-950">Payments</h2>

      {statement.entries.length === 0 ? (
        <p className="mt-3 border border-stone-300 bg-white px-4 py-4 text-base text-stone-800">
          No payments recorded yet. When a payment comes through the school
          Paybill and is confirmed, it will appear here.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {statement.entries.map((entry) => (
            <li
              key={entry.entryId}
              className="border border-stone-300 bg-white px-4 py-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-base font-semibold text-stone-950">
                  {ENTRY_LABEL[entry.entryType]}
                </p>
                <p
                  className={`text-lg font-bold ${
                    entry.amountMinor < 0 ? 'text-stone-700' : 'text-emerald-800'
                  }`}
                >
                  {formatKes(entry.amountMinor)}
                </p>
              </div>
              <dl className="mt-2 space-y-1 text-sm text-stone-800">
                {entry.externalRef !== null && (
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-semibold text-stone-900">M-Pesa reference</dt>
                    <dd className="font-mono">{entry.externalRef}</dd>
                  </div>
                )}
                <div className="flex flex-wrap gap-x-2">
                  <dt className="font-semibold text-stone-900">Date</dt>
                  <dd>
                    <time dateTime={entry.receivedAt}>
                      {formatTimestamp(entry.receivedAt)}
                    </time>
                  </dd>
                </div>
              </dl>
              {entry.notes !== null && (
                <p className="mt-2 text-xs text-stone-600">{entry.notes}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs text-stone-600">
        This statement shows confirmed payments only. Payments still awaiting
        school review are not shown. Generated on{' '}
        {formatTimestamp(statement.generatedAt)}.
      </p>
    </section>
  );
}