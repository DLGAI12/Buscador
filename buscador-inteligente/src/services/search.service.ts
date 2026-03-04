import { PrismaClient } from '@prisma/client';
import { ClassifierService } from './classifier.service.js';

const prisma = new PrismaClient();
const classifier = new ClassifierService();

interface SearchResult {
  id: string;
  titulo: string;
  textoPreview: string;
  carrera: string;
  confianzaClasificacion: number;
  similitudSemantica?: number;
  scoreFinal?: number;
  metadata?: {
    autor?: string;
  };
}

export class SearchService {
  async buscar(
    consulta: string,
    userId: string,
    filtroCarrera?: string,
    topK: number = 10
  ) {
    const inicio = Date.now();

    console.log(`\n🔍 Búsqueda: "${consulta}"`);

    // 1. Clasificar consulta
    const clasificacion = await classifier.clasificarTexto(consulta);
    const carreraInferida = filtroCarrera || clasificacion.carrera;

    console.log(`   Carrera inferida: ${carreraInferida} (${(clasificacion.confianza * 100).toFixed(1)}%)`);

    // 2. Generar embedding
    const embeddingConsulta = await classifier.generarEmbedding(consulta);

    // 3. Obtener documentos candidatos
    const documentos = await prisma.document.findMany({
      where: {
        carrera: carreraInferida,
        confianzaClasif: { gte: 0.5 },
      },
      take: Math.min(topK * 3, 100),
      orderBy: { confianzaClasif: 'desc' },
    });

    console.log(`   Documentos candidatos: ${documentos.length}`);

    // 4. Calcular similitud semántica
    const resultados: SearchResult[] = [];

    for (const doc of documentos) {
      const embeddingDoc = JSON.parse(doc.embedding);
      const similitud = classifier.calcularSimilitud(embeddingConsulta, embeddingDoc);
      const scoreFinal = similitud * doc.confianzaClasif;

      resultados.push({
        id: doc.id,
        titulo: doc.titulo,
        textoPreview: doc.texto.substring(0, 200) + '...',
        carrera: doc.carrera,
        confianzaClasificacion: doc.confianzaClasif,
        similitudSemantica: similitud,
        scoreFinal,
        metadata: {
          autor: doc.autor || undefined, 
        },
      });
    }

    // 5. Ordenar y tomar top K
    resultados.sort((a, b) => (b.scoreFinal || 0) - (a.scoreFinal || 0));
    const topResultados = resultados.slice(0, topK);

    const tiempoBusqueda = Date.now() - inicio;

    console.log(`   Resultados: ${topResultados.length}, Tiempo: ${tiempoBusqueda}ms\n`);

    // 6. Guardar en historial
    await prisma.searchHistory.create({
      data: {
        userId,
        consulta,
        carreraInferida: clasificacion.carrera,
        confianzaInferida: clasificacion.confianza,
        filtroCarrera,
        totalResultados: topResultados.length,
        tiempoBusqueda,
      },
    });

    return {
      resultados: topResultados,
      carreraInferida,
      confianzaInferida: clasificacion.confianza,
      totalResultados: topResultados.length,
      tiempoBusqueda,
    };
  }

  async indexarDocumento(data: {
    titulo: string;
    texto: string;
    autor?: string;
  }) {
    console.log(`\n📝 Indexando: "${data.titulo}"`);

    // Clasificar
    const clasificacion = await classifier.clasificarTexto(data.texto);
    console.log(`   Carrera: ${clasificacion.carrera} (${(clasificacion.confianza * 100).toFixed(1)}%)`);

    // Generar embedding
    const embedding = await classifier.generarEmbedding(data.texto);
    console.log(`   Embedding: ${embedding.length}D`);

    // Guardar
    const documento = await prisma.document.create({
      data: {
        titulo: data.titulo,
        texto: data.texto,
        carrera: clasificacion.carrera,
        confianzaClasif: clasificacion.confianza,
        embedding: JSON.stringify(embedding),
        scoresCarreras: clasificacion.scoresCarreras,
        autor: data.autor,
      },
    });

    console.log(`   ✅ Documento indexado: ${documento.id}\n`);

    return documento;
  }

  async getEstadisticas() {
    const totalDocs = await prisma.document.count();

    const porCarrera = await prisma.document.groupBy({
      by: ['carrera'],
      _count: { id: true },
    });

    const confianzaPromedio = await prisma.document.aggregate({
      _avg: { confianzaClasif: true },
    });

    return {
      totalDocumentos: totalDocs,
      distribucionPorCarrera: porCarrera.map((c) => ({
        carrera: c.carrera,
        cantidad: c._count.id,
      })),
      confianzaPromedio: confianzaPromedio._avg.confianzaClasif || 0,
    };
  }
}