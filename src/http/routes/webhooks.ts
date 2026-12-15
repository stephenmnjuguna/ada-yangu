import { Router } from 'express';
import { ingestPaymentEvent } from '../../webhooks/ingest';

export const webhooksRouter = Router();

webhooksRouter.post('/mpesa', async (req, res, next) => {
  try {
    const b = req.body ?? {};
    const result = await ingestPaymentEvent({
      provider: b.provider ?? 'MPESA',
      externalEventId: String(b.externalEventId ?? ''),
      businessShortCode: String(b.businessShortCode ?? ''),
      externalRef: String(b.externalRef ?? ''),
      amountMinor: Number(b.amountMinor),
      schoolId: b.schoolId,
      payerPhone: b.payerPhone ?? null,
      accountReference: b.accountReference ?? null,
      rawPayload: b.rawPayload ?? b,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});