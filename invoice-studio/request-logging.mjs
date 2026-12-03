import { randomUUID } from 'node:crypto';

const loggedMethods = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
]);

function operationalRequest(path) {
  return (
    path === '/healthz' ||
    path.startsWith('/api/') ||
    path.startsWith('/tools/email-signature-studio/api/') ||
    path.startsWith('/meet/hooks/')
  );
}

export function createRequestLogger({
  write = (line) => console.log(line),
  now = () => performance.now(),
} = {}) {
  return (req, res, next) => {
    const requestId = randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    const observe = operationalRequest(req.path);
    const started = observe ? now() : 0;
    if (observe)
      res.once('finish', () => {
        write(
          JSON.stringify({
            event: 'http.request',
            requestId,
            method: loggedMethods.has(req.method) ? req.method : 'OTHER',
            status: res.statusCode,
            durationMs: Math.max(0, Math.round(now() - started)),
          }),
        );
      });
    next();
  };
}
