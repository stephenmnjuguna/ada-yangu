import { Router } from 'express';
import { confirmPayment } from '../../ledger/confirm';
import { requireAuth } from '../../auth/middleware';
import { pool } from '../../db/pool';
import { classifyPayment } from '../../review/classify';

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
      'SELECT school_id FROM incoming_payments WHERE payment_id = $1',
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