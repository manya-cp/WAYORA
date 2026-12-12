import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.js';
import { VenueMetadata } from '../models/VenueMetadata.js';
import { logEvent } from '../utils/logger.js';

let memoryServer = null;
let cachedDataset = null;

export function loadAuthoredDataset() {
  if (cachedDataset) return cachedDataset;
  const datasetPath = path.resolve(process.cwd(), 'server/data/travelDataset.json');
  const raw = fs.readFileSync(datasetPath, 'utf-8');
  cachedDataset = JSON.parse(raw);
  return cachedDataset;
}

export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    return { mode: env.MONGODB_URI ? 'atlas' : 'memory', uri: mongoose.connection.host };
  }

  let uri = env.MONGODB_URI;
  let mode = 'atlas';

  if (!uri) {
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'wayora' },
    });
    uri = memoryServer.getUri();
    mode = 'memory';
    logEvent('info', 'MONGODB_URI unset; started local in-memory MongoDB engine for Mongoose ODM');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });

  logEvent('info', 'Connected to MongoDB', { mode });
  await seedAuthoredDataset();
  return { mode };
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export async function seedAuthoredDataset() {
  const dataset = loadAuthoredDataset();
  const venues = dataset.venues || [];
  let upserted = 0;

  for (const v of venues) {
    await VenueMetadata.updateOne(
      { venueCode: v.venueCode },
      { $setOnInsert: v },
      { upsert: true }
    );
    upserted++;
  }

  logEvent('info', 'Authored venue dataset verified in MongoDB', { count: upserted });
  return upserted;
}
