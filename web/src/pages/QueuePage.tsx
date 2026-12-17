import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getQueue } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatKes, formatTimestamp } from '../lib/format';
import type { QueueItem } from '../types';

export function QueuePage() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (!user?.schoolId) {
      setItems([]);
      setError('You must be logged in to view the payment queue.');
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    setError(null);

    void getQueue(user.schoolId)
      .then((response) => {
        if (!cancelled) {
          setItems(response.items);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setItems([]);
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load payments. Please try again.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.schoolId, retryCount]);

  const counts = {
    green: items.filter((item) => item.classification === 'GREEN').length,
    amber: items.filter((item) => item.classification === 'AMBER').length,
    red: items.filter((item) => item.classification === 'RED').length,
  };

  return (
    <section aria-labelledby="queue-heading">
      <h1 id="queue-heading" className="text-xl font-bold text-stone-950">
        Payments awaiting review
      </h1>
      <p className="mt-1 text-sm text-stone-800">
        New M-Pesa payments for the school, oldest first. Open a payment to link
        it to a learner.
      </p>

      {loading ? (
        <p className="mt-6 text-base text-stone-800" role="status">
          Loading…
        </p>
      ) : error !== null ? (
        <div
          className="mt-6 border border-red-300 bg-red-50 px-4 py-6 text-base text-red-900"
          role="alert"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="mt-4 inline-block bg-emerald-800 px-4 py-2.5 text-base font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <p className="mt-4 text-sm font-semibold text-stone-900">
            {items.length} payments ·{' '}
            <span className="text-emerald-800">
              {counts.green} match found
            </span>
            {' · '}
            <span className="text-amber-700">
              {counts.amber} check payer history
            </span>
            {' · '}
            <span className="text-red-700">
              {counts.red} no match found
            </span>
          </p>

          {items.length === 0 ? (
            <p className="mt-6 border border-stone-300 bg-white px-4 py-6 text-base text-stone-800">
              No pending payments
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {items.map((item) => (
                <li
                  key={item.paymentId}
                  className="border border-stone-300 bg-white px-4 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-bold text-stone-950">
                      {formatKes(item.amountMinor)}
                    </p>
                    <StatusBadge classification={item.classification} />
                  </div>
                  <dl className="mt-2 space-y-1 text-sm text-stone-800">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">
                        M-Pesa reference
                      </dt>
                      <dd className="font-mono">{item.externalRef}</dd>
                    </div>
                    {item.accountReference !== null && (
                      <div className="flex flex-wrap gap-x-2">
                        <dt className="font-semibold text-stone-900">
                          Reference typed by parent
                        </dt>
                        <dd>{item.accountReference}</dd>
                      </div>
                    )}
                    {item.payerPhone !== null && (
                      <div className="flex flex-wrap gap-x-2">
                        <dt className="font-semibold text-stone-900">
                          Payer phone
                        </dt>
                        <dd>{item.payerPhone}</dd>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">
                        Received
                      </dt>
                      <dd>
                        <time dateTime={item.receivedAt}>
                          {formatTimestamp(item.receivedAt)}
                        </time>
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-sm text-stone-700">{item.reason}</p>
                  <p className="mt-3">
                    <Link
                      to={`/payments/${item.paymentId}`}
                      aria-label={`Review payment ${item.externalRef}, ${formatKes(item.amountMinor)}`}
                      className="inline-block bg-emerald-800 px-4 py-2.5 text-base font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
                    >
                      Review payment
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}