import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { RoomServiceClient } from 'livekit-server-sdk';
import {
  configFrom,
  publication,
  allowedToShare,
  mediaService,
} from './config.mjs';

const media = process.env.MEET_TEST_LIVEKIT_URL;
const chrome =
  process.env.CHROMIUM_PATH ||
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : undefined);
async function backend(
  t,
  {
    configuredMedia = Boolean(media),
    clockOffsetMs = 0,
    publicOrigin = true,
  } = {},
) {
  const data = await mkdtemp(resolve(tmpdir(), 'tb-meet-'));
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((r) => socket.close(r));
  const origin = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: resolve(import.meta.dirname, '..'),
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: data,
      NODE_ENV: 'test',
      STUDIO_JOB_INTERVAL_MS: '0',
      MEET_TEST_CLOCK_OFFSET_MS: String(clockOffsetMs),
      MEET_PUBLIC_ORIGIN: publicOrigin ? origin : '',
      MEET_LIVEKIT_URL: configuredMedia ? media || 'ws://127.0.0.1:7880' : '',
      MEET_LIVEKIT_KEY: configuredMedia
        ? process.env.MEET_TEST_LIVEKIT_KEY || 'devkey'
        : '',
      MEET_LIVEKIT_SECRET: configuredMedia
        ? process.env.MEET_TEST_LIVEKIT_SECRET || 'secret'
        : '',
      MEET_LIVEKIT_INTERNAL: '',
      MEET_ADMIN_USER_IDS: '3',
    },
  });
  const exit = once(child, 'exit');
  let logs = '';
  child.stdout.on('data', (data) => {
    logs += data;
  });
  child.stderr.on('data', (data) => {
    logs += data;
  });
  t.after(async () => {
    child.kill();
    await exit;
    await rm(data, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });
  // Allow a slower Linux CI/WSL worker to start the backend, while preserving
  // the fast child-exit check for genuine startup errors.
  for (let i = 0; i < 750; i++) {
    if (child.exitCode !== null) throw Error(logs);
    try {
      if ((await fetch(origin + '/api/meet/health')).ok)
        return { origin, logs: () => logs, data, configuredMedia };
    } catch {}
    await sleep(40);
  }
  throw Error(logs || 'Backend did not start');
}
async function call(origin, path, body, cookie = '', headers = {}) {
  const response = await fetch(origin + path, {
    ...(body === undefined
      ? {}
      : { method: 'POST', body: JSON.stringify(body) }),
    headers: {
      ...(body === undefined
        ? {}
        : { 'Content-Type': 'application/json', Origin: origin }),
      Cookie: cookie,
      ...headers,
    },
  });
  const type = response.headers.get('content-type');
  return {
    status: response.status,
    data: type?.includes('application/json') ? await response.json() : null,
    cookie: response.headers.get('set-cookie')?.split(';')[0],
    headers: response.headers,
  };
}
const meet = '/api/meet';
const rooms = meet + '/meetings';
const auth = (origin, name) =>
  call(origin, '/api/auth/register', {
    username: name,
    password: 'fictional-test-password',
  });
