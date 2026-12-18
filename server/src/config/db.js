import mongoose from 'mongoose';

/**
 * Connect to MongoDB using the provided connection URI.
 * @param {string} mongoUri
 */
export async function connectDB(mongoUri) {
  if (!mongoUri) {
    throw new Error('MONGO_URI is required to connect to MongoDB.');
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(mongoUri);
  return conn;
}

/**
 * Gracefully close the active MongoDB connection.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
