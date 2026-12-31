/**
 * Validates and converts an input value to a valid UUID string or null.
 * 
 * If the value is undefined, null, an empty string, or whitespace, returns `null`.
 * If the value is a valid UUID format, returns the trimmed lowercase UUID string.
 * If the value is invalid format, returns null (or throws if strict is specified).
 */
export function safeUuid(value: unknown, strict = false): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const str = String(value).trim();
  if (str === '') {
    return null;
  }

  // UUID RFC4122 pattern (v1-v5)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(str)) {
    return str.toLowerCase();
  }

  if (strict) {
    throw new Error(`Invalid UUID format: "${str}"`);
  }

  return null;
}

/**
 * Sanitizes an entire payload object before inserting or updating through Drizzle ORM.
 * Converts empty strings to null for optional columns.
 */
export function cleanPayload<T extends Record<string, any>>(data: T): T {
  const result: any = {};
  for (const [key, val] of Object.entries(data)) {
    if (typeof val === 'string' && val.trim() === '') {
      result[key] = null;
    } else {
      result[key] = val;
    }
  }
  return result;
}
