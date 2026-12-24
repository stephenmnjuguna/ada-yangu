// Shapes mirror the JSON returned by the backend routes in src/http/routes/*.
// Field names and nullability match src/review/classify.ts,
// src/ledger/balance.ts and src/ledger/confirm.ts.

export type Classification = 'GREEN' | 'AMBER' | 'RED';

export interface ClassifiedPayment {
  paymentId: string;
  amountMinor: number;
  externalRef: string;
  accountReference: string | null;
  payerPhone: string | null;
  receivedAt: string;
  classification: Classification;
  reason: string;
  suggestedStudentIds: string[];
}

/** One row of GET /api/queue — the backend item shape is ClassifiedPayment. */
export type QueueItem = ClassifiedPayment;

export interface QueueCounts {
  green: number;
  amber: number;
  red: number;
}

export interface QueueResult {
  items: QueueItem[];
  counts: QueueCounts;
}

/**
 * One incoming payment. Based on the incoming_payments columns the queue
 * and confirm code read; there is no GET /api/payments/:paymentId route yet.
 * TODO(backend): confirm this shape against a single-payment endpoint.
 */
export interface Payment {
  paymentId: string;
  amountMinor: number;
  externalRef: string;
  accountReference: string | null;
  payerPhone: string | null;
  receivedAt: string;
}

/**
 * A learner. Based on the students table columns; no student-list route
 * exists yet, so fields beyond the ID are provisional.
 * TODO(backend): confirm this shape against a students endpoint.
 */
export interface Student {
  studentId: string;
  schoolId: string;
  admissionNo: string;
  name: string;
  gradeLevelId: string | null;
  isActive: boolean;
}

/**
 * JSON shape of GET /api/students/:studentId/balance.
 * Amounts are strings because the backend serializes BigInt to string.
 * Note: despite the "Minor" suffix, values are whole KES units
 * (2000 means KES 2,000) for the pilot — see src/lib/format.ts.
 */
export interface Balance {
  studentId: string;
  obligationMinor: string;
  paidMinor: string;
  balanceMinor: string;
}

export interface ConfirmAllocation {
  studentId: string;
  amountMinor: number;
  feeBillId?: string | null;
  notes?: string;
}

/**
 * Parent statement — matches GET /api/statements/:token.
 *
 * Top-level amounts (obligationMinor, paidMinor, balanceMinor) are strings
 * because the backend serializes BigInt values as strings over JSON.
 * Per-entry amountMinor is a number in whole KES, signed — a REVERSAL
 * entry carries a negative value.
 */
export type StatementEntryType =
  | 'DEPOSIT'
  | 'REVERSAL'
  | 'ADJUSTMENT'
  | 'CARRY_FORWARD';

export interface StatementEntry {
  entryId: string;
  entryType: StatementEntryType;
  amountMinor: number;
  externalRef: string | null;
  receivedAt: string;
  notes: string | null;
}

export interface StatementResponse {
  student: {
    studentId: string;
    admissionNo: string;
    name: string;
  };
  school: {
    name: string;
  };
  obligationMinor: string;
  paidMinor: string;
  balanceMinor: string;
  entries: StatementEntry[];
  generatedAt: string;
}

export interface ConfirmPaymentResult {
  paymentId: string;
  allocations: Array<{ allocationId: string; studentId: string; amountMinor: number }>;
  ledgerEntries: Array<{ entryId: string; studentId: string; amountMinor: number }>;
}

export type UserRole = 'BURSAR' | 'SUPERVISOR' | 'ADMIN';

/**
 * Signed-in user from POST /api/auth/login and GET /api/auth/me.
 * GET /api/auth/me also returns a sessionId, which the frontend drops.
 * Kept in memory only — never in localStorage; /api/auth/me re-establishes
 * it from the HttpOnly session cookie after a reload.
 */
export interface AuthUser {
  userId: string;
  schoolId: string;
  role: UserRole;
  name: string;
}

export interface LoginResponse {
  ok: true;
  user: AuthUser;
}

export interface MeResponse {
  user: AuthUser;
}

export type RetentionStatus =
  | 'PAID'
  | 'ON_TRACK'
  | 'AT_RISK'
  | 'SILENT'
  | 'NO_ACTIVITY';

export interface RetentionItem {
  studentId: string;
  admissionNo: string;
  studentName: string;
  obligationMinor: string;
  paidMinor: string;
  balanceMinor: string;
  depositCount: number;
  lastDepositAt: string | null;
  daysSinceLastDeposit: number | null;
  daysSinceFirstDeposit: number | null;
  status: RetentionStatus;
  statusReason: string;
}

export interface RetentionResponse {
  items: RetentionItem[];
  counts: {
    paid: number;
    onTrack: number;
    atRisk: number;
    silent: number;
    noActivity: number;
  };
  term: {
    termId: string;
    name: string;
    endDate: string;
    daysRemaining: number;
  } | null;
}

export interface SmsOutboxRow {
  outboxId: string;
  phone: string;
  body: string;
  templateName: string;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  attempts: number;
  createdAt: string;
}