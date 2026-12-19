import { Router } from 'express';
import { requireAuth } from '../../auth/middleware';
import { computeRetention } from '../../retention/compute';

export const retentionRouter = Router();

retentionRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const schoolId = req.query.schoolId;
    if (!schoolId) {
      res.status(400).json({ error: 'schoolId query param is required' });
      return;
    }
    if (String(req.user!.schoolId) !== String(schoolId)) {
      res.status(403).json({ error: 'Forbidden: wrong school' });
      return;
    }
    const result = await computeRetention(String(schoolId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});