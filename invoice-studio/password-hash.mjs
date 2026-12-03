import { scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const defaultHash = promisify(scrypt);

export function createScryptLimiter({
  maximumConcurrent = 4,
  hashOperation = defaultHash,
} = {}) {
  if (!Number.isSafeInteger(maximumConcurrent) || maximumConcurrent < 1)
    throw new TypeError('maximumConcurrent must be a positive safe integer.');
  let active = 0;
  return async (...args) => {
    if (active >= maximumConcurrent) return null;
    active++;
    try {
      return await hashOperation(...args);
    } finally {
      active--;
    }
  };
}

export const hashPassword = createScryptLimiter();
