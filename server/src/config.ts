import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/familychat',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-do-not-use-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '100', 10),
  isProduction: process.env.NODE_ENV === 'production',
  // Uploaded files live outside dist/ so builds never touch them
  uploadDir: path.resolve(__dirname, '..', 'uploads'),
  // The built React app, served by this same process in production
  clientDist: path.resolve(__dirname, '..', '..', 'client', 'dist'),
};

if (config.isProduction && config.jwtSecret === 'dev-secret-do-not-use-in-production') {
  console.error('FATAL: set a real JWT_SECRET in server/.env before running in production.');
  process.exit(1);
}

export default config;
