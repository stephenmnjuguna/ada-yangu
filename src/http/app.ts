import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { webhooksRouter } from './routes/webhooks';
import { queueRouter } from './routes/queue';
import { paymentsRouter } from './routes/payments';
import { studentsRouter } from './routes/students';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { statementsRouter } from './routes/statements';
import { retentionRouter } from './routes/retention';
import { smsRouter } from './routes/sms';

export const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use('/health', healthRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/auth', authRouter);
app.use('/api/queue', queueRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/students', studentsRouter);
app.use('/api/statements', statementsRouter);
app.use('/api/retention', retentionRouter);
app.use('/api/sms', smsRouter);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const message = err.message || 'Internal error';
  const isValidation = /required|must be|not found|already|exceeds|inconsistent/i.test(message);
  res.status(isValidation ? 400 : 500).json({ error: message });
});