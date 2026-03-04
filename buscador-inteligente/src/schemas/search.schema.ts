import { z } from 'zod';

export const searchQuerySchema = z.object({
  consulta: z.string().min(1, 'Consulta requerida').max(500),
  filtroCarrera: z.string().optional(),
  topK: z.number().int().min(1).max(50).default(10),
  incluirScores: z.boolean().default(false),
});

export const indexDocumentSchema = z.object({
  titulo: z.string().min(1).max(255),
  texto: z.string().min(10, 'Texto debe tener mínimo 10 caracteres'),
  autor: z.string().optional(),
  tipo: z.enum(['APUNTE', 'EXAMEN', 'TAREA', 'PROYECTO']).default('APUNTE'),
});

export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type IndexDocument = z.infer<typeof indexDocumentSchema>;