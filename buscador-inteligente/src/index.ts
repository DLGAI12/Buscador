import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { prettyJSON } from 'hono/pretty-json';
import { serve } from '@hono/node-server';
import { config } from './config/env.js';
import { searchRouter } from './routes/search.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { ClassifierService } from './services/classifier.service.js';

const app = new Hono();

// Middleware global
app.use('*', logger());
app.use('*', prettyJSON());
app.use('*', cors({ origin: '*', credentials: true }));

// Health check
app.get('/health', async (c) => {
  const classifier = new ClassifierService();
  const mlServiceOk = await classifier.checkHealth();

  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    mlService: mlServiceOk ? 'ok' : 'error',
    environment: config.server.env,
  });
});

// Routes
app.route('/api/v1/auth', authRouter);
app.route('/api/v1/search', searchRouter);

// 404
app.notFound((c) => {
  return c.json({ error: 'Endpoint no encontrado' }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('❌ Error global:', err);
  return c.json(
    {
      error: 'Error interno del servidor',
      message: config.server.env === 'development' ? err.message : undefined,
    },
    500
  );
});

// Iniciar servidor
console.log('═══════════════════════════════════════════════════════════');
console.log('🚀 INICIANDO SERVIDOR BACKEND');
console.log('═══════════════════════════════════════════════════════════');

serve(
  {
    fetch: app.fetch,
    port: config.server.port,
  },
  (info) => {
    console.log(`\n✅ Servidor corriendo en http://localhost:${info.port}`);
    console.log(`🌍 Entorno: ${config.server.env}`);
    console.log(`🤖 ML Service: ${config.mlService.url}`);
    console.log(`\n📡 Endpoints disponibles:`);
    console.log(`   POST /api/v1/auth/register`);
    console.log(`   POST /api/v1/auth/login`);
    console.log(`   GET  /api/v1/search/carreras`);
    console.log(`   POST /api/v1/search`);
    console.log(`   POST /api/v1/search/index`);
    console.log(`   GET  /api/v1/search/stats`);
    console.log(`   GET  /health\n`);
  }
);