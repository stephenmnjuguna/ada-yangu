import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatKes, formatTimestamp } from '../lib/format';
import type { ConfirmPaymentResult, Payment } from '../types';

interface AllocationRow {
  key: string;
  studentId: string;
  /** Whole KES as typed by the bursar, e.g. "1500" means KES 1,500. */
  amountKes: string;
}

interface RowErrors {
  studentId?: string;
  amountKes?: string;
}

let nextKey = 1;
function newRow(): AllocationRow {
  const row: AllocationRow = { key: `allocation-${nextKey}`, studentId: '', amountKes: '' };
  nextKey += 1;
  return row;
}

export function PaymentDetailPage() {
  const { paymentId } = useParams<'paymentId'>();

  // TODO(payment): fetch this payment and store it here:
  //   const payment = await apiGet<Payment>(`/api/payments/${paymentId}`);
  // No single-payment route exists yet, and auth is not wired.
  const [payment] = useState<Payment | null>(null);
  const [rows, setRows] = useState<AllocationRow[]>(() => [newRow()]);
  const [rowErrors, setRowErrors] = useState<RowErrors[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  // The setter arrives with the TODO fetch below, together with setReceipt(result).
  const [receipt] = useState<ConfirmPaymentResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRefs = useRef(new Map<string, HTMLInputElement>());
  const formErrorRef = useRef<HTMLParagraphElement>(null);

  function setInputRef(field: 'studentId' | 'amountKes') {
    return (rowKey: string) => (element: HTMLInputElement | null) => {
      const mapKey = `${rowKey}-${field}`;
      if (element === null) {
        inputRefs.current.delete(mapKey);
      } else {
        inputRefs.current.set(mapKey, element);
      }
    };
  }

  function updateRow(key: string, field: 'studentId' | 'amountKes', value: string) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  function removeRow(key: string) {
    setRows((current) => current.filter((row) => row.key !== key));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: RowErrors[] = rows.map((row) => {
      const errors: RowErrors = {};
      if (row.studentId.trim() === '') {
        errors.studentId = 'Enter the learner ID.';
      }
      const amount = row.amountKes.trim();
      if (amount === '' || !/^\d+$/.test(amount) || Number(amount) <= 0) {
        errors.amountKes = 'Enter an amount in whole shillings, for example 1500.';
      }
      return errors;
    });
    setRowErrors(nextErrors);
    setFormError(null);

    const firstBadIndex = nextErrors.findIndex(
      (errors) => errors.studentId !== undefined || errors.amountKes !== undefined,
    );
    if (firstBadIndex !== -1) {
      const badRow = rows[firstBadIndex];
      if (badRow !== undefined) {
        const field =
          nextErrors[firstBadIndex]?.studentId !== undefined ? 'studentId' : 'amountKes';
        inputRefs.current.get(`${badRow.key}-${field}`)?.focus();
      }
      return;
    }

    const allocations = rows.map((row) => ({
      studentId: row.studentId.trim(),
      // Whole KES units — the backend amountMinor column holds the same
      // number the bursar typed. Do not multiply or divide.
      amountMinor: Number(row.amountKes.trim()),
    }));
    const total = allocations.reduce((sum, allocation) => sum + allocation.amountMinor, 0);
    if (payment !== null && total > payment.amountMinor) {
      setFormError(
        `These amounts add up to ${formatKes(total)}, more than the payment of ${formatKes(payment.amountMinor)}. Reduce an amount and try again.`,
      );
      formErrorRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      // TODO(confirm): POST the allocations and show the returned receipt:
      //   const result = await apiPost<ConfirmPaymentResult>(
      //     `/api/payments/${paymentId}/confirm`,
      //     { actorId, allocations },
      //   );
      //   setReceipt(result);
      // Auth is not wired yet, so no fetch is made here.
      void allocations;
      setFormError('Confirming payments is not available yet. Please ask the school office for help.');
      formErrorRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClasses = (hasError: boolean) =>
    `w-full border bg-white px-3 py-2.5 text-base text-stone-950 ${
      hasError ? 'border-red-700' : 'border-stone-400'
    } focus:outline-none focus:ring-2 focus:ring-emerald-700`;

  return (
    <section aria-labelledby="payment-heading">
      <p className="text-sm">
        <Link
          to="/queue"
          className="font-semibold text-emerald-900 underline focus:outline-none focus:ring-2 focus:ring-emerald-700"
        >
          Back to payments awaiting review
        </Link>
      </p>
      <h1 id="payment-heading" className="mt-3 text-xl font-bold text-stone-950">
        Review payment
      </h1>

      {payment === null ? (
        <p className="mt-4 border border-stone-300 bg-white px-4 py-3 text-base text-stone-800">
          Payment details are not loaded yet.
          {paymentId !== undefined && (
            <>
              {' '}
              Payment ID <span className="font-semibold text-stone-950">{paymentId}</span> will
              appear here once loading is wired up.
            </>
          )}
        </p>
      ) : (
        <dl className="mt-4 space-y-1 border border-stone-300 bg-white px-4 py-3 text-base text-stone-800">
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Amount</dt>
            <dd className="font-bold text-stone-950">{formatKes(payment.amountMinor)}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">M-Pesa reference</dt>
            <dd>{payment.externalRef}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Reference typed by parent</dt>
            <dd>{payment.accountReference ?? 'Not provided'}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Payer phone</dt>
            <dd>{payment.payerPhone ?? 'Not provided'}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Received</dt>
            <dd>
              <time dateTime={payment.receivedAt}>{formatTimestamp(payment.receivedAt)}</time>
            </dd>
          </div>
        </dl>
      )}

      {receipt !== null ? (
        <div
          role="status"
          className="mt-6 border border-emerald-800 bg-emerald-50 px-4 py-4"
        >
          <h2 className="text-lg font-bold text-emerald-950">Payment confirmed</h2>
          <p className="mt-1 text-sm text-emerald-950">
            Receipt for payment {receipt.paymentId}. Saved against each learner below.
          </p>
          <ul className="mt-3 space-y-2 text-base text-emerald-950">
            {receipt.allocations.map((allocation) => (
              <li key={allocation.allocationId} className="flex flex-wrap justify-between gap-2">
                <span>
                  Learner {allocation.studentId} · reference {allocation.allocationId}
                </span>
                <span className="font-bold">{formatKes(allocation.amountMinor)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            <Link
              to="/queue"
              className="font-semibold text-emerald-900 underline focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              Back to payments awaiting review
            </Link>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6">
          <h2 className="text-lg font-bold text-stone-950">Link to learner(s)</h2>
          <p className="mt-1 text-sm text-stone-800">
            Enter each learner and the amount from this payment that belongs to them. Amounts are
            in whole shillings.
          </p>

          {formError !== null && (
            <p
              ref={formErrorRef}
              tabIndex={-1}
              role="alert"
              className="mt-4 border border-red-800 bg-red-50 px-3 py-2 text-sm font-semibold text-red-950 focus:outline-none focus:ring-2 focus:ring-red-700"
            >
              {formError}
            </p>
          )}

          <div className="mt-4 space-y-4">
            {rows.map((row, index) => {
              const errors = rowErrors[index] ?? {};
              const studentErrorId = `${row.key}-student-error`;
              const amountErrorId = `${row.key}-amount-error`;
              return (
                <fieldset
                  key={row.key}
                  className="border border-stone-300 bg-white px-4 py-3"
                >
                  <legend className="px-1 text-sm font-bold text-stone-950">
                    Learner {index + 1}
                  </legend>
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor={`${row.key}-student`}
                        className="block text-sm font-semibold text-stone-900"
                      >
                        Learner ID
                      </label>
                      <input
                        ref={setInputRef('studentId')(row.key)}
                        id={`${row.key}-student`}
                        name={`${row.key}-student`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.studentId}
                        onChange={(event) =>
                          updateRow(row.key, 'studentId', event.target.value)
                        }
                        aria-invalid={errors.studentId !== undefined}
                        aria-describedby={
                          errors.studentId !== undefined ? studentErrorId : undefined
                        }
                        className={`${inputClasses(errors.studentId !== undefined)} mt-1`}
                      />
                      {errors.studentId !== undefined && (
                        <p
                          id={studentErrorId}
                          className="mt-1 text-sm font-semibold text-red-800"
                        >
                          {errors.studentId}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor={`${row.key}-amount`}
                        className="block text-sm font-semibold text-stone-900"
                      >
                        Amount (KES)
                      </label>
                      <input
                        ref={setInputRef('amountKes')(row.key)}
                        id={`${row.key}-amount`}
                        name={`${row.key}-amount`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.amountKes}
                        onChange={(event) =>
                          updateRow(row.key, 'amountKes', event.target.value)
                        }
                        aria-invalid={errors.amountKes !== undefined}
                        aria-describedby={
                          errors.amountKes !== undefined ? amountErrorId : undefined
                        }
                        className={`${inputClasses(errors.amountKes !== undefined)} mt-1`}
                      />
                      {errors.amountKes !== undefined && (
                        <p
                          id={amountErrorId}
                          className="mt-1 text-sm font-semibold text-red-800"
                        >
                          {errors.amountKes}
                        </p>
                      )}
                    </div>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        aria-label={`Remove learner ${index + 1}`}
                        className="border border-stone-400 bg-white px-3 py-2 text-sm font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      >
                        Remove learner
                      </button>
                    )}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setRows((current) => [...current, newRow()])}
            className="mt-4 border border-emerald-800 bg-white px-4 py-2.5 text-base font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
          >
            Add another learner
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-4 w-full bg-emerald-800 px-4 py-3 text-base font-bold text-white disabled:cursor-not-allowed disabled:bg-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
          >
            {isSubmitting ? 'Confirming…' : 'Confirm payment'}
          </button>
        </form>
      )}
    </section>
  );
}
