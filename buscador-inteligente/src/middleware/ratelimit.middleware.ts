import { Context, Next } from 'hono';
import { RateLimiterMemory } from 'rate-limiter-flexible';

const rateLimiter = new RateLimiterMemory({
  points: 20, // 20 requests
  duration: 60, // por minuto
});

export const rateLimitMiddleware = async (c: Context, next: Next) => {
  const userId = c.get('userId') || c.req.header('x-forwarded-for') || 'anonymous';

  try {
    await rateLimiter.consume(userId);
    await next();
  } catch (error) {
    return c.json(
      {
        error: 'Too many requests',
        message: 'Has excedido el límite de solicitudes. Intenta en 1 minuto.',
      },
      429
    );
  }
};