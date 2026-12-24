import { Router } from 'express';
import { requireAuth } from '../../auth/middleware';
import { listOutbox, processOutboxLogOnly } from '../../notify/outbox';

export const smsRouter = Router();

const VALID_STATUSES = ['PENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;
type Status = (typeof VALID_STATUSES)[number];

smsRouter.get('/outbox', requireAuth, async (req, res, next) => {
  try {
    const raw = req.query.status;
    let status: Status | undefined;
    if (raw !== undefined) {
      if (typeof raw !== 'string' || !(VALID_STATUSES as readonly string[]).includes(raw)) {
        res.status(400).json({
          error: `status must be one of: ${VALID_STATUSES.join(', ')}`,
        });
        return;
      }
      status = raw as Status;
    }
    const rows = await listOutbox(status);
    res.json({
      items: rows.map((r) => ({
        outboxId: r.outboxId,
        phone: r.phone,
        body: r.body,
        templateName: r.templateName,
        status: r.status,
        attempts: r.attempts,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Manual drain — same function the 30-second timer calls in server.ts.
smsRouter.post('/drain', requireAuth, async (_req, res, next) => {
  try {
    const result = await processOutboxLogOnly();
    res.json(result);
  } catch (err) {
    next(err);
  }
});