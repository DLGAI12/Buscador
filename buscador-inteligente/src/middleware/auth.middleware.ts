import { Context, Next } from 'hono';
import { verifyToken } from '../utils/jwt.js';

type Variables = {
  userId: string;
  userEmail: string;
};

export const authMiddleware = async (
  c: Context<{ Variables: Variables }>,
  next: Next
) => {
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'No autorizado' }, 401);
  }

  const token = authHeader.substring(7);

  try {
    const payload = verifyToken(token);

    c.set('userId', payload.userId);
    c.set('userEmail', payload.email);

    await next();
  } catch {
    return c.json({ error: 'Token inválido o expirado' }, 401);
  }
};