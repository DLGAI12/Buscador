import axios, { AxiosInstance } from 'axios';
import { config } from '../config/env.js';

interface ClasificacionResult {
  carrera: string;
  confianza: number;
  scoresCarreras: Record<string, number>;
  top3: Array<{ carrera: string; confianza: number }>;
}

interface EmbeddingResult {
  embedding: number[];
  dimension: number;
}

export class ClassifierService {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: config.mlService.url,
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async checkHealth(): Promise<boolean> {
    try {
      const response = await this.client.get('/health');
      return (
        response.data.status === 'ok' &&
        response.data.models_loaded &&
        response.data.cache_loaded
      );
    } catch (error) {
      console.error('❌ ML Service no disponible');
      return false;
    }
  }

  async refreshCache(): Promise<void> {
    try {
      await this.client.post('/admin/refresh-cache');
      console.log('✅ Cache del ML Service refrescado');
    } catch (error: any) {
      console.error('❌ Error refrescando cache:', error.message);
      throw new Error('Error al refrescar cache');
    }
  }

  async clasificarTexto(texto: string): Promise<ClasificacionResult> {
    try {
      const response = await this.client.post<ClasificacionResult>('/clasificar', {
        texto: texto.substring(0, 1000),
      });
      return response.data;
    } catch (error: any) {
      console.error('❌ Error en clasificación:', error.message);
      throw new Error('Error al clasificar documento');
    }
  }

  async generarEmbedding(texto: string): Promise<number[]> {
    try {
      const response = await this.client.post<EmbeddingResult>('/embedding', {
        texto: texto.substring(0, 1000),
      });
      return response.data.embedding;
    } catch (error: any) {
      console.error('❌ Error generando embedding:', error.message);
      throw new Error('Error al generar embedding');
    }
  }

  calcularSimilitud(embeddingA: number[], embeddingB: number[]): number {
    if (embeddingA.length !== embeddingB.length) {
      throw new Error('Los embeddings deben tener la misma dimensión');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < embeddingA.length; i++) {
      dotProduct += embeddingA[i] * embeddingB[i];
      normA += embeddingA[i] * embeddingA[i];
      normB += embeddingB[i] * embeddingB[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}