import { Router } from 'express';
import { computeStudentBalance } from '../../ledger/balance';
import { requireAuth } from '../../auth/middleware';
import { pool } from '../../db/pool';

export const studentsRouter = Router();

studentsRouter.get('/:studentId/balance', requireAuth, async (req, res, next) => {
  try {
    const s = await pool.query(
      'SELECT school_id FROM students WHERE student_id = $1',
      [req.params.studentId]
    );
    if (s.rows.length === 0) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    if (String(s.rows[0].school_id) !== String(req.user!.schoolId)) {
      res.status(403).json({ error: 'Forbidden: wrong school' });
      return;
    }

    const bal = await computeStudentBalance(req.params.studentId);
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