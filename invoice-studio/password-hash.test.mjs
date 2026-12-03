import test from 'node:test';
import assert from 'node:assert/strict';
import { createScryptLimiter } from './password-hash.mjs';

test('password hash limiter rejects excess work and releases capacity', async () => {
  let blocked = true,
    running = 0,
    peak = 0;
  const releases = [];
  const limiter = createScryptLimiter({
    maximumConcurrent: 2,
    hashOperation: async () => {
      running++;
      peak = Math.max(peak, running);
      try {
        if (blocked) await new Promise((resolve) => releases.push(resolve));
        return Buffer.from('derived');
      } finally {
        running--;
      }
    },
  });
  const first = limiter('one', 'salt', 32),
    second = limiter('two', 'salt', 32);
  assert.equal(await limiter('three', 'salt', 32), null);
  assert.equal(peak, 2);
  releases.splice(0).forEach((release) => release());
  assert.deepEqual(await Promise.all([first, second]), [
    Buffer.from('derived'),
    Buffer.from('derived'),
  ]);
  blocked = false;
  assert.deepEqual(await limiter('four', 'salt', 32), Buffer.from('derived'));
});
