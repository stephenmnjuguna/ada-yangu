import { Router } from 'express';
import { authenticateUser } from '../../auth/user';
import { createSession, revokeSession } from '../../auth/session';
import { requireAuth, SESSION_COOKIE } from '../../auth/middleware';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
  try {
    const b = req.body ?? {};
    if (!b.schoolId || !b.phone || !b.password) {
      res.status(400).json({ error: 'schoolId, phone, and password are required' });
      return;
    }
    const user = await authenticateUser(b.schoolId, b.phone, b.password);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const session = await createSession(user.userId);
    res.cookie(SESSION_COOKIE, session.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.json({ ok: true, user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const cookies = req.cookies as Record<string, string> | undefined;
    await revokeSession(cookies?.[SESSION_COOKIE]);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});