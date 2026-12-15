import { Router } from 'express';
import { confirmPayment } from '../../ledger/confirm';

export const paymentsRouter = Router();

paymentsRouter.post('/:paymentId/confirm', async (req, res, next) => {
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