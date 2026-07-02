import mongoose from 'mongoose';
import config from './config';

export async function connectDatabase(): Promise<void> {
  mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err.message);
  });
  await mongoose.connect(config.mongoUri);
  console.log('MongoDB connected:', config.mongoUri.replace(/\/\/.*@/, '//***@'));
}
