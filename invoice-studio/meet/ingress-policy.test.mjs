import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateMeetIngressConfiguration } from './ingress-policy.mjs';

const infrastructure = new URL('./infrastructure/', import.meta.url);
const caddyfile = readFileSync(
  new URL('Caddyfile', infrastructure),
  'utf8',
).replaceAll('\r\n', '\n');
const compose = readFileSync(
  new URL('compose.production.yml', infrastructure),
  'utf8',
).replaceAll('\r\n', '\n');

test('production Meet ingress keeps signaling authorization ahead of LiveKit', () => {
  assert.equal(validateMeetIngressConfiguration(caddyfile, compose), true);
});

test('production Meet ingress rejects signaling without forward_auth', () => {
  assert.throws(
    () =>
      validateMeetIngressConfiguration(
        caddyfile.replace(
          'forward_auth 127.0.0.1:8080 {',
          'forward_auth 127.0.0.1:9999 {',
        ),
        compose,
      ),
    /forward_auth before proxying/,
  );
});

test('production Meet ingress rejects authorization placed after the LiveKit proxy', () => {
  const unsafeCaddy = caddyfile.replace(
    'forward_auth 127.0.0.1:8080 {\n      uri /meet/hooks/signal\n    }\n    reverse_proxy 127.0.0.1:7880',
    'reverse_proxy 127.0.0.1:7880\n    forward_auth 127.0.0.1:8080 {\n      uri /meet/hooks/signal\n    }',
  );
  assert.notEqual(unsafeCaddy, caddyfile);
  assert.throws(
    () => validateMeetIngressConfiguration(unsafeCaddy, compose),
    /forward_auth before proxying/,
  );
});

test('production Compose rejects a gateway bind outside loopback', () => {
  assert.throws(
    () =>
      validateMeetIngressConfiguration(
        caddyfile,
        compose.replace('HOST: 127.0.0.1', 'HOST: 0.0.0.0'),
      ),
    /gateway must bind to loopback/,
  );
});

test('production Compose requires a gateway stop grace above the default drain', () => {
  assert.throws(
    () =>
      validateMeetIngressConfiguration(
        caddyfile,
        compose.replace('    stop_grace_period: 35s\n', ''),
      ),
    /stop grace must exceed its default 30-second shutdown drain/,
  );
});

test('production Compose rejects public Docker port mappings', () => {
  const exposedCompose = compose.replace(
    '  livekit:\n',
    '  livekit:\n    ports:\n      - "7880:7880"\n',
  );
  assert.throws(
    () => validateMeetIngressConfiguration(caddyfile, exposedCompose),
    /must not publish Docker ports/,
  );
});

test('production Meet ingress denies webhook paths on the public site host', () => {
  assert.throws(
    () =>
      validateMeetIngressConfiguration(
        caddyfile.replace('respond @webhook 404', 'respond @webhook 200'),
        compose,
      ),
    /deny direct Meet webhook access/,
  );
});

test('production Meet ingress rejects an unguarded LiveKit proxy on the site host', () => {
  const unsafeCaddy = caddyfile.replace(
    'reverse_proxy 127.0.0.1:8080',
    'reverse_proxy 127.0.0.1:8080\n  reverse_proxy 127.0.0.1:7880',
  );
  assert.throws(
    () => validateMeetIngressConfiguration(unsafeCaddy, compose),
    /only the site gateway and protected LiveKit proxies/,
  );
});

test('production Meet ingress rejects additional LiveKit proxies with alternate hostnames', () => {
  for (const target of ['localhost:7880', 'livekit:7880', 'livekit']) {
    const unsafeCaddy = caddyfile.replace(
      'reverse_proxy 127.0.0.1:8080',
      `reverse_proxy 127.0.0.1:8080\n  reverse_proxy ${target}`,
    );
    assert.throws(
      () => validateMeetIngressConfiguration(unsafeCaddy, compose),
      /only the site gateway and protected LiveKit proxies/,
    );
  }
});

test('production Meet ingress rejects imported Caddy routes', () => {
  assert.throws(
    () =>
      validateMeetIngressConfiguration(
        `${caddyfile}\nimport extra-routes.caddy`,
        compose,
      ),
    /Caddy imports are not allowed/,
  );
});

test('production Meet ingress denies both webhook base and nested paths', () => {
  const missingBasePath = caddyfile.replace(
    '/meet/hooks /meet/hooks/*',
    '/meet/hooks/*',
  );
  assert.throws(
    () => validateMeetIngressConfiguration(missingBasePath, compose),
    /deny direct Meet webhook access/,
  );
});

test('production Compose rejects inline Docker port mappings', () => {
  const exposedCompose = compose.replace(
    '  livekit:\n',
    '  livekit:\n    ports: ["7880:7880"]\n',
  );
  assert.throws(
    () => validateMeetIngressConfiguration(caddyfile, exposedCompose),
    /must not publish Docker ports/,
  );
});

test('production Compose rejects inline expose mappings', () => {
  const exposedCompose = compose.replace(
    '  livekit:\n',
    '  livekit:\n    expose: ["7880"]\n',
  );
  assert.throws(
    () => validateMeetIngressConfiguration(caddyfile, exposedCompose),
    /must not publish Docker ports/,
  );
});
