import express, { Request, Response, NextFunction } from 'express';
import { webhooksRouter } from './routes/webhooks';
import { queueRouter } from './routes/queue';
import { paymentsRouter } from './routes/payments';
import { studentsRouter } from './routes/students';
import { healthRouter } from './routes/health';

export const app = express();

app.use(express.json({ limit: '1mb' }));

app.use('/health', healthRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/queue', queueRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/students', studentsRouter);

// Catch-all error handler — every thrown Error becomes 500 with message.
// Specific known errors (validation) throw custom messages and we expose them.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const message = err.message || 'Internal error';
  // Validation errors surface as 400; everything else 500.
  const isValidation =
    /required|must be|not found|already|exceeds|inconsistent/i.test(message);
  res.status(isValidation ? 400 : 500).json({ error: message });
});