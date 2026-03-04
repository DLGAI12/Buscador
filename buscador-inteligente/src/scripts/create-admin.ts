import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import readline from 'readline';

const prisma = new PrismaClient();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(query: string): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

async function createAdmin() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('👤 CREAR USUARIO ADMINISTRADOR');
  console.log('═══════════════════════════════════════════════════════════\n');

  const email = await question('Email: ');
  const password = await question('Password: ');
  const name = await question('Nombre (opcional): ');

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const admin = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: name || undefined,
      },
    });

    console.log('\n✅ Admin creado exitosamente:');
    console.log(`   ID: ${admin.id}`);
    console.log(`   Email: ${admin.email}`);
  } catch (error: any) {
    if (error.code === 'P2002') {
      console.error('\n❌ Error: Email ya existe\n');
    } else {
      console.error('\n❌ Error:', error.message, '\n');
    }
  }

  rl.close();
}

createAdmin()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