test('Meet readiness blocks traffic until LiveKit is configured and healthy', async (t) => {
  const { origin } = await backend(t, { configuredMedia: false });
  const response = await fetch(origin + meet + '/readyz');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'unavailable' });
});
test('Meet invites ignore an untrusted Host when no public origin is configured', async (t) => {
  const { origin } = await backend(t, {
    configuredMedia: false,
    publicOrigin: false,
  });
  const host = (await auth(origin, 'host-header-fixture')).cookie;
  const created = await call(
    origin,
    rooms,
    { title: 'Host header check' },
    host,
    { Host: 'attacker.example' },
  );
  assert.equal(created.status, 201);
  assert.equal(new URL(created.data.invite).origin, origin);
});
test('LiveKit grants and room policies are scoped', () => {
  const settings = { sharing: 'host', microphone: true, camera: false };
  const p = { id: 'guest', role: 'guest', mic: 0 },
    host = { id: 'host', role: 'host', mic: 1 };
  const room = { config: JSON.stringify(settings), presenter: 'guest' };
  assert.equal(allowedToShare(room, p), false);
  assert.equal(publication(room, p).canPublish, false);
  assert.equal(
    publication({ ...room, presenter: 'host' }, host).canPublishSources.length,
    3,
  );
  assert.equal(publication(room, host).canPublishData, false);
  assert.throws(() =>
    configFrom({
      NODE_ENV: 'production',
      MEET_LIVEKIT_URL: 'ws://localhost:7880',
    }),
  );
});
test('LiveKit media adapter checks only the requested room name', async () => {
  const requested = [];
  const client = {
    async listRooms(names) {
      requested.push(names);
      return [{ name: 'tb-meet-room-a' }];
    },
  };
  const service = mediaService(
    configFrom({
      MEET_LIVEKIT_URL: 'ws://localhost:7880',
      MEET_LIVEKIT_KEY: 'devkey',
      MEET_LIVEKIT_SECRET: 'secret',
    }),
    client,
  );
  assert.equal(await service.exists('room-a'), true);
  assert.deepEqual(requested, [['tb-meet-room-a']]);
  assert.equal(
    await mediaService(
      configFrom({
        MEET_LIVEKIT_URL: 'ws://localhost:7880',
        MEET_LIVEKIT_KEY: 'devkey',
        MEET_LIVEKIT_SECRET: 'secret',
      }),
      { listRooms: async () => [{ name: 'tb-meet-other' }] },
    ).exists('room-a'),
    false,
  );
});
test('authenticated meeting lifecycle and membership isolation', async (t) => {
  const { origin, configuredMedia } = await backend(t);
  const health = await fetch(origin + meet + '/health').then((response) =>
    response.json(),
  );
  assert.equal(
    health.configured,
    configuredMedia,
    'health should match the test media configuration',
  );
  if (!media)
    assert.equal(
      health.media,
      null,
      'the no-media sweeper should leave media health unreported',
    );
  const host = (await auth(origin, 'host-fixture')).cookie;
  const outsider = (await auth(origin, 'unrelated-fixture')).cookie;
  const admin = (await auth(origin, 'admin-fixture')).cookie;
  assert.equal((await call(origin, rooms, { title: 'Blocked' })).status, 401);
  assert.equal(
    (
      await call(origin, rooms, { title: 'Blocked' }, host, {
        Origin: 'https://example.com',
      })
    ).status,
    403,
  );
  const settings = {
    title: 'Project review',
    waiting: true,
    password: 'test-only-password',
    sharing: 'host',
    maxParticipants: 2,
  };
  const created = await call(origin, rooms, settings, host, {
    'Idempotency-Key': 'fixture-1',
  });
  assert.equal(created.status, 201);
  assert.match(created.data.invite, /\/meet\/room\/[\w-]{24}$/);
  assert.equal(
    (
      await call(origin, rooms, settings, host, {
        'Idempotency-Key': 'fixture-1',
      })
    ).data.id,
    created.data.id,
  );
  const endpoint = rooms + '/' + created.data.id;
  assert.equal(
    (
      await call(origin, endpoint + '/join', {
        name: 'Guest',
        password: 'wrong',
      })
    ).data.code,
    'password',
  );
  const guest = await call(origin, endpoint + '/join', {
    name: 'Guest',
    password: 'test-only-password',
  });
  assert.equal(guest.data.member.status, 'waiting');
  assert.equal(
    (await call(origin, endpoint + '/token', {}, guest.cookie)).status,
    403,
  );
  const hostJoin = await call(
    origin,
    endpoint + '/join',
    { name: 'Host' },
    host,
  );
  assert.equal(hostJoin.data.member.role, 'host');
  const admit = await call(
    origin,
    endpoint + '/actions',
    { action: 'admit', target: guest.data.member.id },
    host,
  );
  assert.equal(admit.status, 204);
  assert.equal(
    (await call(origin, endpoint, undefined, guest.cookie)).data.member.status,
    'admitted',
  );
  let prior;
  const ingress = () =>
    fetch(origin + '/meet/hooks/signal', {
      headers: {
        'X-Forwarded-Uri': '/rtc/v1?access_token=' + encodeURIComponent(prior),
      },
    });
  if (media) {
    prior = (await call(origin, endpoint + '/token', {}, guest.cookie)).data
      .token;
    assert.equal((await ingress()).status, 204);
    assert.equal(
      (await call(origin, endpoint + '/share', { active: true }, guest.cookie))
        .status,
      403,
    );
  }
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/chat',
        { text: '<strong>literal</strong>' },
        guest.cookie,
      )
    ).status,
    201,
  );
  assert.equal(
    (await call(origin, endpoint + '/chat', { text: 'Not allowed' }, outsider))
      .status,
    403,
  );
  const second = await call(
    origin,
    rooms,
    { title: 'Independent room', guest: false },
    outsider,
  );
  assert.equal(
    (
      await call(
        origin,
        rooms + '/' + second.data.id + '/token',
        {},
        guest.cookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/actions',
        { action: 'lock', value: true },
        guest.cookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/actions',
        { action: 'lock', value: true },
        host,
      )
    ).status,
    204,
  );
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/join',
        { name: 'Other', password: 'test-only-password' },
        outsider,
      )
    ).status,
    423,
  );
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/actions',
        { action: 'remove', target: guest.data.member.id },
        host,
      )
    ).status,
    204,
  );
  assert.equal(
    (
      await call(
        origin,
        endpoint + '/join',
        { name: 'Guest', password: 'test-only-password' },
        guest.cookie,
      )
    ).status,
    403,
  );
  if (media) assert.equal((await ingress()).status, 403);
  assert.equal(
    (await call(origin, meet + '/admin', undefined, host)).status,
    403,
  );
  assert.equal(
    (await call(origin, meet + '/admin', undefined, admin)).status,
    200,
  );
  assert.equal(
    (await call(origin, endpoint + '/actions', { action: 'end' }, host)).status,
    204,
  );
  assert.equal(
    (await call(origin, endpoint + '/join', { name: 'Host' }, host)).status,
    410,
  );
  const scheduled = await call(
    origin,
    rooms,
    { title: 'Later', scheduled: new Date(Date.now() + 600000).toISOString() },
    host,
  );
  assert.equal(
    (
      await call(
        origin,
        rooms + '/' + scheduled.data.id + '/join',
        { name: 'Host' },
        host,
      )
    ).status,
    425,
  );
  assert.equal(
    (await fetch(created.data.invite)).headers.get('x-robots-tag'),
    'noindex, nofollow',
  );
  assert.equal((await fetch(origin + '/tools/meet/')).status, 200);
  const publicMeet = await fetch(origin + '/meet/');
  assert.equal(publicMeet.status, 200);
  assert.equal(publicMeet.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(publicMeet.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(publicMeet.headers.get('cache-control'), 'no-cache');
  const policy = publicMeet.headers.get('content-security-policy');
  assert.match(policy, /default-src 'self'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /form-action 'self'/);
  const webhook = await fetch(origin + '/meet/hooks/livekit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/webhook+json' },
    body: '{}',
  });
  assert.equal(webhook.status, media ? 401 : 503);
});

