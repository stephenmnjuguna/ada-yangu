import { Router } from 'express';
import { requireAuth } from '../../auth/middleware';
import { computeRetention } from '../../retention/compute';
import { runSilenceAlerts } from '../../jobs/silence_alert';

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

// Bursar-initiated silence nudges. Same function a daily cron will call later.
retentionRouter.post('/silence-alerts', requireAuth, async (req, res, next) => {
  try {
    const result = await runSilenceAlerts(req.user!.schoolId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});