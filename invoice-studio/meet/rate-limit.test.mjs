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

test('bounded rate limiter releases a rejected attempt without changing its window', () => {
  let at = 1000;
  const rate = createRateLimiter({ maxKeys: 1, clock: () => at });
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), true);
  assert.equal(rate.release('visitor'), true);
  at = 1050;
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), true);
  assert.equal(rate.release('missing'), false);
  at = 1099;
  assert.equal(rate.hit('visitor', { limit: 1, windowMs: 100 }), false);
  at = 1100;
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
