import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { registerSchema, loginSchema } from '../schemas/auth.schema.js';
import { AuthService } from '../services/auth.service.js';

const authRouter = new Hono();
const authService = new AuthService();

// POST /auth/register
authRouter.post('/register', zValidator('json', registerSchema), async (c) => {
  try {
    const data = c.req.valid('json');
    const result = await authService.register(data);

    return c.json(
      {
        success: true,
        data: result,
      },
      201
    );
  } catch (error: any) {
    return c.json(
      {
        success: false,
        error: error.message,
      },
      400
    );
  }
});

// POST /auth/login
authRouter.post('/login', zValidator('json', loginSchema), async (c) => {
  try {
    const { email, password } = c.req.valid('json');
    const result = await authService.login(email, password);

    return c.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    return c.json(
      {
        success: false,
        error: error.message,
      },
      401
    );
  }
});

export { authRouter };