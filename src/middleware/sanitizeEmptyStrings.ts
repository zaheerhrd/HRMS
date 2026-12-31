import type { Request, Response, NextFunction } from 'express';

export interface SanitizeOptions {
  /**
   * If true, transforms any string that is empty or contains only whitespace into null.
   * Default: true.
   */
  emptyStringToNull?: boolean;
  /**
   * Specific keys that should never be converted to null (e.g. password fields).
   */
  excludeKeys?: string[];
}

/**
 * Recursively traverses an object or array and converts empty string values ("" or "   ")
 * into `null`. This prevents PostgreSQL from throwing:
 *   "invalid input syntax for type uuid: """
 * when frontend forms send empty string inputs for optional foreign key fields (e.g., `created_by`, `grade_id`, `reference_id`).
 */
export function sanitizeEmptyValues(value: any, options: SanitizeOptions = {}): any {
  const { emptyStringToNull = true, excludeKeys = ['password', 'confirmPassword'] } = options;

  if (value === null || value === undefined) {
    return value;
  }

  // Handle strings
  if (typeof value === 'string') {
    if (emptyStringToNull && value.trim() === '') {
      return null;
    }
    return value;
  }

  // Handle arrays
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeEmptyValues(item, options));
  }

  // Handle plain objects (avoid mutating Buffer, Date, etc.)
  if (typeof value === 'object' && value.constructor === Object) {
    const sanitized: Record<string, any> = {};
    for (const [key, val] of Object.entries(value)) {
      if (excludeKeys.includes(key)) {
        sanitized[key] = val;
      } else {
        sanitized[key] = sanitizeEmptyValues(val, options);
      }
    }
    return sanitized;
  }

  return value;
}

/**
 * Express middleware that automatically sanitizes incoming request payloads.
 * 
 * Transforms empty string values ("") into `null` on `req.body`, `req.query`, and `req.params`
 * before request handlers and Drizzle ORM queries execute.
 */
export function sanitizeEmptyStrings(options: SanitizeOptions = {}) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeEmptyValues(req.body, options);
    }

    if (req.query && typeof req.query === 'object') {
      req.query = sanitizeEmptyValues(req.query, options);
    }

    if (req.params && typeof req.params === 'object') {
      req.params = sanitizeEmptyValues(req.params, options);
    }

    next();
  };
}

export default sanitizeEmptyStrings;
