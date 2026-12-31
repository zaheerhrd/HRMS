/**
 * Server-side input sanitization utilities for PostgreSQL data types.
 * Prevents "invalid input syntax for type uuid: ''" and date format errors
 * when optional fields or "All Companies (Shared Standard)" options are submitted.
 */

/**
 * Checks if a string is a valid UUID format.
 */
export const isValidUuid = (id?: string | null): id is string => 
  typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id.trim());

/**
 * Sanitizes companyId inputs:
 * If companyId is an empty string, undefined, "all", or "null", converts it explicitly to null
 * (representing shared master standards across Continental, Nextic, and Gifto).
 * If a non-empty string is provided, validates that it matches standard UUID formatting.
 */
export function sanitizeCompanyId(value: any, fallback?: string | null): { value: string | null; isValid: boolean } {
  if (value === undefined) {
    return { value: fallback !== undefined ? fallback : null, isValid: true };
  }
  if (value === null) {
    return { value: null, isValid: true };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (
      trimmed === '' ||
      trimmed.toLowerCase() === 'all' ||
      trimmed.toLowerCase() === 'null' ||
      trimmed.toLowerCase() === 'undefined' ||
      trimmed.toLowerCase() === 'common'
    ) {
      return { value: null, isValid: true };
    }
    if (isValidUuid(trimmed)) {
      return { value: trimmed, isValid: true };
    }
    return { value: null, isValid: false };
  }
  return { value: null, isValid: false };
}

/**
 * Sanitizes a UUID input for PostgreSQL.
 * Converts empty strings, whitespace-only, "null", "undefined", "ALL", "COMMON",
 * or invalid falsy values into `null` or the fallback value.
 * PostgreSQL strictly requires a valid 8-4-4-4-12 hex UUID format, or NULL.
 */
export function sanitizeUuid(value: any, fallback?: string | null): string | null {
  if (value === undefined) {
    return fallback !== undefined ? fallback : null;
  }
  if (value === null) {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (
      trimmed === '' ||
      trimmed === 'null' ||
      trimmed === 'undefined' ||
      trimmed === 'ALL' ||
      trimmed === 'COMMON' ||
      trimmed === 'all' ||
      trimmed === 'common'
    ) {
      return null;
    }
    // Check standard UUID format
    if (isValidUuid(trimmed)) {
      return trimmed;
    }
    // Any string that does not conform to UUID format must return null
    return null;
  }
  return null;
}


/**
 * Sanitizes a string input.
 * Trims whitespace and converts empty strings, "null", or "undefined" to null or fallback.
 */
export function sanitizeString(value: any, fallback?: string | null): string | null {
  if (value === undefined) {
    return fallback !== undefined ? fallback : null;
  }
  if (value === null) {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined') {
      return null;
    }
    return trimmed;
  }
  return String(value).trim();
}

/**
 * Sanitizes date strings for PostgreSQL date columns.
 * Prevents empty strings from being passed into `date('effective_to')` etc.
 */
export function sanitizeDate(value: any, fallback?: string | null): string | null {
  if (value === undefined) {
    return fallback !== undefined ? fallback : null;
  }
  if (value === null) {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined') {
      return null;
    }
    // Accept valid date formats like YYYY-MM-DD
    const dateVal = new Date(trimmed);
    if (!isNaN(dateVal.getTime())) {
      return trimmed.split('T')[0];
    }
    return null;
  }
  return null;
}

/**
 * Sanitizes numeric values for PostgreSQL numeric/integer columns.
 */
export function sanitizeNumber(value: any, defaultValue: number | null = null): number | null {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  const num = Number(value);
  return isNaN(num) ? defaultValue : num;
}

