import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { apiNoCache, API_CACHE_CONTROL_HEADER } from './noCache';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = express();
  app.set('etag', false);
  app.use('/api', apiNoCache());

  app.get('/api/attendance/daily', (_req, res) => {
    res.json({ records: [{ id: 1, status: 'PRESENT' }] });
  });

  app.get('/non-api', (_req, res) => {
    res.send('ok');
  });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Unexpected server address');
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('apiNoCache middleware sets Cache-Control, Pragma, and Expires headers', () => {
  const headers: Record<string, string> = {};
  let nextCalled = false;

  const middleware = apiNoCache();
  middleware(
    {} as express.Request,
    {
      setHeader(name: string, value: string) {
        headers[name] = value;
      },
    } as unknown as express.Response,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(nextCalled, true);
  assert.equal(headers['Cache-Control'], API_CACHE_CONTROL_HEADER);
  assert.equal(headers['Pragma'], 'no-cache');
  assert.equal(headers['Expires'], '0');
});

test('Express with etag=false and apiNoCache returns 200 OK with no ETag even when If-None-Match is sent', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const first = await fetch(`${baseUrl}/api/attendance/daily`);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('etag'), null);
    assert.equal(first.headers.get('cache-control'), API_CACHE_CONTROL_HEADER);
    assert.equal(first.headers.get('pragma'), 'no-cache');
    assert.equal(first.headers.get('expires'), '0');

    const second = await fetch(`${baseUrl}/api/attendance/daily`, {
      headers: {
        'If-None-Match': 'W/"stale-etag-value"',
      },
    });
    assert.equal(second.status, 200);
    assert.equal(second.headers.get('etag'), null);
    assert.equal(second.headers.get('cache-control'), API_CACHE_CONTROL_HEADER);

    const nonApi = await fetch(`${baseUrl}/non-api`);
    assert.equal(nonApi.status, 200);
    assert.equal(nonApi.headers.get('etag'), null);
    assert.equal(nonApi.headers.get('cache-control'), null);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
