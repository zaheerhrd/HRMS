import type { Request, Response, NextFunction } from 'express';

export const API_CACHE_CONTROL_HEADER = 'no-store, no-cache, must-revalidate';

/**
 * Middleware that disables HTTP response caching on API routes so clients
 * always receive fresh 200 OK payloads from the server instead of stale
 * cached responses or 304 Not Modified results.
 */
export function apiNoCache() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Cache-Control', API_CACHE_CONTROL_HEADER);
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  };
}

export default apiNoCache;
