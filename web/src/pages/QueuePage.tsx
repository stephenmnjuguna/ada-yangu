import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge';
import { formatKes, formatTimestamp } from '../lib/format';
import type { QueueItem } from '../types';

export function QueuePage() {
  // TODO(queue): fetch the bursar queue and store it here:
  //   const result = await apiGet<QueueResult>(`/api/queue?schoolId=${schoolId}`);
  //   setItems(result.items);
  // No fetch is made yet — auth is not wired, so the call would only 401.
  const [items] = useState<QueueItem[]>([]);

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

      {items.length === 0 ? (
        <p className="mt-6 border border-stone-300 bg-white px-4 py-6 text-base text-stone-800">
          No pending payments
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm font-semibold text-stone-900">
            {counts.green} match found · {counts.amber} check payer history ·{' '}
            {counts.red} no match found
          </p>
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
                    <dt className="font-semibold text-stone-900">M-Pesa reference</dt>
                    <dd>{item.externalRef}</dd>
                  </div>
                  {item.accountReference !== null && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">Reference typed by parent</dt>
                      <dd>{item.accountReference}</dd>
                    </div>
                  )}
                  {item.payerPhone !== null && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">Payer phone</dt>
                      <dd>{item.payerPhone}</dd>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-semibold text-stone-900">Received</dt>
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
        </>
      )}
    </section>
  );
}
