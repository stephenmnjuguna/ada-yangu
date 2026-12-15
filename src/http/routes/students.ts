import { Router } from 'express';
import { computeStudentBalance } from '../../ledger/balance';

export const studentsRouter = Router();

studentsRouter.get('/:studentId/balance', async (req, res, next) => {
  try {
    const bal = await computeStudentBalance(req.params.studentId);
    // BigInt → string: JSON.stringify cannot serialize BigInt natively.
    res.json({
      studentId: bal.studentId,
      obligationMinor: bal.obligationMinor.toString(),
      paidMinor: bal.paidMinor.toString(),
      balanceMinor: bal.balanceMinor.toString(),
    });
  } catch (err) {
    next(err);
  }
});