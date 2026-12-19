import { Router } from 'express';
import { ingestPaymentEvent } from '../../webhooks/ingest';
import { handleDarajaC2B, DarajaC2BPayload } from '../../webhooks/daraja';

export const webhooksRouter = Router();

// Detects Daraja C2B payload (Safaricom's shape) vs our direct ingest shape
// (what local tests and manual API calls use).
// Daraja: has TransID + TransAmount + BusinessShortCode, no schoolId.
// Direct: has schoolId + externalEventId + externalRef + amountMinor.
function isDarajaPayload(b: Record<string, unknown>): boolean {
  return (
    typeof b.TransID === 'string' &&
    typeof b.TransAmount === 'string' &&
    typeof b.BusinessShortCode === 'string'
  );
}

webhooksRouter.post('/mpesa', async (req, res, next) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>;

    if (isDarajaPayload(b)) {
      const result = await handleDarajaC2B(b as unknown as DarajaC2BPayload);
      res.json(result);
      return;
    }

    const result = await ingestPaymentEvent({
      provider: (b.provider as string | undefined) ?? 'MPESA',
      externalEventId: String(b.externalEventId ?? ''),
      businessShortCode: String(b.businessShortCode ?? ''),
      externalRef: String(b.externalRef ?? ''),
      amountMinor: Number(b.amountMinor),
      schoolId: b.schoolId as number | string,
      payerPhone: (b.payerPhone as string | null | undefined) ?? null,
      accountReference: (b.accountReference as string | null | undefined) ?? null,
      rawPayload: (b.rawPayload as Record<string, unknown> | undefined) ?? b,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});