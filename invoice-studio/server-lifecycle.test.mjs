import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { drainServer } from './server-lifecycle.mjs';

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

test('server drain clears timers and waits for requests and background work', async () => {
  const task = deferred();
  const component = deferred();
  const backgroundTasks = new Set([task.promise]);
  let closeServer;
  let closedDatabase = false;
  let closedConnections = false;
  const server = {
    close(callback) {
      closeServer = callback;
    },
    closeAllConnections() {
      closedConnections = true;
    },
  };
  let ticks = 0;
  const timer = setInterval(() => ticks++, 5);
  await delay(15);

  const closing = drainServer({
    server,
    timers: [timer],
    backgroundTasks,
    stopComponents: [() => component.promise],
    closeDatabase: () => (closedDatabase = true),
    graceMs: 1000,
  });
  const tickCountAtShutdown = ticks;
  await delay(15);
  assert.equal(ticks, tickCountAtShutdown);
  assert.equal(closedDatabase, false);

  task.resolve();
  await delay(0);
  assert.equal(closedDatabase, false);
  component.resolve();
  closeServer();
  assert.equal(await closing, true);
  assert.equal(closedDatabase, true);
  assert.equal(closedConnections, false);
});

test('server drain closes connections and reports an expired grace period', async () => {
  const task = deferred();
  let closedDatabase = false;
  let closedConnections = false;
  const drained = await drainServer({
    server: {
      close() {},
      closeAllConnections() {
        closedConnections = true;
      },
    },
    timers: [],
    backgroundTasks: new Set([task.promise]),
    stopComponents: [],
    closeDatabase: () => (closedDatabase = true),
    graceMs: 10,
  });
  assert.equal(drained, false);
  assert.equal(closedConnections, true);
  assert.equal(closedDatabase, false);
  task.resolve();
});

test(
  'SIGTERM stops accepting traffic and drains an incomplete request before database close',
  { skip: process.platform === 'win32', timeout: 45000 },
  async () => {
    const dataDirectory = mkdtempSync(join(tmpdir(), 'tb-shutdown-'));
    const placeholder = createServer().listen(0, '127.0.0.1');
    await once(placeholder, 'listening');
    const port = placeholder.address().port;
    await new Promise((resolve) => placeholder.close(resolve));

    const child = spawn(process.execPath, ['server.mjs'], {
      cwd: import.meta.dirname,
      env: {
        ...process.env,
        COMPANY_PUBLIC_ORIGIN: '',
        COMPANY_OUTBOX_INTERVAL_MS: '60000',
        DATA_DIR: dataDirectory,
        HOST: '127.0.0.1',
        NODE_ENV: 'test',
        PORT: String(port),
        SHUTDOWN_GRACE_MS: '5000',
        SMTP_HOST: '',
        SMTP_PASSWORD: '',
        SMTP_PORT: '',
        SMTP_SECURE: '',
        SMTP_USER: '',
        STUDIO_JOB_INTERVAL_MS: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let isReady = false;
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    const childExit = once(child, 'exit');
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('TitanByte is listening')) {
        isReady = true;
        resolveReady();
      }
    });
    child.stderr.on('data', (chunk) => (output += chunk));
    void childExit.then(([code, signal]) => {
      if (!isReady)
        rejectReady(
          new Error(
            `Server exited before ready (${code}/${signal}): ${output}`,
          ),
        );
    });

    let pendingRequest;
    try {
      await Promise.race([
        ready,
        delay(30000).then(() => {
          throw new Error('Server did not become ready.');
        }),
      ]);
      let resolveResponse;
      let rejectResponse;
      const responsePromise = new Promise((resolve, reject) => {
        resolveResponse = resolve;
        rejectResponse = reject;
      });
      pendingRequest = request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/no-such-route',
          method: 'POST',
          headers: {
            'Content-Length': '7',
            'Content-Type': 'application/json',
            Origin: `http://127.0.0.1:${port}`,
          },
        },
        (response) => {
          response.resume();
          response.once('end', () => resolveResponse(response.statusCode));
        },
      );
      pendingRequest.on('error', rejectResponse);
      const connected = new Promise((resolve) => {
        pendingRequest.once('socket', (socket) => {
          if (socket.connecting) socket.once('connect', resolve);
          else resolve();
        });
      });
      pendingRequest.write('{');
      await connected;
      await delay(40);
      child.kill('SIGTERM');
      await delay(40);
      pendingRequest.end('"a":1}');
      assert.equal(await responsePromise, 404);
      const [code, signal] = await childExit;
      assert.equal(signal, null);
      assert.equal(code, 0);
      assert.match(output, /Shutdown complete/);
    } finally {
      pendingRequest?.destroy();
      if (child.exitCode === null) {
        child.kill('SIGKILL');
        await childExit;
      }
      rmSync(dataDirectory, { recursive: true, force: true });
    }
  },
);
