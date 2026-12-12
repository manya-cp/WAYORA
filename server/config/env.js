import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeAccessFallback = crypto.randomBytes(32).toString('hex');
const runtimeRefreshFallback = crypto.randomBytes(32).toString('hex');

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 3000),
  APP_URL: process.env.APP_URL || 'http://localhost:3000',
  MONGODB_URI: process.env.MONGODB_URI || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || runtimeAccessFallback,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || runtimeRefreshFallback,
  ACCESS_TOKEN_TTL: '45m', // <= 1 hour as required by PRD
  REFRESH_TOKEN_TTL_DAYS: 7,
  DEFAULT_TRAVEL_BUFFER_MINUTES: Number(process.env.TRAVEL_BUFFER_MINUTES || 30),
  DEFAULT_PROXIMITY_RADIUS_KM: Number(process.env.PROXIMITY_RADIUS_KM || 2),
};
