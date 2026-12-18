import { Router } from 'express';
import { computeStudentBalance } from '../../ledger/balance';
import { requireAuth } from '../../auth/middleware';
import { pool } from '../../db/pool';
import { createStatementToken } from '../../statement/token';

export const studentsRouter = Router();

async function assertStudentInSchool(
  studentId: string,
  schoolId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const s = await pool.query(
    'SELECT school_id FROM students WHERE student_id = $1',
    [studentId]
  );
  if (s.rows.length === 0) {
    return { ok: false, status: 404, error: 'Student not found' };
  }
  if (String(s.rows[0].school_id) !== String(schoolId)) {
    return { ok: false, status: 403, error: 'Forbidden: wrong school' };
  }
  return { ok: true };
}

studentsRouter.get('/:studentId/balance', requireAuth, async (req, res, next) => {
  try {
    const check = await assertStudentInSchool(req.params.studentId, req.user!.schoolId);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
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

// Bursar generates a shareable parent statement link for one student.
studentsRouter.post('/:studentId/statement-link', requireAuth, async (req, res, next) => {
  try {
    const check = await assertStudentInSchool(req.params.studentId, req.user!.schoolId);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }

    const b = (req.body ?? {}) as { ttlDays?: unknown };
    const ttlDays = typeof b.ttlDays === 'number' && Number.isInteger(b.ttlDays) && b.ttlDays > 0
      ? b.ttlDays
      : undefined;

    const created = await createStatementToken({
      studentId: req.params.studentId,
      createdBy: req.user!.userId,
      ttlDays,
    });

    res.json({
      token: created.token,
      expiresAt: created.expiresAt.toISOString(),
      path: `/statement/${created.token}`,
    });
  } catch (err) {
    next(err);
  }
});