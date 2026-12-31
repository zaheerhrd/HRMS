import dotenv from 'dotenv';
dotenv.config();
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

// Add global connection pool caching to persist across hot-reloads
declare global {
  var _postgresPool: Pool | undefined;
}

export const isDatabaseConfigured = (): boolean =>
  Boolean(
    process.env.DATABASE_URL ||
    process.env.SQL_HOST ||
    process.env.PGHOST ||
    process.env.DB_HOST
  );

function createMockChain(resolvedValue: any = []): any {
  const fn: any = () => proxy;
  const proxy: any = new Proxy(fn, {
    get(_target, prop) {
      if (prop === 'then') {
        return (onFulfilled: any, onRejected: any) =>
          Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
      }
      if (prop === 'catch') {
        return (onRejected: any) => Promise.resolve(resolvedValue).catch(onRejected);
      }
      if (prop === 'finally') {
        return (onFinally: any) => Promise.resolve(resolvedValue).finally(onFinally);
      }
      return () => proxy;
    },
    apply() {
      return proxy;
    },
  });
  return proxy;
}

function createMockDb(): ReturnType<typeof drizzle<typeof schema>> {
  const noOpModel = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: any) => d?.data ?? {},
    update: async (d: any) => d?.data ?? {},
    delete: async () => ({}),
  };

  const mockDb: any = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'query') {
        return new Proxy({}, { get: () => noOpModel });
      }
      if (prop === 'execute') {
        return async () => ({ rows: [], rowCount: 0 });
      }
      if (prop === 'transaction') {
        return async (cb: (tx: any) => Promise<any>) => cb(mockDb);
      }
      if (prop === 'select' || prop === 'selectDistinct' || prop === 'insert' || prop === 'update' || prop === 'delete') {
        return () => createMockChain([]);
      }
      if (prop === '$with' || prop === 'with') {
        return () => mockDb;
      }
      return () => createMockChain([]);
    },
  });

  return mockDb;
}

function createMockPool(): Pool {
  const mockClient = {
    query: async () => ({ rows: [], rowCount: 0 }),
    release: () => {},
  };
  return {
    query: async () => ({ rows: [], rowCount: 0 }),
    connect: async () => mockClient,
    end: async () => {},
    on: () => {},
  } as unknown as Pool;
}

// Function to create or retrieve the connection pool.
export const createPool = () => {
  if (!isDatabaseConfigured()) {
    return createMockPool();
  }

  if (!global._postgresPool) {
    if (process.env.DATABASE_URL) {
      global._postgresPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 15,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 20000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
      });
    } else {
      const host = process.env.SQL_HOST || process.env.PGHOST || process.env.DB_HOST || 'localhost';
      const user = process.env.SQL_USER || process.env.PGUSER || process.env.DB_USER || 'postgres';
      const password = String(process.env.SQL_PASSWORD || process.env.PGPASSWORD || process.env.DB_PASSWORD || '');
      const database = process.env.SQL_DB_NAME || process.env.PGDATABASE || process.env.DB_NAME || 'HRMS';
      const port = Number(process.env.SQL_PORT || process.env.PGPORT || process.env.DB_PORT || 5432);

      global._postgresPool = new Pool({
        host,
        port,
        user,
        password,
        database,
        max: 15,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 20000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
      });
    }

    // Prevent unhandled pool-level errors from crashing the application
    global._postgresPool.on('error', (err) => {
      console.warn('[Database Pool] Idle client disconnected (will reconnect on next query):', err?.message || err);
    });
  }
  return global._postgresPool;
};

let db: ReturnType<typeof drizzle<typeof schema>>;
try {
  if (!isDatabaseConfigured()) {
    console.warn('[AI Studio] Database not configured — using in-memory mock');
    db = createMockDb();
  } else {
    const pool = createPool();
    db = drizzle(pool, { schema });
  }
} catch {
  console.warn('[AI Studio] Database not connected — using mock');
  db = createMockDb();
}

export { db };

