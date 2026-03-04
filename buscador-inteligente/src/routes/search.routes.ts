import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { searchQuerySchema, indexDocumentSchema } from '../schemas/search.schema.js';
import { SearchService } from '../services/search.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { rateLimitMiddleware } from '../middleware/ratelimit.middleware.js';
import { PrismaClient } from '@prisma/client';

const searchRouter = new Hono();
const searchService = new SearchService();
const prisma = new PrismaClient();

// POST /search
searchRouter.post(
  '/',
  authMiddleware,
  rateLimitMiddleware,
  zValidator('json', searchQuerySchema),
  async (c) => {
    try {
      const userId = c.get('userId');
      const { consulta, filtroCarrera, topK, incluirScores } = c.req.valid('json');

      const resultado = await searchService.buscar(consulta, userId, filtroCarrera, topK);

      if (!incluirScores) {
        resultado.resultados = resultado.resultados.map((r) => {
          const { similitudSemantica, scoreFinal, ...rest } = r;
          return rest;
        });
      }

      return c.json({ success: true, data: resultado });
    } catch (error: any) {
      console.error('Error en búsqueda:', error);
      return c.json(
        { success: false, error: 'Error en búsqueda', message: error.message },
        500
      );
    }
  }
);

// GET /carreras
searchRouter.get('/carreras', async (c) => {
  try {
    const carreras = await prisma.carrera.findMany({
      where: { activa: true },
      select: { codigo: true, nombre: true, descripcion: true },
      orderBy: { orden: 'asc' },
    });

    return c.json({ success: true, data: carreras });
  } catch (error: any) {
    return c.json(
      { success: false, error: 'Error al obtener carreras', message: error.message },
      500
    );
  }
});

// GET /stats
searchRouter.get('/stats', authMiddleware, async (c) => {
  try {
    const stats = await searchService.getEstadisticas();
    return c.json({ success: true, data: stats });
  } catch (error: any) {
    return c.json(
      { success: false, error: 'Error al obtener estadísticas', message: error.message },
      500
    );
  }
});

// POST /index
searchRouter.post(
  '/index',
  authMiddleware,
  zValidator('json', indexDocumentSchema),
  async (c) => {
    try {
   

      const data = c.req.valid('json');
      const documento = await searchService.indexarDocumento(data);

      return c.json(
        {
          success: true,
          data: {
            id: documento.id,
            titulo: documento.titulo,
            carrera: documento.carrera,
            confianza: documento.confianzaClasif,
          },
        },
        201
      );
    } catch (error: any) {
      console.error('Error indexando:', error);
      return c.json(
        { success: false, error: 'Error al indexar', message: error.message },
        500
      );
    }
  }
);

export { searchRouter };