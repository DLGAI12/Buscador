import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

async function seedCarreras() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('🌱 CARGANDO CARRERAS DESDE JSON → BASE DE DATOS');
  console.log('═══════════════════════════════════════════════════════════\n');

  const jsonPath = path.join(__dirname, '../../ml-service/taxonomia_carreras_enriquecida.json');

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`❌ No se encontró: ${jsonPath}\nCopia el archivo JSON a ml-service/`);
  }

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  let contador = 0;
  let creados = 0;
  let actualizados = 0;

  for (const carrera of data.carreras) {
    const resultado = await prisma.carrera.upsert({
      where: { nombre: carrera.nombre },
      update: {
        descripcion: carrera.descripcion,
        terminosTecnicos: carrera.terminos_tecnicos_es || [],
        terminosIngles: carrera.terminos_ingles || [],
        areasConocimiento: carrera.areas_conocimiento || [],
      },
      create: {
        codigo: carrera.id,
        nombre: carrera.nombre,
        descripcion: carrera.descripcion,
        terminosTecnicos: carrera.terminos_tecnicos_es || [],
        terminosIngles: carrera.terminos_ingles || [],
        areasConocimiento: carrera.areas_conocimiento || [],
        orden: contador,
      },
    });

    contador++;

    const esNuevo = await prisma.carrera.findUnique({
      where: { id: resultado.id },
      select: { createdAt: true, updatedAt: true },
    });

    if (esNuevo && esNuevo.createdAt.getTime() === esNuevo.updatedAt.getTime()) {
      creados++;
      console.log(`✅ ${contador}. CREADO: ${carrera.nombre}`);
    } else {
      actualizados++;
      console.log(`🔄 ${contador}. ACTUALIZADO: ${carrera.nombre}`);
    }
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(`✅ COMPLETADO`);
  console.log(`   Total: ${contador} carreras`);
  console.log(`   Creadas: ${creados}`);
  console.log(`   Actualizadas: ${actualizados}`);
  console.log('═══════════════════════════════════════════════════════════\n');
}

seedCarreras()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });