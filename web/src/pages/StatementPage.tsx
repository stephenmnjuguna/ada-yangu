import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { formatKes, formatTimestamp } from '../lib/format';
import type { Statement } from '../types';

export function StatementPage() {
  const { token } = useParams<'token'>();

  // TODO(statement): fetch the parent statement and store it here:
  //   const statement = await apiGet<Statement>(`/api/statements/${token}`);
  //   setStatement(statement);
  // The token should be an opaque, server-signed, expiring link token —
  // never a raw student ID. No statement endpoint exists yet, so no fetch
  // is made and this page renders its empty state.
  const [statement] = useState<Statement | null>(null);

  return (
    <section aria-labelledby="statement-heading">
      <h1 id="statement-heading" className="text-xl font-bold text-stone-950">
        Payment history
      </h1>
      <p className="mt-1 text-sm text-stone-800">
        Small contributions you have made towards school fees, and what is
        still remaining for the term.
      </p>

      {statement === null ? (
        <p className="mt-6 border border-stone-300 bg-white px-4 py-6 text-base text-stone-800">
          {token === undefined
            ? 'This link is incomplete. Please open the full link from the school.'
            : 'Your payment history is not loaded yet. Please check the link from the school or ask the school office for help.'}
        </p>
      ) : (
        <>
          <div className="mt-6">
            <BalanceDisplay
              obligationMinor={statement.obligationMinor}
              paidMinor={statement.confirmedMinor}
              balanceMinor={statement.balanceMinor}
            />
          </div>
          <p className="mt-3 text-base text-stone-800">
            <span className="font-semibold text-stone-900">Awaiting school review:</span>{' '}
            {formatKes(statement.pendingMinor)}
          </p>

          <h2 className="mt-6 text-lg font-bold text-stone-950">Deposits</h2>
          {statement.deposits.length === 0 ? (
            <p className="mt-3 border border-stone-300 bg-white px-4 py-4 text-base text-stone-800">
              No deposits yet. When a payment comes through the school Paybill,
              it will appear here.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {statement.deposits.map((deposit) => (
                <li
                  key={deposit.externalRef}
                  className="border border-stone-300 bg-white px-4 py-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-lg font-bold text-stone-950">
                      {formatKes(deposit.amountMinor)}
                    </p>
                    <p className="text-sm font-semibold text-stone-900">
                      {deposit.status === 'CONFIRMED'
                        ? 'Paid and confirmed by school'
                        : 'Awaiting school review'}
                    </p>
                  </div>
                  <dl className="mt-2 space-y-1 text-sm text-stone-800">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">M-Pesa reference</dt>
                      <dd>{deposit.externalRef}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold text-stone-900">Date</dt>
                      <dd>
                        <time dateTime={deposit.receivedAt}>
                          {formatTimestamp(deposit.receivedAt)}
                        </time>
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
