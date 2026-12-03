import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from './rate-limit.mjs';

test('bounded rate limiter reclaims expired keys before rejecting a new key', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 2, clock: () => at });
  assert.equal(rate.hit('old-a', { limit: 1, windowMs: 100 }), true);
  assert.equal(rate.hit('old-b', { limit: 1, windowMs: 200 }), true);
  assert.equal(rate.hit('new', { limit: 1 }), false);
  at = 2000;
  assert.equal(rate.hit('new', { limit: 1 }), true);
});

test('bounded rate limiter throttles repeated full-map cleanup attempts', () => {
  let at = 1000;
  const rate = createRateLimiter({
    maxKeys: 1,
    clock: () => at,
    purgeIntervalMs: 100,
  });
  assert.equal(rate.hit('old', { limit: 1, windowMs: 50 }), true);
  assert.equal(rate.hit('new-a', { limit: 1 }), false);
  at = 1050;
  assert.equal(rate.hit('new-b', { limit: 1 }), false);
  at = 1100;
  assert.equal(rate.hit('new-c', { limit: 1 }), true);
});

test('bounded rate limiter refreshes an expired key and enforces its window', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 1, clock: () => at });
  assert.equal(rate.hit('visitor', { limit: 2, windowMs: 100 }), true);
  assert.equal(rate.hit('visitor', { limit: 2, windowMs: 100 }), true);
  assert.equal(rate.hit('visitor', { limit: 2, windowMs: 100 }), false);
  at = 1100;
  assert.equal(rate.hit('visitor', { limit: 2, windowMs: 100 }), true);
});

test('bounded rate limiter releases a reservation without changing its window', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 1, clock: () => at });
  const release = rate.reserve('visitor', { limit: 1, windowMs: 100 });
  assert.equal(typeof release, 'function');
  assert.equal(release(), true);
  assert.equal(release(), false);
  at = 1050;
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), true);
  at = 1099;
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), false);
  at = 1100;
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), true);
});

test('bounded rate limiter cannot release a replacement window through a stale reservation', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 1, clock: () => at });
  const releaseOld = rate.reserve('visitor', { limit: 1, windowMs: 100 });
  at = 1100;
  const releaseCurrent = rate.reserve('visitor', { limit: 1, windowMs: 100 });
  assert.equal(typeof releaseOld, 'function');
  assert.equal(typeof releaseCurrent, 'function');
  assert.equal(releaseOld(), false);
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), false);
  assert.equal(releaseCurrent(), true);
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), true);
});

test('bounded rate limiter sweeper removes only expired keys', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 2, clock: () => at });
  assert.equal(rate.hit('short', { limit: 1, windowMs: 100 }), true);
  assert.equal(rate.hit('long', { limit: 1, windowMs: 200 }), true);
  at = 1100;
  assert.equal(rate.purgeExpired(), 1);
  assert.equal(rate.hit('long', { limit: 1, windowMs: 200 }), false);
});
