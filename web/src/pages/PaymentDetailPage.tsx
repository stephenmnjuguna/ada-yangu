import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiGet, apiPost } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { formatKes, formatTimestamp } from '../lib/format';
import type { ConfirmPaymentResult } from '../types';

type MatchingStatus = 'UNMATCHED' | 'SUGGESTED' | 'MATCHED' | 'FLAGGED';
type AllocationStatus = 'UNALLOCATED' | 'PARTIALLY_ALLOCATED' | 'FULLY_ALLOCATED';
type Classification = 'GREEN' | 'AMBER' | 'RED';

interface PaymentDetails {
  paymentId: string;
  amountMinor: number;
  externalRef: string;
  accountReference: string | null;
  payerPhone: string | null;
  receivedAt: string;
  matchingStatus: MatchingStatus;
  allocationStatus: AllocationStatus;
  providerStatus: string;
}

interface PaymentDetailResponse {
  payment: PaymentDetails;
  classification?: {
    classification: Classification;
    reason: string;
    suggestedStudentIds: string[];
  };
}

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

function newRow(studentId = ''): AllocationRow {
  const row: AllocationRow = {
    key: `allocation-${nextKey}`,
    studentId,
    amountKes: '',
  };
  nextKey += 1;
  return row;
}

export function PaymentDetailPage() {
  const { paymentId } = useParams<'paymentId'>();
  const { user, loading: authLoading } = useAuth();

  const [payment, setPayment] = useState<PaymentDetails | null>(null);
  const [classification, setClassification] =
    useState<PaymentDetailResponse['classification']>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [rows, setRows] = useState<AllocationRow[]>(() => [newRow()]);
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrors>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ConfirmPaymentResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRefs = useRef(new Map<string, HTMLInputElement>());
  const formErrorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (formError !== null) {
      formErrorRef.current?.focus();
    }
  }, [formError]);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setIsLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (user === null) {
      setPayment(null);
      setClassification(undefined);
      setLoadError('You must be logged in to view this payment.');
      setIsLoading(false);

      return () => {
        cancelled = true;
      };
    }

    if (paymentId === undefined) {
      setPayment(null);
      setClassification(undefined);
      setLoadError('Payment ID is missing.');
      setIsLoading(false);

      return () => {
        cancelled = true;
      };
    }

    setIsLoading(true);
    setLoadError(null);
    setPayment(null);
    setClassification(undefined);
    setReceipt(null);
    setRows([newRow()]);
    setRowErrors({});
    setFormError(null);

    void apiGet<PaymentDetailResponse>(
      `/api/payments/${encodeURIComponent(paymentId)}`,
    )
      .then((response) => {
        if (!cancelled) {
          setPayment(response.payment);
          setClassification(response.classification);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Unable to load payment details. Please try again.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [paymentId, user?.userId, user?.schoolId, authLoading, retryCount]);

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

  function updateRow(
    key: string,
    field: 'studentId' | 'amountKes',
    value: string,
  ) {
    setRows((current) =>
      current.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );

    setRowErrors((current) => ({
      ...current,
      [key]: {},
    }));

    setFormError(null);
  }

  function addSuggestedStudent(studentId: string) {
    const emptyRow = rows.find((row) => row.studentId.trim() === '');

    if (emptyRow !== undefined) {
      setRows((current) =>
        current.map((row) =>
          row.key === emptyRow.key ? { ...row, studentId } : row,
        ),
      );
    } else {
      setRows((current) => [...current, newRow(studentId)]);
    }

    setRowErrors((current) => ({
      ...current,
      [emptyRow?.key ?? '']: {},
    }));

    setFormError(null);
  }

  function removeRow(key: string) {
    setRows((current) => current.filter((row) => row.key !== key));

    setRowErrors((current) => {
      const { [key]: removed, ...remaining } = current;
      return remaining;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (payment === null || user === null || paymentId === undefined) {
      setFormError('Payment details or your login session are unavailable.');
      return;
    }

    if (payment.matchingStatus === 'MATCHED') {
      setFormError('This payment has already been confirmed.');
      return;
    }

    const nextErrors: Record<string, RowErrors> = {};

    rows.forEach((row) => {
      const errors: RowErrors = {};

      if (row.studentId.trim() === '') {
        errors.studentId = 'Enter the learner ID.';
      }

      const amountText = row.amountKes.trim();
      const amount = Number(amountText);

      if (
        amountText === '' ||
        !/^\d+$/.test(amountText) ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        errors.amountKes =
          'Enter an amount in whole shillings, for example 1500.';
      }

      if (errors.studentId !== undefined || errors.amountKes !== undefined) {
        nextErrors[row.key] = errors;
      }
    });

    setRowErrors(nextErrors);
    setFormError(null);

    const firstBadRow = rows.find(
      (row) => nextErrors[row.key] !== undefined,
    );

    if (firstBadRow !== undefined) {
      const errors = nextErrors[firstBadRow.key];
      const field =
        errors?.studentId !== undefined ? 'studentId' : 'amountKes';

      inputRefs.current.get(`${firstBadRow.key}-${field}`)?.focus();
      return;
    }

    const allocations = rows.map((row) => ({
      studentId: row.studentId.trim(),
      // Whole KES units — never multiply or divide.
      amountMinor: Number(row.amountKes.trim()),
    }));

    const total = allocations.reduce(
      (sum, allocation) => sum + allocation.amountMinor,
      0,
    );

    if (!Number.isSafeInteger(total)) {
      setFormError('The total allocation is too large. Check the amounts.');
      return;
    }

    if (total > payment.amountMinor) {
      setFormError(
        `These amounts add up to ${formatKes(total)}, more than the payment of ${formatKes(payment.amountMinor)}. Reduce an amount and try again.`,
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiPost<ConfirmPaymentResult>(
        `/api/payments/${encodeURIComponent(paymentId)}/confirm`,
        {
          actorId: user.userId,
          allocations,
        },
      );

      setReceipt(result);
      setFormError(null);
      setRowErrors({});
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Unable to confirm the payment. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClasses = (hasError: boolean) =>
    `w-full border bg-white px-3 py-2.5 text-base text-stone-950 ${
      hasError ? 'border-red-700' : 'border-stone-400'
    } focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:cursor-not-allowed disabled:bg-stone-100`;

  if (isLoading) {
    return (
      <section aria-labelledby="payment-heading">
        <h1 id="payment-heading" className="text-xl font-bold text-stone-950">
          Review payment
        </h1>
        <p className="mt-4 text-base text-stone-800" role="status">
          Loading…
        </p>
      </section>
    );
  }

  if (loadError !== null || payment === null) {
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

        <div
          role="alert"
          className="mt-6 border border-red-300 bg-red-50 px-4 py-4 text-base text-red-950"
        >
          <p>{loadError ?? 'Payment details could not be loaded.'}</p>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="mt-4 bg-emerald-800 px-4 py-2.5 text-base font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-900 focus:ring-offset-2"
          >
            Retry
          </button>
        </div>
      </section>
    );
  }

  const allocatedTotal =
    receipt?.allocations.reduce(
      (sum, allocation) => sum + allocation.amountMinor,
      0,
    ) ?? 0;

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

      <section aria-labelledby="payment-summary-heading" className="mt-5">
        <h2
          id="payment-summary-heading"
          className="text-lg font-bold text-stone-950"
        >
          Payment summary
        </h2>

        <dl className="mt-3 space-y-2 border border-stone-300 bg-white px-4 py-4 text-base text-stone-800">
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Amount</dt>
            <dd className="font-bold text-stone-950">
              {formatKes(payment.amountMinor)}
            </dd>
          </div>

          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">M-Pesa reference</dt>
            <dd className="font-mono">{payment.externalRef}</dd>
          </div>

          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">
              Reference typed by parent
            </dt>
            <dd>{payment.accountReference ?? 'Not provided'}</dd>
          </div>

          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Payer phone</dt>
            <dd>{payment.payerPhone ?? 'Not provided'}</dd>
          </div>

          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Received</dt>
            <dd>
              <time dateTime={payment.receivedAt}>
                {formatTimestamp(payment.receivedAt)}
              </time>
            </dd>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <dt className="font-semibold text-stone-900">Matching status</dt>
            <dd>
              <span className="inline-block border border-stone-300 bg-stone-100 px-2 py-1 text-xs font-bold text-stone-800">
                {payment.matchingStatus}
              </span>
            </dd>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <dt className="font-semibold text-stone-900">Allocation status</dt>
            <dd>
              <span className="inline-block border border-stone-300 bg-stone-100 px-2 py-1 text-xs font-bold text-stone-800">
                {payment.allocationStatus.replace(/_/g, ' ')}
              </span>
            </dd>
          </div>

          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-stone-900">Provider status</dt>
            <dd>{payment.providerStatus}</dd>
          </div>
        </dl>
      </section>

      {classification !== undefined && (
        <section
          aria-labelledby="classification-heading"
          className="mt-5 border border-stone-300 bg-white px-4 py-4"
        >
          <h2
            id="classification-heading"
            className="text-lg font-bold text-stone-950"
          >
            Payment classification
          </h2>

          <div className="mt-2">
            <StatusBadge classification={classification.classification} />
          </div>

          <p className="mt-2 text-sm text-stone-800">
            {classification.reason}
          </p>

          {classification.suggestedStudentIds.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-bold text-stone-950">
                Suggested learner IDs
              </h3>
              <p className="mt-1 text-sm text-stone-700">
                Select an ID to add it to the allocation form.
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {classification.suggestedStudentIds.map((studentId) => (
                  <button
                    key={studentId}
                    type="button"
                    onClick={() => addSuggestedStudent(studentId)}
                    disabled={
                      payment.matchingStatus === 'MATCHED' ||
                      receipt !== null ||
                      isSubmitting
                    }
                    className="border border-emerald-800 bg-white px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`Add suggested learner ${studentId}`}
                  >
                    {studentId}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {receipt !== null ? (
        <div
          role="status"
          className="mt-6 border border-emerald-800 bg-emerald-50 px-4 py-4"
        >
          <h2 className="text-lg font-bold text-emerald-950">
            Allocation confirmed
          </h2>

          <dl className="mt-3 space-y-2 text-sm text-emerald-950">
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-semibold">Payment ID</dt>
              <dd>{receipt.paymentId}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-semibold">Total allocated</dt>
              <dd className="font-bold">{formatKes(allocatedTotal)}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-semibold">Ledger entries created</dt>
              <dd>{receipt.ledgerEntries.length}</dd>
            </div>
          </dl>

          <h3 className="mt-4 text-sm font-bold text-emerald-950">
            Confirmed allocations
          </h3>

          <ul className="mt-2 space-y-2 text-sm text-emerald-950">
            {receipt.allocations.map((allocation) => (
              <li
                key={allocation.allocationId}
                className="flex flex-wrap justify-between gap-2"
              >
                <span>
                  Learner {allocation.studentId} · reference {allocation.allocationId}
                </span>
                <span className="font-bold">
                  {formatKes(allocation.amountMinor)}
                </span>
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
      ) : payment.matchingStatus === 'MATCHED' ? (
        <div
          role="status"
          className="mt-6 border border-emerald-800 bg-emerald-50 px-4 py-4 text-emerald-950"
        >
          <h2 className="text-lg font-bold">
            This payment has already been confirmed.
          </h2>
          <p className="mt-1 text-sm">
            Its learner allocation has already been recorded. No further
            confirmation is required.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6">
          <h2 className="text-lg font-bold text-stone-950">
            Link to learner(s)
          </h2>

          <p className="mt-1 text-sm text-stone-800">
            Enter each learner and the amount from this payment that belongs to
            them. Amounts are in whole shillings.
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
              const errors = rowErrors[row.key] ?? {};
              const studentErrorId = `${row.key}-student-error`;
              const amountErrorId = `${row.key}-amount-error`;

              return (
                <fieldset
                  key={row.key}
                  disabled={isSubmitting}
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
                          errors.studentId !== undefined
                            ? studentErrorId
                            : undefined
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
                          errors.amountKes !== undefined
                            ? amountErrorId
                            : undefined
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

                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      disabled={rows.length === 1 || isSubmitting}
                      aria-label={`Remove learner ${index + 1}`}
                      className="border border-stone-400 bg-white px-3 py-2 text-sm font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Remove learner
                    </button>
                  </div>
                </fieldset>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setRows((current) => [...current, newRow()])}
            disabled={isSubmitting}
            className="mt-4 border border-emerald-800 bg-white px-4 py-2.5 text-base font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Add allocation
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