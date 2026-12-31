import { type Request, type Response, type NextFunction } from 'express';

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const loginStore = new Map<string, RateLimitRecord>();
const syncStore = new Map<string, RateLimitRecord>();
const generalStore = new Map<string, RateLimitRecord>();

// Clean up stale store entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of loginStore) {
    if (now > record.resetTime) loginStore.delete(key);
  }
  for (const [key, record] of syncStore) {
    if (now > record.resetTime) syncStore.delete(key);
  }
  for (const [key, record] of generalStore) {
    if (now > record.resetTime) generalStore.delete(key);
  }
}, 5 * 60 * 1000);

function getClientIdentifier(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

/**
 * Factory for creating sliding-window rate limiters.
 * @param store Storage map
 * @param maxRequests Maximum requests allowed within windowMs
 * @param windowMs Time window in milliseconds
 * @param errorMessage Custom error message
 */
export function createRateLimiter(
  store: Map<string, RateLimitRecord>,
  maxRequests: number,
  windowMs: number,
  errorMessage: string
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIdentifier(req);
    const key = (req.headers['x-connector-key'] as string) || (req.headers['x-api-key'] as string) || ip;
    const now = Date.now();

    let record = store.get(key);
    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      store.set(key, record);
      return next();
    }

    record.count++;
    if (record.count > maxRequests) {
      const retryAfterSec = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfterSec);
      return res.status(429).json({
        error: errorMessage,
        retryAfter: retryAfterSec,
      });
    }

    next();
  };
}

// 1. Login rate limiter: Max 15 attempts per minute
export const authLoginLimiter = createRateLimiter(
  loginStore,
  15,
  60 * 1000,
  'Too many login attempts. Please wait 1 minute before trying again.'
);

// 2. Biometric sync batch limiter: Max 120 batch pushes per minute per connector/IP
export const syncBatchLimiter = createRateLimiter(
  syncStore,
  120,
  60 * 1000,
  'Too many punch synchronization requests. Rate limit is 120 batches per minute.'
);

// 3. General API limiter: Max 400 requests per minute
export const generalApiLimiter = createRateLimiter(
  generalStore,
  400,
  60 * 1000,
  'Too many requests to HRMS API. Please throttle your client requests.'
);
