import { Router } from 'express';
import { confirmPayment } from '../../ledger/confirm';
import { requireAuth } from '../../auth/middleware';
import { pool } from '../../db/pool';
import { classifyPayment } from '../../review/classify';
import { computeStudentBalance } from '../../ledger/balance';
import { enqueueSms } from '../../notify/outbox';
import { smsPaymentConfirmed } from '../../notify/templates';

export const paymentsRouter = Router();

paymentsRouter.post('/:paymentId/confirm', requireAuth, async (req, res, next) => {
  try {
    const b = req.body ?? {};
    if (!Array.isArray(b.allocations) || b.allocations.length === 0) {
      res.status(400).json({ error: 'allocations array is required' });
      return;
    }
    if (b.actorId === undefined) {
      res.status(400).json({ error: 'actorId is required' });
      return;
    }

    const p = await pool.query(
      'SELECT school_id, external_ref, payer_phone FROM incoming_payments WHERE payment_id = $1',
      [req.params.paymentId]
    );
    if (p.rows.length === 0) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    if (String(p.rows[0].school_id) !== String(req.user!.schoolId)) {
      res.status(403).json({ error: 'Forbidden: wrong school' });
      return;
    }

    const result = await confirmPayment({
      paymentId: req.params.paymentId,
      actorId: b.actorId,
      allocations: b.allocations,
    });

    // SMS after the ledger commit — best-effort, never fail the confirm.
    // For each allocation, send one "confirmed" SMS to the payer.
    try {
      const paymentPayerPhone = p.rows[0].payer_phone as string | null;
      const paymentExternalRef = String(p.rows[0].external_ref);
      if (paymentPayerPhone) {
        const school = await pool.query(
          'SELECT name FROM schools WHERE school_id = $1',
          [req.user!.schoolId]
        );
        const schoolName = school.rows[0]?.name ?? 'School';

        const studentIds = result.allocations.map((a) => a.studentId);
        const sr = await pool.query(
          'SELECT student_id, name FROM students WHERE student_id = ANY($1::bigint[])',
          [studentIds]
        );
        const nameById = new Map<string, string>();
        for (const row of sr.rows) {
          nameById.set(String(row.student_id), row.name);
        }

        for (const alloc of result.allocations) {
          const studentName = nameById.get(alloc.studentId) ?? '';
          const bal = await computeStudentBalance(alloc.studentId);
          const body = smsPaymentConfirmed({
            schoolName,
            studentName,
            amountMinor: alloc.amountMinor,
            balanceMinor: Number(bal.balanceMinor),
            mpesaRef: paymentExternalRef,
          });
          await enqueueSms({
            phone: paymentPayerPhone,
            body,
            templateName: 'payment_confirmed',
            context: { paymentId: req.params.paymentId, studentId: alloc.studentId },
          });
        }
      }
    } catch {
      // SMS is a side effect — never let it fail a confirmed payment.
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

paymentsRouter.get('/:paymentId', requireAuth, async (req, res, next) => {
  try {
    const p = await pool.query(
      `SELECT payment_id, school_id, external_ref, amount_minor,
              payer_phone, account_reference, received_at,
              matching_status, allocation_status, provider_status
       FROM incoming_payments WHERE payment_id = $1`,
      [req.params.paymentId]
    );
    if (p.rows.length === 0) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    if (String(p.rows[0].school_id) !== String(req.user!.schoolId)) {
      res.status(403).json({ error: 'Forbidden: wrong school' });
      return;
    }

    const row = p.rows[0];
    const payment = {
      paymentId: String(row.payment_id),
      amountMinor: Number(row.amount_minor),
      externalRef: row.external_ref,
      accountReference: row.account_reference,
      payerPhone: row.payer_phone,
      receivedAt: row.received_at.toISOString(),
      matchingStatus: row.matching_status,
      allocationStatus: row.allocation_status,
      providerStatus: row.provider_status,
    };

    if (row.matching_status === 'MATCHED') {
      res.json({ payment });
      return;
    }

    const classified = await classifyPayment(req.params.paymentId);
    res.json({
      payment,
      classification: {
        classification: classified.classification,
        reason: classified.reason,
        suggestedStudentIds: classified.suggestedStudentIds,
      },
    });
  } catch (err) {
    next(err);
  }
});