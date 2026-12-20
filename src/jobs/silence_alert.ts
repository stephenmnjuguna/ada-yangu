import { pool } from '../db/pool';
import { computeRetention } from '../retention/compute';
import { enqueueSms } from '../notify/outbox';
import { smsSilenceNudge } from '../notify/templates';

const NUDGE_COOLDOWN_DAYS = 7;
const NUDGE_COOLDOWN_MS = NUDGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export interface SilenceAlertResult {
  scanned: number;
  enqueued: number;
  skippedNoPhone: number;
  skippedCooldown: number;
}

export async function runSilenceAlerts(
  schoolId: number | string,
  nowMs: number = Date.now()
): Promise<SilenceAlertResult> {
  const retention = await computeRetention(schoolId, nowMs);
  const silent = retention.items.filter((i) => i.status === 'SILENT');

  const school = await pool.query(
    'SELECT name FROM schools WHERE school_id = $1',
    [schoolId]
  );
  const schoolName = school.rows[0]?.name ?? 'School';

  let enqueued = 0;
  let skippedNoPhone = 0;
  let skippedCooldown = 0;

  for (const item of silent) {
    // Find the most-recent payer phone for this student from prior payments
    const phoneRow = await pool.query(
      `SELECT ip.payer_phone
       FROM payment_allocations pa
       JOIN incoming_payments ip ON ip.payment_id = pa.payment_id
       WHERE pa.student_id = $1 AND ip.payer_phone IS NOT NULL
       ORDER BY ip.received_at DESC
       LIMIT 1`,
      [item.studentId]
    );
    if (phoneRow.rows.length === 0) {
      skippedNoPhone++;
      continue;
    }
    const phone = phoneRow.rows[0].payer_phone as string;

    // Cooldown — don't send another nudge if one went out recently
    const cooldownRow = await pool.query(
      `SELECT outbox_id FROM sms_outbox
       WHERE phone = $1
         AND template_name = 'silence_nudge'
         AND created_at > $2
       LIMIT 1`,
      [phone, new Date(Date.now() - NUDGE_COOLDOWN_MS)]
    );
    if (cooldownRow.rows.length > 0) {
      skippedCooldown++;
      continue;
    }

    const body = smsSilenceNudge({
      schoolName,
      studentName: item.studentName,
      amountMinor: 0,
      balanceMinor: Number(item.balanceMinor),
    });

    await enqueueSms({
      phone,
      body,
      templateName: 'silence_nudge',
      context: {
        studentId: item.studentId,
        schoolId: String(schoolId),
      },
    });
    enqueued++;
  }

  return {
    scanned: silent.length,
    enqueued,
    skippedNoPhone,
    skippedCooldown,
  };
}