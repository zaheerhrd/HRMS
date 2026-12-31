/**
 * Pure helper functions for resolving PostgreSQL DEFAULT expressions from
 * Drizzle ORM column metadata and generating safe DDL synchronization statements.
 */

export function escapeIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function flattenDrizzleSql(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    return node.map((part) => flattenDrizzleSql(part)).join('');
  }
  if (typeof node === 'object') {
    if (Array.isArray(node.value)) {
      return node.value.map((part: any) => flattenDrizzleSql(part)).join('');
    }
    if (Array.isArray(node.queryChunks)) {
      return node.queryChunks.map((chunk: any) => flattenDrizzleSql(chunk)).join('');
    }
  }
  return '';
}

/**
 * Extracts a safe PostgreSQL `DEFAULT <expr>` expression (without the leading `DEFAULT` keyword)
 * from a Drizzle column definition, handling string/number/boolean literals as well as
 * Drizzle `SQL` objects created by `.defaultRandom()` and `.defaultNow()`.
 */
export function extractDrizzleDefaultSql(column: any): string | null {
  if (!column) return null;

  const sqlType = String(column.getSQLType?.() || '').toLowerCase();

  // Primary keys on serial columns are already auto-incrementing sequences
  if (sqlType === 'serial' || sqlType === 'bigserial') {
    return null;
  }

  // UUID primary keys should always default to gen_random_uuid()
  if (column.primary && sqlType.includes('uuid')) {
    return 'gen_random_uuid()';
  }

  if (!column.hasDefault || column.default === undefined || column.default === null) {
    return null;
  }

  const rawDefault = column.default;

  if (typeof rawDefault === 'boolean' || typeof rawDefault === 'number') {
    return String(rawDefault);
  }

  if (typeof rawDefault === 'string') {
    const lower = rawDefault.trim().toLowerCase();
    if (lower.includes('gen_random_uuid')) {
      return 'gen_random_uuid()';
    }
    if (lower === 'now()' || lower === 'current_timestamp' || lower.includes('now()') || lower.includes('current_timestamp')) {
      return 'NOW()';
    }
    return `'${rawDefault.replace(/'/g, "''")}'`;
  }

  if (typeof rawDefault === 'object') {
    const sqlText = flattenDrizzleSql(rawDefault).trim().toLowerCase();
    if (sqlText.includes('gen_random_uuid')) {
      return 'gen_random_uuid()';
    }
    if (sqlText.includes('now()') || sqlText.includes('current_timestamp') || sqlText.includes('current_date')) {
      if (sqlText.includes('current_date')) return 'CURRENT_DATE';
      return 'NOW()';
    }
  }

  return null;
}

/**
 * Generates an `ALTER TABLE ... ALTER COLUMN ... SET DEFAULT ...;` SQL statement
 * for repairing existing PostgreSQL columns that lack a required default expression.
 */
export function buildSetDefaultStatement(
  tableName: string,
  columnName: string,
  defaultExpr: string
): string {
  return `ALTER TABLE ${escapeIdentifier(tableName)} ALTER COLUMN ${escapeIdentifier(columnName)} SET DEFAULT ${defaultExpr};`;
}

/**
 * Generates safe `CREATE [UNIQUE] INDEX IF NOT EXISTS` statements from Drizzle
 * `getTableConfig(table).indexes` metadata for columns with plain names.
 */
export function buildCreateIndexStatements(
  tableName: string,
  indexes: ReadonlyArray<{
    config?: {
      name?: string;
      unique?: boolean;
      columns?: ReadonlyArray<{ name?: string } | any>;
    };
  }>
): string[] {
  const statements: string[] = [];
  if (!Array.isArray(indexes)) return statements;

  for (const idx of indexes) {
    const cfg = idx?.config;
    if (!cfg?.name || !Array.isArray(cfg.columns) || cfg.columns.length === 0) {
      continue;
    }
    const colNames = cfg.columns
      .map((c: { name?: unknown } | unknown) => {
        const colName = (c as { name?: unknown } | null | undefined)?.name;
        return typeof colName === 'string' && colName.trim() ? escapeIdentifier(colName.trim()) : null;
      })
      .filter((n: string | null): n is string => n !== null);

    if (colNames.length !== cfg.columns.length) {
      continue;
    }

    const uniqueKeyword = cfg.unique ? 'UNIQUE ' : '';
    statements.push(
      `CREATE ${uniqueKeyword}INDEX IF NOT EXISTS ${escapeIdentifier(cfg.name)} ON ${escapeIdentifier(tableName)} (${colNames.join(', ')});`
    );
  }

  return statements;
}
