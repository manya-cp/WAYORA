import crypto from 'crypto';

const latencySamples = {
  api: [],
  ai: [],
  socketFanout: [],
};

const MAX_SAMPLES = 500;

export function recordLatency(bucket, durationMs) {
  if (!latencySamples[bucket]) return;
  latencySamples[bucket].push(durationMs);
  if (latencySamples[bucket].length > MAX_SAMPLES) {
    latencySamples[bucket].shift();
  }
}

export function getLatencyPercentile(bucket, percentile = 95) {
  const arr = [...(latencySamples[bucket] || [])].sort((a, b) => a - b);
  if (arr.length === 0) return null;
  const idx = Math.min(arr.length - 1, Math.ceil((percentile / 100) * arr.length) - 1);
  return Number(arr[idx].toFixed(2));
}

export function getPerformanceMetrics() {
  return {
    apiSampleCount: latencySamples.api.length,
    apiP95Ms: getLatencyPercentile('api', 95),
    aiSampleCount: latencySamples.ai.length,
    aiP95Ms: getLatencyPercentile('ai', 95),
    socketSampleCount: latencySamples.socketFanout.length,
    socketFanoutP95Ms: getLatencyPercentile('socketFanout', 95),
  };
}

export function createCorrelationId() {
  return crypto.randomUUID();
}

export function logEvent(level, message, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  if (process.env.NODE_ENV !== 'test') {
    const line = JSON.stringify(entry);
    if (level === 'error') {
      console.error(line);
    } else {
      console.log(line);
    }
  }
}
