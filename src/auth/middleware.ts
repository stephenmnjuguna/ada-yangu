import { Request, Response, NextFunction } from 'express';
import { validateSession, ValidatedSession } from './session';
import type { UserRole } from './user';

declare global {
  namespace Express {
    interface Request {
      user?: ValidatedSession;
    }
  }
}

export const SESSION_COOKIE = 'adayangu_session';

export async function requireAuth(
  req: Request, res: Response, next: NextFunction
): Promise<void> {
  const cookies = req.cookies as Record<string, string> | undefined;
  const token = cookies?.[SESSION_COOKIE];
  if (!token) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  const user = await validateSession(token);
  if (!user) {
    res.status(401).json({ error: 'Session invalid or expired' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient role' });
      return;
    }
    next();
  };
}