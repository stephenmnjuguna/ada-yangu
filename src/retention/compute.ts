import { pool } from '../db/pool';

export type StudentStatus =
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
  status: StudentStatus;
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

const SILENT_AFTER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// nowMs is only passed by tests that want to simulate "the future"
// without touching the append-only ledger. Production uses Date.now().
export async function computeRetention(
  schoolId: number | string,
  nowMs: number = Date.now()
): Promise<RetentionResponse> {
  const termQ = await pool.query(
    `SELECT term_id, name, end_date FROM academic_terms
     WHERE school_id = $1 AND is_active = true
     ORDER BY start_date DESC LIMIT 1`,
    [schoolId]
  );
  const term = termQ.rows[0]
    ? {
        termId: String(termQ.rows[0].term_id),
        name: termQ.rows[0].name,
        endDate: new Date(termQ.rows[0].end_date).toISOString().slice(0, 10),
        daysRemaining: Math.max(
          0,
          Math.ceil((new Date(termQ.rows[0].end_date).getTime() - nowMs) / DAY_MS)
        ),
      }
    : null;

  const q = await pool.query(
    `SELECT
       s.student_id, s.admission_no, s.name,
       COALESCE(bills.total, 0)::bigint AS obligation,
       COALESCE(adj.total, 0)::bigint AS adj,
       COALESCE(paid.total, 0)::bigint AS paid,
       COALESCE(paid.deposit_count, 0) AS deposit_count,
       paid.last_deposit_at,
       paid.first_deposit_at
     FROM students s
     LEFT JOIN (
       SELECT student_id, SUM(amount_minor) AS total
       FROM fee_bills GROUP BY student_id
     ) bills ON bills.student_id = s.student_id
     LEFT JOIN (
       SELECT fb.student_id, SUM(fa.amount_minor) AS total
       FROM fee_adjustments fa
       JOIN fee_bills fb ON fb.fee_bill_id = fa.fee_bill_id
       GROUP BY fb.student_id
     ) adj ON adj.student_id = s.student_id
     LEFT JOIN (
       SELECT student_id,
              SUM(amount_minor) AS total,
              COUNT(*) FILTER (WHERE entry_type = 'DEPOSIT') AS deposit_count,
              MAX(created_at) FILTER (WHERE entry_type = 'DEPOSIT') AS last_deposit_at,
              MIN(created_at) FILTER (WHERE entry_type = 'DEPOSIT') AS first_deposit_at
       FROM ledger_entries
       WHERE entry_type IN ('DEPOSIT', 'REVERSAL')
       GROUP BY student_id
     ) paid ON paid.student_id = s.student_id
     WHERE s.school_id = $1 AND s.is_active = true
     ORDER BY s.admission_no`,
    [schoolId]
  );

  const items: RetentionItem[] = q.rows.map((r) => {
    const obligation = BigInt(r.obligation) + BigInt(r.adj);
    const paid = BigInt(r.paid);
    const balance = obligation - paid;
    const depositCount = Number(r.deposit_count);
    const last = r.last_deposit_at ? new Date(r.last_deposit_at) : null;
    const first = r.first_deposit_at ? new Date(r.first_deposit_at) : null;
    const daysSinceLast = last
      ? Math.floor((nowMs - last.getTime()) / DAY_MS)
      : null;
    const daysSinceFirst = first
      ? Math.max(1, Math.floor((nowMs - first.getTime()) / DAY_MS))
      : null;

    let status: StudentStatus;
    let statusReason: string;

    if (obligation === 0n) {
      status = 'PAID';
      statusReason = 'No amount owed';
    } else if (balance <= 0n) {
      status = 'PAID';
      statusReason = 'Balance cleared';
    } else if (depositCount === 0) {
      status = 'NO_ACTIVITY';
      statusReason = 'No payment received yet';
    } else if (daysSinceLast !== null && daysSinceLast > SILENT_AFTER_DAYS) {
      status = 'SILENT';
      statusReason = `Last payment ${daysSinceLast} days ago`;
    } else if (
      term !== null &&
      daysSinceFirst !== null &&
      depositCount > 0 &&
      paid > 0n
    ) {
      const avgPerDay = Number(paid) / daysSinceFirst;
      const projected = avgPerDay * term.daysRemaining;
      if (BigInt(Math.floor(projected)) >= balance) {
        status = 'ON_TRACK';
        statusReason = `At current pace (~KES ${Math.round(avgPerDay)}/day) balance clears before term end`;
      } else {
        status = 'AT_RISK';
        statusReason = `At current pace (~KES ${Math.round(avgPerDay)}/day) balance will not clear by term end`;
      }
    } else {
      status = 'ON_TRACK';
      statusReason = 'Active payer';
    }

    return {
      studentId: String(r.student_id),
      admissionNo: r.admission_no,
      studentName: r.name,
      obligationMinor: obligation.toString(),
      paidMinor: paid.toString(),
      balanceMinor: balance.toString(),
      depositCount,
      lastDepositAt: last ? last.toISOString() : null,
      daysSinceLastDeposit: daysSinceLast,
      daysSinceFirstDeposit: daysSinceFirst,
      status,
      statusReason,
    };
  });

  const order: Record<StudentStatus, number> = {
    NO_ACTIVITY: 0,
    SILENT: 1,
    AT_RISK: 2,
    ON_TRACK: 3,
    PAID: 4,
  };
  items.sort((a, b) => {
    const da = order[a.status] - order[b.status];
    if (da !== 0) return da;
    return Number(BigInt(b.balanceMinor) - BigInt(a.balanceMinor));
  });

  const counts = {
    paid: items.filter((i) => i.status === 'PAID').length,
    onTrack: items.filter((i) => i.status === 'ON_TRACK').length,
    atRisk: items.filter((i) => i.status === 'AT_RISK').length,
    silent: items.filter((i) => i.status === 'SILENT').length,
    noActivity: items.filter((i) => i.status === 'NO_ACTIVITY').length,
  };

  return { items, counts, term };
}