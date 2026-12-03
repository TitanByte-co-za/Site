import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequestLogger } from './request-logging.mjs';

test('request diagnostics add correlation IDs without logging request data', () => {
  const lines = [];
  let instant = 10;
  const middleware = createRequestLogger({
    write: (line) => lines.push(line),
    now: () => instant,
  });
  const req = {
    method: 'GET',
    path: '/api/session',
    originalUrl: '/api/session?email=private@example.test',
    ip: '192.0.2.10',
    body: { password: 'not-for-logs' },
  };
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200,
    setHeader(name, value) {
      this.headers ??= {};
      this.headers[name.toLowerCase()] = value;
    },
  });
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.match(req.requestId, /^[a-f0-9-]{36}$/);
  assert.equal(res.headers['x-request-id'], req.requestId);
  instant = 17;
  res.emit('finish');
  assert.equal(lines.length, 1);
  const log = JSON.parse(lines[0]);
  assert.deepEqual(log, {
    event: 'http.request',
    requestId: req.requestId,
    method: 'GET',
    status: 200,
    durationMs: 7,
  });
  assert.equal(lines[0].includes('private@example.test'), false);
  assert.equal(lines[0].includes('192.0.2.10'), false);
  assert.equal(lines[0].includes('not-for-logs'), false);
  assert.equal(lines[0].includes('/api/session'), false);
});

test('request diagnostics skip static assets and normalize unknown methods', () => {
  const lines = [];
  const middleware = createRequestLogger({
    write: (line) => lines.push(line),
    now: () => 1,
  });
  const staticResponse = Object.assign(new EventEmitter(), {
    statusCode: 200,
    setHeader() {},
  });
  middleware(
    { method: 'GET', path: '/assets/site.css' },
    staticResponse,
    () => {},
  );
  staticResponse.emit('finish');
  assert.equal(lines.length, 0);

  const apiResponse = Object.assign(new EventEmitter(), {
    statusCode: 405,
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
  });
  middleware({ method: 'TRACE', path: '/api/session' }, apiResponse, () => {});
  apiResponse.emit('finish');
  assert.deepEqual(JSON.parse(lines[0]), {
    event: 'http.request',
    requestId: apiResponse.headers['x-request-id'],
    method: 'OTHER',
    status: 405,
    durationMs: 0,
  });
});
