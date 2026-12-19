// SMS templates for AdaYangu.
// Hard rules:
// - Fit in 160 characters — many feature phones truncate beyond that.
// - Never expose internal terms: ledger, idempotency, append-only, allocation.
// - Never claim "school has confirmed" when it has not been reviewed yet.
// - Amounts are whole KES units (never divide by 100).

export interface SmsContext {
  schoolName: string;
  studentName?: string;
  amountMinor: number;
  balanceMinor?: number;
  mpesaRef?: string;
  statementUrl?: string;
}

function kes(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return n < 0 ? `-KES ${formatted}` : `KES ${formatted}`;
}

function fit(text: string, limit = 160): string {
  if (text.length <= limit) return text;
  return text.slice(0, limit - 1) + '…';
}

/**
 * Sent immediately after M-Pesa confirms the money hit the school Paybill.
 * Does NOT imply the payment has been credited to a learner — the bursar
 * still has to review and allocate it.
 */
export function smsPaymentReceived(ctx: SmsContext): string {
  const parts = [
    `${ctx.schoolName}: We received ${kes(ctx.amountMinor)} via M-Pesa`,
    ctx.mpesaRef ? ` (${ctx.mpesaRef})` : '',
    '. The school will review which learner account it belongs to.',
  ];
  return fit(parts.join(''));
}

/**
 * Sent after the bursar confirms the allocation — money posted to the
 * ledger for a specific learner.
 */
export function smsPaymentConfirmed(ctx: SmsContext): string {
  const parts = [
    `${ctx.schoolName}: ${kes(ctx.amountMinor)} confirmed`,
    ctx.studentName ? ` for ${ctx.studentName}` : '',
    ctx.mpesaRef ? ` (${ctx.mpesaRef})` : '',
  ];
  if (ctx.balanceMinor !== undefined) {
    parts.push(`. Balance: ${kes(ctx.balanceMinor)}`);
  }
  if (ctx.statementUrl) {
    parts.push(`. View: ${ctx.statementUrl}`);
  }
  return fit(parts.join(''));
}

/**
 * Gentle nudge when a previously-active depositor has gone quiet for
 * several school days. Tone: supportive, never shaming.
 */
export function smsSilenceNudge(ctx: SmsContext): string {
  const parts = [
    `${ctx.schoolName}: We haven't received a fee payment`,
    ctx.studentName ? ` for ${ctx.studentName}` : '',
    ' in a while.',
  ];
  if (ctx.balanceMinor !== undefined) {
    parts.push(` Current balance: ${kes(ctx.balanceMinor)}.`);
  }
  parts.push(' Even a small payment helps. Talk to the bursar if you need help.');
  return fit(parts.join(''));
}