import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mountSwaggerUi } from '../../src/docs/swagger-ui.js';

async function status(nodeEnv, path) {
  const app = express();
  const mounted = mountSwaggerUi(app, { nodeEnv });
  const server = app.listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'manual' });
    return { mounted, status: res.status, type: res.headers.get('content-type') };
  } finally { server.close(); }
}

test('개발 모드에서는 Swagger UI가 /api-docs에 나타난다', async () => {
  const r = await status('development', '/api-docs/');
  assert.equal(r.mounted, true);
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/html/);
});

test('test·production 모드에서는 Swagger UI가 마운트되지 않는다', async () => {
  for (const env of ['test', 'production']) {
    const r = await status(env, '/api-docs/');
    assert.equal(r.mounted, false);
    assert.equal(r.status, 404);
  }
});