test('Meet denies new joins and media tokens after the host daily allowance is spent', async (t) => {
  const nowSast = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const currentMinutes = nowSast.getUTCHours() * 60 + nowSast.getUTCMinutes();
  const clockOffsetMs = ((120 - currentMinutes + 1440) % 1440) * 60_000;
  const now = Date.now() + clockOffsetMs;
  const { origin, data } = await backend(t, {
    configuredMedia: true,
    clockOffsetMs,
  });
  const host = await auth(origin, 'exhausted-host-fixture');
  const created = await call(
    origin,
    rooms,
    { title: 'Allowance boundary' },
    host.cookie,
  );
  assert.equal(created.status, 201);
  const joined = await call(
    origin,
    rooms + '/' + created.data.id + '/join',
    { name: 'Host' },
    host.cookie,
  );
  assert.equal(joined.status, 200);

  const db = new DatabaseSync(resolve(data, 'studio.sqlite'));
  try {
    const date = new Date(now + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const dayStart = Date.parse(date + 'T00:00:00+02:00');
    db.prepare('UPDATE meet_rooms SET started=? WHERE id=?').run(
      now,
      created.data.id,
    );
    db.prepare(
      'UPDATE meet_host_time SET started=?,expires=?,ended=? WHERE room=?',
    ).run(dayStart, now + 60_000, dayStart + 30 * 60_000, created.data.id);
  } finally {
    db.close();
  }

  const join = await call(
    origin,
    rooms + '/' + created.data.id + '/join',
    { name: 'Host' },
    host.cookie,
  );
  assert.equal(join.status, 403);
  assert.equal(join.data.code, 'host_time');
  const token = await call(
    origin,
    rooms + '/' + created.data.id + '/token',
    {},
    host.cookie,
  );
  assert.equal(token.status, 403);
  assert.equal(token.data.code, 'host_time');
});

test('signaling authorization limits requests by source IP', async (t) => {
  const { origin } = await backend(t);
  let lastStatus;
  for (let i = 0; i < 121; i++) {
    const response = await fetch(origin + '/meet/hooks/signal', {
      headers: { 'X-Forwarded-Uri': '/rtc/v1' },
    });
    if (i < 120) assert.notEqual(response.status, 429);
    lastStatus = response.status;
  }
  assert.equal(lastStatus, 429);
});
test(
  'real self-hosted media between independent browsers',
  {
    skip:
      !media && 'Set MEET_TEST_LIVEKIT_URL to run the media acceptance suite',
    timeout: 110000,
  },
  async (t) => {
    const { origin, logs } = await backend(t);
    if (chrome) await access(chrome);
    const browser = await chromium.launch({
      executablePath: chrome,
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    });
    let host, guest;
    try {
      const hostContext = await browser.newContext({
        permissions: ['camera', 'microphone'],
        viewport: { width: 1440, height: 900 },
      });
      const guestContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      host = await hostContext.newPage();
      guest = await guestContext.newPage();
      const browserErrors = [];
      for (const page of [host, guest]) {
        page.setDefaultTimeout(12000);
        page.on('pageerror', (error) => browserErrors.push(error.message));
        page.on('console', (log) => {
          if (log.type() === 'error')
            console.error(
              log.text().includes('access_token=')
                ? 'Browser signaling request failed; token omitted.'
                : log.text(),
            );
        });
        await page.addInitScript((forceRelay) => {
          if (forceRelay) {
            window.relayPeers = [];
            window.RTCPeerConnection = class extends window.RTCPeerConnection {
              constructor(config) {
                super({ ...config, iceTransportPolicy: 'relay' });
                window.relayPeers.push(this);
                this.addEventListener('icecandidateerror', (event) => {
                  (window.relayIssues ??= []).push({
                    code: event.errorCode,
                    text: event.errorText,
                  });
                });
              }
              setConfiguration(config) {
                return super.setConfiguration({
                  ...config,
                  iceTransportPolicy: 'relay',
                });
              }
            };
          }
          Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
            configurable: true,
            value: async () => {
              if (window.testDeny)
                throw new DOMException('Denied in test', 'NotAllowedError');
              const canvas = document.createElement('canvas');
              canvas.width = 640;
              canvas.height = 360;
              const context = canvas.getContext('2d');
              let frame = 0;
              const paint = () => {
                context.fillStyle = frame++ % 2 === 0 ? '#164dff' : '#111827';
                context.fillRect(0, 0, 640, 360);
                context.fillStyle = 'white';
                context.font = '32px sans-serif';
                context.fillText('TitanByte media test ' + frame, 25, 80);
              };
              paint();
              const stream = canvas.captureStream(15);
              const interval = setInterval(paint, 90);
              const track = stream.getVideoTracks()[0];
              window.testStop = () => {
                clearInterval(interval);
                track.stop();
                track.dispatchEvent(new Event('ended'));
              };
              window.testCapture = track;
              return stream;
            },
          });
        }, Boolean(process.env.MEET_TEST_FORCE_RELAY));
      }
      const registered = await host.request.post(
        origin + '/api/auth/register',
        {
          data: {
            username: 'browser-host',
            password: 'fixture-meeting-password',
          },
        },
      );
      assert.equal(registered.status(), 200);
      const artifact = process.env.MEET_TEST_SCREENSHOTS;
      await host.goto(origin + '/tools/meet/');
      await host
        .getByRole('heading', { name: 'Meet without boundaries.' })
        .waitFor();
      if (artifact) {
        await mkdir(artifact, { recursive: true });
        await host.screenshot({
          path: resolve(artifact, 'meet-landing.png'),
          fullPage: true,
        });
      }
      await host.setViewportSize({ width: 768, height: 1024 });
      assert.equal(
        await host.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await host.getByRole('button', { name: 'Dark mode' }).click();
      assert.equal(
        await host.locator('html').getAttribute('data-theme'),
        'dark',
      );
      await host.getByRole('button', { name: 'Light mode' }).click();
      await host.setViewportSize({ width: 1440, height: 900 });
      await host.getByRole('link', { name: 'Start a meeting' }).click();
      await host
        .getByLabel('Meeting title')
        .fill('TitanByte media verification');
      await host.getByLabel('Use waiting room').check();
      await host.getByRole('button', { name: 'Create meeting' }).click();
      await host
        .getByRole('heading', { name: 'Your invitation is ready' })
        .waitFor();
      const url = await host.getByLabel('Invitation link').inputValue();
      await host.getByRole('link', { name: 'Open meeting' }).click();
      await host
        .getByRole('button', { name: 'Join meeting', exact: true })
        .click();
      await host.waitForFunction(
        () =>
          !document.querySelector('[data-control=screen]')?.disabled &&
          document.querySelector('.meet-connection')?.textContent ===
            'Connected',
      );
      await guest.goto(url);
      assert.equal(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await guest.getByLabel('Display name').fill('Remote guest');
      await guest
        .getByRole('button', { name: 'Join meeting', exact: true })
        .click();
      await guest
        .getByRole('heading', { name: 'Waiting for the host' })
        .waitFor();
      await host.getByRole('button', { name: 'Admit Remote guest' }).click();
      await guest.waitForFunction(
        () =>
          !document.querySelector('[data-control=screen]')?.disabled &&
          document.querySelector('.meet-connection')?.textContent ===
            'Connected',
      );
      await host.getByRole('button', { name: 'Turn camera on' }).click();
      await host.getByRole('button', { name: 'Turn microphone on' }).click();
      await guest.waitForFunction(() =>
        Array.from(document.querySelectorAll('video[data-source=camera]')).some(
          (v) => v.videoWidth > 0 && v.currentTime > 0,
        ),
      );
      await guest.waitForFunction(() =>
        Array.from(
          document.querySelectorAll('audio[data-source=microphone]'),
        ).some(
          (a) =>
            a.currentTime > 0 &&
            a.srcObject?.getAudioTracks().some((t) => t.readyState === 'live'),
        ),
      );
      await host.evaluate(() => {
        window.testDeny = true;
      });
      await host
        .getByRole('button', { name: 'Share screen', exact: true })
        .click();
      await host
        .getByText('Screen sharing was cancelled or permission was denied.')
        .waitFor();
      await host.evaluate(() => {
        window.testDeny = false;
      });
      await host
        .getByRole('button', { name: 'Share screen', exact: true })
        .click();
      await guest.waitForFunction(
        () =>
          document.querySelector('video[data-source=screen_share]')
            ?.videoWidth > 0,
      );
      await guest.waitForFunction(
        () =>
          document.querySelector('video[data-source=screen_share]')
            ?.currentTime > 0.2,
      );
      assert.equal(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      const samples = await guest.evaluate(async () => {
        const video = document.querySelector('video[data-source=screen_share]');
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d');
        const palette = new Set();
        for (let i = 0; i < 8; i++) {
          context.drawImage(video, 0, 0, 1, 1);
          palette.add(context.getImageData(0, 0, 1, 1).data[2]);
          await new Promise((r) => setTimeout(r, 100));
        }
        return palette.size;
      });
      if (process.env.MEET_TEST_FORCE_RELAY) {
        const relay = await guest.evaluate(async () => {
          const proof = [];
          for (const pc of window.relayPeers) {
            const stats = await pc.getStats();
            const selected = [...stats.values()].find(
              (item) =>
                item.type === 'transport' && item.selectedCandidatePairId,
            );
            const pair = stats.get(selected?.selectedCandidatePairId);
            const candidate = stats.get(pair?.localCandidateId);
            proof.push({
              policy: pc.getConfiguration().iceTransportPolicy,
              selected: candidate?.candidateType,
              protocol: candidate?.relayProtocol,
            });
          }
          return proof;
        });
        assert.ok(
          relay.some((candidate) => candidate.selected === 'relay'),
          'No selected TURN relay candidate: ' + JSON.stringify(relay),
        );
      }
      assert.ok(
        samples > 1,
        'Remote screen should contain changing decoded video frames',
      );
      if (artifact) {
        await guest.screenshot({
          path: resolve(artifact, 'meet-mobile-presentation.png'),
          fullPage: true,
        });
        await host.screenshot({
          path: resolve(artifact, 'meet-host-presentation.png'),
          fullPage: true,
        });
      }
      await host.evaluate(() => window.testStop());
      await guest.waitForFunction(
        () => !document.querySelector('video[data-source=screen_share]'),
      );
      await host
        .getByRole('button', { name: 'Share screen', exact: true })
        .click();
      await guest.waitForFunction(
        () =>
          document.querySelector('video[data-source=screen_share]')
            ?.videoWidth > 0,
      );
      await host
        .getByRole('button', { name: 'Stop sharing', exact: true })
        .click();
      await guest.waitForFunction(
        () => !document.querySelector('video[data-source=screen_share]'),
      );
      assert.equal(
        await host.evaluate(() => window.testCapture.readyState),
        'ended',
      );
      await host.getByRole('button', { name: 'Chat', exact: true }).click();
      await guest.getByRole('button', { name: 'Chat', exact: true }).click();
      await host
        .getByLabel('Message', { exact: true })
        .fill('Transport and chat are live.');
      await host.getByRole('button', { name: 'Send', exact: true }).click();
      await guest
        .getByText('Transport and chat are live.', { exact: true })
        .waitFor();
      await guest.reload();
      await guest
        .getByRole('button', { name: 'Rejoin meeting', exact: true })
        .click();
      await guest.waitForFunction(
        () =>
          document.querySelector('.meet-connection')?.textContent ===
          'Connected',
      );
      const id = new URL(url).pathname.split('/').at(-1);
      const rtc = new RoomServiceClient(
        media.replace(/^ws/, 'http'),
        process.env.MEET_TEST_LIVEKIT_KEY || 'devkey',
        process.env.MEET_TEST_LIVEKIT_SECRET || 'secret',
      );
      const before = await rtc.listParticipants('tb-meet-' + id);
      const remote = before.find(
        (participant) => participant.name === 'Remote guest',
      );
      assert.ok(remote);
      await rtc.removeParticipant('tb-meet-' + id, remote.identity);
      await guest.waitForFunction(
        () =>
          document.querySelector('.meet-connection')?.textContent ===
          'Connected',
      );
      let reconnected = false;
      for (let i = 0; i < 25; i++) {
        if (
          (await rtc.listParticipants('tb-meet-' + id)).some(
            (participant) =>
              participant.identity === remote.identity &&
              participant.sid !== remote.sid,
          )
        ) {
          reconnected = true;
          break;
        }
        await sleep(250);
      }
      assert.ok(
        reconnected,
        'The app should obtain a fresh authorized media session',
      );
      host.once('dialog', (dialog) => dialog.accept());
      await host
        .getByRole('button', { name: 'End for everyone', exact: true })
        .click();
      await guest.getByRole('heading', { name: 'Meeting ended' }).waitFor();
      await host.getByRole('heading', { name: 'Meeting ended' }).waitFor();
      assert.deepEqual(browserErrors, []);
    } catch (error) {
      for (const page of [host, guest].filter(Boolean)) {
        const details = await page
          .locator('main')
          .innerText({ timeout: 500 })
          .catch(() => '(no meeting view)');
        console.error(details);
        if (process.env.MEET_TEST_FORCE_RELAY)
          console.error(
            await page
              .evaluate(() => ({
                issues: window.relayIssues,
                peers: window.relayPeers?.map((pc) => ({
                  state: pc.iceConnectionState,
                  servers: pc
                    .getConfiguration()
                    .iceServers?.map((server) => server.urls),
                })),
              }))
              .catch(() => null),
          );
      }
      console.error(logs());
      throw error;
    } finally {
      await browser.close();
    }
  },
);
