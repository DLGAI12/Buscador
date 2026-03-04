import dotenv from 'dotenv';

dotenv.config();

export const config = {
  database: {
    url: process.env.DATABASE_URL!,
  },
  jwt: {
    secret: process.env.JWT_SECRET!,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  mlService: {
    url: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  },
  server: {
    port: parseInt(process.env.PORT || '3000'),
    env: process.env.NODE_ENV || 'development',
  },
};

// Validar configuración crítica
if (!config.database.url) {
  throw new Error('❌ DATABASE_URL no está definida');
}

if (!config.jwt.secret) {
  throw new Error('❌ JWT_SECRET no está definida');
}

console.log('✅ Configuración cargada correctamente');