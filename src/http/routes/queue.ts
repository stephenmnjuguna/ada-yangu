import { Router } from 'express';
import { listQueue } from '../../review/classify';

export const queueRouter = Router();

queueRouter.get('/', async (req, res, next) => {
  try {
    const schoolId = req.query.schoolId;
    if (!schoolId) {
      res.status(400).json({ error: 'schoolId query param is required' });
      return;
    }
    const result = await listQueue(String(schoolId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});