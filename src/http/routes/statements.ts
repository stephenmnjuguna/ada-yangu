import { Router } from 'express';
import { validateStatementToken } from '../../statement/token';
import { getStudentStatement } from '../../ledger/statement';

export const statementsRouter = Router();

// Public by design — the token IS the credential. Scoped to one student.
statementsRouter.get('/:token', async (req, res, next) => {
  try {
    const validated = await validateStatementToken(req.params.token);
    if (!validated) {
      res.status(404).json({ error: 'Statement link is invalid or has expired' });
      return;
    }
    const statement = await getStudentStatement(validated.studentId);
    res.json(statement);
  } catch (err) {
    next(err);
  }
});