import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { migrate } from './migrate.mjs';
import {
  allowance,
  spendCredit,
  transact,
  requireFeature,
  WorkspaceError,
  subscription,
} from './plans.mjs';
import { installSignatureStudio } from './signature/routes.mjs';
import { installMeet } from './meet/routes.mjs';
import { installWorkspace } from './workspace.mjs';
import { installProfiles } from './profile.mjs';
import { installLegal, registrationLegal, recordAcceptance } from './legal.mjs';
import {
  renderDocument,
  watermark,
  normalize,
  esc,
} from './public/document.mjs';
import { installCompanyOperations } from './company-operations.mjs';
import { renderCompanyQuoteDraftHtml } from './company-quote-pdf.mjs';
import { purgeExpiredSessions } from './session-maintenance.mjs';
import {
  smtpSettings,
  createSmtpTransport,
  deliverCompanyOutbox,
} from './company-mail.mjs';
import { hashPassword } from './password-hash.mjs';
import { drainServer } from './server-lifecycle.mjs';
import { createRateLimiter } from './meet/rate-limit.mjs';
import { createRequestLogger } from './request-logging.mjs';
import {
  createAccountSession,
  verifyAccountPassword,
} from './account-auth.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const site = fileURLToPath(new URL('../site/', import.meta.url));
function inlineScriptHashes(directory) {
  const hashes = new Set();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const hash of inlineScriptHashes(path)) hashes.add(hash);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      const html = readFileSync(path, 'utf8');
      for (const match of html.matchAll(
        /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
      )) {
        if (/\bsrc\s*=/i.test(match[1])) continue;
        const source = match[2].replace(/\r\n?/g, '\n');
        hashes.add(
          "'sha256-" +
            createHash('sha256').update(source).digest('base64') +
            "'",
        );
      }
    }
  }
  return hashes;
}

const staticScriptHashes = [...inlineScriptHashes(site)].join(' ');
const staticSitePolicy = [
  "default-src 'self'",
  `script-src 'self' ${staticScriptHashes}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
if (process.platform !== 'win32') process.umask(0o077);
const dir = process.env.DATA_DIR || root + 'data';
mkdirSync(dir, { recursive: true });
if (process.platform !== 'win32') chmodSync(dir, 0o700);
const databasePath = dir + '/studio.sqlite';
const existingDatabase = lstatSync(databasePath, { throwIfNoEntry: false });
if (
  existingDatabase &&
  (!existingDatabase.isFile() || existingDatabase.nlink !== 1)
)
  throw new Error(
    'DATA_DIR/studio.sqlite must be a regular file with one link.',
  );
const db = new DatabaseSync(databasePath);
if (process.platform !== 'win32') chmodSync(databasePath, 0o600);
const backgroundTimers = new Set();
const backgroundTasks = new Set();
const trackBackgroundTask = (operation) => {
  const task = Promise.resolve().then(operation);
  backgroundTasks.add(task);
  void task.then(
    () => backgroundTasks.delete(task),
    () => backgroundTasks.delete(task),
  );
  return task;
};
db.exec(`PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS credits(uid INTEGER, day TEXT, used INTEGER, PRIMARY KEY(uid,day));`);
migrate(db);
const sessionDetails = (uid) => {
  const { daily, monthly, remaining, plan } = allowance(db, uid);
  return {
    daily,
    monthly,
    remaining,
    limit: plan.daily,
    plan: plan.key,
    watermark: !plan.features.includes('watermarkRemoval'),
  };
};
const digest = (value) => createHash('sha256').update(value).digest('hex');
const session = (req) => {
  const token = /(?:^|;\s*)tb_session=([a-f0-9]{64})(?:;|$)/.exec(
    req.headers.cookie || '',
  )?.[1];
  return token ? digest(token) : '';
};
const account = (req) =>
  db
    .prepare(
      'SELECT users.id,username FROM sessions JOIN users ON users.id=sessions.uid WHERE token=? AND expires>? AND users.disabled_at IS NULL',
    )
    .get(session(req), Date.now());
const cookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
const app = express();
const shutdownComponents = new Set();
app.disable('x-powered-by');
if (process.env.TRUST_SINGLE_PROXY === '1') app.set('trust proxy', 1);
app.use(createRequestLogger());
const port = Number(process.env.PORT || 8080);
const studioPath = '/tools/invoice-studio';
const studioPolicy =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
app.use((req, res, next) => {
  if (
    process.env.NODE_ENV !== 'production' &&
    req.get('Host') === 'localhost:' + port &&
    (req.method === 'GET' || req.method === 'HEAD')
  )
    return res.redirect('http://127.0.0.1:' + port + req.originalUrl);
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  if (req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store');
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      !req.path.startsWith('/api/meet/')
    ) {
      const origin = req.get('Origin');
      if (req.get('Sec-Fetch-Site') === 'cross-site')
        return res
          .status(403)
          .json({ error: 'This action requires the TitanByte site origin.' });
      const scheme = process.env.NODE_ENV === 'production' ? 'https' : 'http';
      if (origin && origin !== scheme + '://' + req.get('Host'))
        return res
          .status(403)
          .json({ error: 'This action requires the TitanByte site origin.' });
      if (!req.is('application/json'))
        return res.status(415).json({ error: 'Use application/json.' });
    }
  }
  next();
});
app.use(['/admin', '/contact'], (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const policy =
      req.baseUrl === '/admin'
        ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        : "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
    res.set({
      'Content-Security-Policy': policy,
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
  }
  next();
});
const meetLifecycle = installMeet(app, db, account);
shutdownComponents.add(meetLifecycle.close);
installSignatureStudio(app, db, account);
app.post('/api/company/enquiries', express.json({ limit: '64kb' }));
const parseSmallCompanyJson = express.json({ limit: '8kb' });
const parseCompanyQuoteJson = express.json({ limit: '256kb' });
const boundedCompanyJson =
  (label, parser = parseSmallCompanyJson) =>
  (req, res, next) => {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return next();
    parser(req, res, (error) => {
      if (!error) return next();
      const status = error.status === 413 ? 413 : 400;
      return res.status(status).json({
        error:
          status === 413
            ? `${label} request is too large.`
            : `Invalid ${label.toLowerCase()} request.`,
      });
    });
  };
app.use(
  '/api/company/admin/customers/:id/communications',
  boundedCompanyJson('Communication log'),
);
app.use(
  '/api/company/admin/customers/:id/contacts',
  boundedCompanyJson('Customer contact'),
);
app.use(
  '/api/company/admin/customer-contacts/:contactId',
  boundedCompanyJson('Customer contact'),
);
app.patch(
  '/api/company/admin/customers/:id',
  boundedCompanyJson('Customer update'),
);
app.use(
  '/api/company/admin/customers/:id/projects',
  boundedCompanyJson('Project'),
);
app.patch('/api/company/admin/projects/:id', boundedCompanyJson('Project'));
app.use(
  '/api/company/admin/customers/:id/quotes',
  boundedCompanyJson('Quote', parseCompanyQuoteJson),
);
app.use(
  '/api/company/admin/quotes/:id/status',
  boundedCompanyJson('Quote review status'),
);
app.use(
  '/api/company/admin/quotes',
  boundedCompanyJson('Quote', parseCompanyQuoteJson),
);
app.patch(
  '/api/company/admin/enquiries/:id',
  boundedCompanyJson('Enquiry update'),
);
app.post(
  '/api/company/admin/notifications/:id/retry',
  boundedCompanyJson('Notification retry'),
);
app.put(
  '/api/company/admin/staff/:id/role',
  boundedCompanyJson('Staff role update'),
);
app.put(
  '/api/company/admin/staff/:id/status',
  boundedCompanyJson('Staff status update'),
);
app.post(
  '/api/company/admin/staff/:id/sessions/revoke',
  boundedCompanyJson('Staff session revocation'),
);
app.post('/api/logout/all', boundedCompanyJson('Session revocation'));
app.use('/api/auth/:mode', boundedCompanyJson('Authentication'));
app.use('/api/profile', boundedCompanyJson('Profile'));
app.post('/api/logout', boundedCompanyJson('Logout'));
app.use('/api/legal/privacy-requests', boundedCompanyJson('Privacy'));
app.use('/api/studio', (req, res, next) => {
  if (!account(req))
    return res.status(401).json({ error: 'Sign in to use Invoice Studio.' });
  next();
});
app.post('/api/pdf', (req, res, next) => {
  if (!account(req))
    return res.status(401).json({ error: 'Sign in to export a PDF.' });
  next();
});
const parseStandardJson = express.json({ limit: '64kb' });
const parseLargeStudioJson = express.json({ limit: '12mb' });
app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (
    req.path === '/api/pdf' ||
    /^\/api\/studio\/businesses\/\d+\/documents(?:\/\d+)?\/?$/.test(req.path)
  )
    return parseLargeStudioJson(req, res, next);
  parseStandardJson(req, res, next);
});
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});
installProfiles(app, db, account);
installLegal(app, db, account);
const companyLifecycle = installCompanyOperations(app, db, account, {
  renderQuoteDraftPdf,
});
shutdownComponents.add(companyLifecycle.close);
if (process.env.COMPANY_OUTBOX_ENABLED === 'true') {
  const mail = smtpSettings(),
    origin = process.env.COMPANY_PUBLIC_ORIGIN;
  if (!mail || !origin)
    throw new Error(
      'Company email delivery requires complete SMTP, sender, recipient and public-origin settings.',
    );
  let publicOrigin;
  try {
    const url = new URL(origin);
    if (
      url.protocol !== 'https:' ||
      url.origin !== origin ||
      url.username ||
      url.password
    )
      throw Error();
    publicOrigin = url.origin;
  } catch {
    throw new Error(
      'COMPANY_PUBLIC_ORIGIN must be an HTTPS origin with no path or credentials.',
    );
  }
  const interval = Number(process.env.COMPANY_OUTBOX_INTERVAL_MS || 60000);
  if (
    !Number.isSafeInteger(interval) ||
    interval < 1000 ||
    interval > 2147483647
  )
    throw new Error('Invalid company outbox interval.');
  const transport = createSmtpTransport();
  const sendQueued = () =>
    trackBackgroundTask(() =>
      deliverCompanyOutbox(db, {
        from: mail.from,
        to: mail.to,
        origin: publicOrigin,
        transport,
      }),
    ).catch((error) => {
      const code =
        typeof error?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(error.code)
          ? error.code
          : 'unknown';
      console.error('Company outbox poll failed:', code);
    });
  const mailTimer = setInterval(sendQueued, interval);
  mailTimer.unref();
  backgroundTimers.add(mailTimer);
  void sendQueued();
}
app.use(
  studioPath,
  (req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': studioPolicy,
    });
    if (!account(req))
      return res.redirect(
        req.path === '/workspace.html' && req.query.page === 'subscription'
          ? '/account/?next=subscription'
          : '/account/?next=invoice',
      );
    next();
  },
  express.static(root + 'public'),
);
app.get('/api/session', (req, res) => {
  const user = account(req);
  res.json(
    user
      ? { username: user.username, ...sessionDetails(user.id) }
      : { username: null, limit: 1 },
  );
});
const attempts = createRateLimiter({ maxKeys: 5000 });
app.post('/api/auth/:mode', async (req, res) => {
  const { mode } = req.params;
  if (!['register', 'login'].includes(mode)) return res.sendStatus(404);
  const releaseAttempt = attempts.reserve(req.ip, {
    limit: 15,
    windowMs: 600_000,
  });
  if (!releaseAttempt)
    return res.status(429).json({ error: 'Try again in a few minutes.' });
  const username =
    typeof req.body?.username === 'string'
      ? req.body.username.trim().toLowerCase()
      : '';
  const password = req.body?.password;
  if (
    !/^[a-z0-9._-]{3,40}$/.test(username) ||
    typeof password !== 'string' ||
    password.length < 10 ||
    password.length > 128
  )
    return res.status(400).json({
      error: 'Use a 3–40 character username and a 10–128 character password.',
    });
  let user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (mode === 'register') {
    if (!registrationLegal.available)
      return res
        .status(503)
        .json({ error: 'Account registration is currently unavailable.' });
    if (
      registrationLegal.required &&
      (req.body?.acceptTerms !== 'yes' ||
        req.body?.termsChecksum !== registrationLegal.checksum)
    )
      return res.status(400).json({
        error: 'Review and accept the current Terms of Use and Service.',
      });
    if (user)
      return res
        .status(409)
        .json({ error: 'That username is already in use.' });
    const salt = randomBytes(16).toString('hex');
    const key = await hashPassword(password, salt, 32);
    if (!key) {
      releaseAttempt();
      return res.set('Retry-After', '1').status(503).json({
        error: 'Authentication is temporarily busy. Try again shortly.',
      });
    }
    const result = transact(db, () => {
      const inserted = db
        .prepare(
          'INSERT OR IGNORE INTO users(username,salt,hash) VALUES(?,?,?)',
        )
        .run(username, salt, key.toString('hex'));
      if (inserted.changes && registrationLegal.required)
        recordAcceptance(db, inserted.lastInsertRowid, 'registration-checkbox');
      return inserted;
    });
    if (!result.changes)
      return res
        .status(409)
        .json({ error: 'That username is already in use.' });
    user = { id: result.lastInsertRowid };
  } else {
    const verification = await verifyAccountPassword(
      user,
      password,
      hashPassword,
    );
    if (verification === 'busy') {
      releaseAttempt();
      return res.set('Retry-After', '1').status(503).json({
        error: 'Authentication is temporarily busy. Try again shortly.',
      });
    }
    if (verification !== 'verified')
      return res
        .status(401)
        .json({ error: 'Check your username and password.' });
  }
  const token = randomBytes(32).toString('hex');
  const maxAge = 30 * 86400000,
    issuedAt = Date.now();
  const activeUser = createAccountSession(db, {
    userId: user.id,
    tokenDigest: digest(token),
    previousTokenDigest: session(req),
    issuedAt,
    maxAge,
  });
  if (!activeUser)
    return res.status(401).json({ error: 'Check your username and password.' });
  res
    .cookie('tb_session', token, { ...cookie, maxAge })
    .json({ username: activeUser.username, ...sessionDetails(activeUser.id) });
});
app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(session(req));
  res.clearCookie('tb_session', cookie).json({ username: null, limit: 1 });
});
app.post('/api/logout/all', (req, res) => {
  const user = account(req);
  if (!user) return res.status(401).json({ error: 'Sign in required.' });
  const revokedSessions = db
    .prepare('DELETE FROM sessions WHERE uid=?')
    .run(user.id).changes;
  res
    .clearCookie('tb_session', cookie)
    .json({ username: null, limit: 1, revokedSessions });
});

const css = readFileSync(root + 'public/paper.css', 'utf8');
const mark =
  'data:image/png;base64,' +
  readFileSync(root + 'public/titanbyte.png').toString('base64');
const installedChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const chromiumPath =
  process.env.CHROMIUM_PATH ||
  (process.platform === 'win32' && existsSync(installedChrome)
    ? installedChrome
    : undefined);
let browserPromise;
let active = 0;
function browser() {
  return (browserPromise ??= chromium
    .launch({ executablePath: chromiumPath })
    .then((instance) => {
      instance.on('disconnected', () => {
        browserPromise = undefined;
      });
      return instance;
    })
    .catch((error) => {
      browserPromise = undefined;
      throw error;
    }));
}
async function exportPdf(
  uid,
  doc,
  res,
  purpose = 'editor export',
  feature = null,
  html = null,
) {
  const credit = allowance(db, uid);
  if (feature) requireFeature(credit.plan, feature);
  if (!credit.remaining)
    throw new WorkspaceError(
      429,
      'Export credits used. Daily credits refresh at midnight South African time.',
    );
  if (active >= 3)
    return res
      .status(503)
      .json({ error: 'The export queue is busy. Try again in a moment.' });
  const branded = !credit.plan.features.includes('watermarkRemoval');
  active++;
  let page;
  try {
    page = await (
      await browser()
    ).newPage({
      javaScriptEnabled: false,
      viewport: { width: 794, height: 1123 },
    });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.type + ' ' + doc.number)}</title><style>${css}</style></head><body class="print">${html || renderDocument(doc)}</body></html>`,
      { timeout: 15000 },
    );
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      tagged: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;padding:0 12mm 3mm;display:flex;align-items:center;justify-content:space-between;font:10px Arial;color:#35383f">${branded ? watermark(mark) : '<span></span>'}<span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      margin: { top: '10mm', bottom: '18mm', left: '0', right: '0' },
      timeout: 20000,
    });
    const remaining = transact(db, () => {
      const updated = subscription(db, uid);
      if (feature) requireFeature(updated, feature);
      if (branded === updated.features.includes('watermarkRemoval'))
        throw new WorkspaceError(
          409,
          'Your subscription changed. Retry the export.',
        );
      return spendCredit(db, uid, purpose);
    });
    const name = (doc.number || doc.type)
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .slice(0, 90);
    res
      .set({
        'X-Credits-Remaining': String(remaining),
        'X-Daily-Credits': String(allowance(db, uid).daily),
        'X-Monthly-Credits': String(allowance(db, uid).monthly),
      })
      .attachment(name + '.pdf')
      .type('application/pdf')
      .send(pdf);
  } catch (error) {
    if (error instanceof WorkspaceError) throw error;
    console.error(
      JSON.stringify({
        event: 'invoice.pdf.failed',
        requestId: res.getHeader('X-Request-Id'),
      }),
    );
    res.status(500).json({
      error: 'The PDF could not be generated. No credit was charged.',
    });
  } finally {
    active--;
    await page?.close().catch(() => {});
  }
}
async function renderQuoteDraftPdf(quote) {
  if (active >= 3)
    throw Object.assign(Error('PDF queue is busy.'), { status: 503 });
  active++;
  let page;
  try {
    page = await (
      await browser()
    ).newPage({
      javaScriptEnabled: false,
      viewport: { width: 794, height: 1123 },
    });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(renderCompanyQuoteDraftHtml(quote), {
      timeout: 15000,
    });
    return await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
      timeout: 20000,
    });
  } finally {
    active--;
    await page?.close().catch(() => {});
  }
}
app.post('/api/pdf', async (req, res) => {
  const user = account(req);
  if (!user) return res.status(401).json({ error: 'Sign in to export a PDF.' });
  const doc = normalize(req.body);
  if (doc.vat && doc.currency === 'ZAR' && !/^\d{10}$/.test(doc.vatId))
    return res.status(400).json({
      error:
        'Enter your 10-digit VAT registration number before exporting a ZAR document with VAT.',
    });
  if (!doc.blocks.some((b) => b.kind === 'items') || !doc.items.length)
    return res.status(400).json({ error: 'Add a line item before exporting.' });
  return exportPdf(user.id, doc, res);
});
const tick = installWorkspace(
  app,
  db,
  account,
  (uid, doc, res, purpose, feature) =>
    exportPdf(uid, doc, res, purpose, feature, doc.html),
);
const cadence = Number(process.env.STUDIO_JOB_INTERVAL_MS || 60000);
if (
  !Number.isSafeInteger(cadence) ||
  cadence < 0 ||
  (cadence && cadence < 1000) ||
  cadence > 2_147_483_647
)
  throw Error('Invalid studio scheduler interval.');
if (cadence) {
  const runScheduledWork = () =>
    trackBackgroundTask(async () => {
      purgeExpiredSessions(db);
      await tick();
    }).catch(() =>
      console.error('Invoice Studio scheduled processing failed.'),
    );
  const timer = setInterval(runScheduledWork, cadence);
  timer.unref();
  backgroundTimers.add(timer);
  void runScheduledWork();
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof WorkspaceError)
    return res.status(error.status).json({ error: error.message });
  if (error.status !== 400 && error.status !== 413)
    console.error(
      JSON.stringify({ event: 'http.error', requestId: req.requestId }),
    );
  res
    .status(error.status === 413 ? 413 : error.status === 400 ? 400 : 500)
    .json({
      error:
        error.status === 413
          ? 'This document is too large. Reduce the image sizes.'
          : error.status === 400
            ? 'Invalid request.'
            : 'The server could not finish the request.',
    });
});
app.use(
  express.static(site, {
    etag: false,
    lastModified: false,
    setHeaders(res) {
      const headers = {
        'Cache-Control': 'no-store',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        'X-Frame-Options': 'DENY',
      };
      if (!res.hasHeader('Content-Security-Policy'))
        headers['Content-Security-Policy'] = staticSitePolicy;
      res.set(headers);
    },
  }),
);
app.use((req, res) => {
  if (req.method === 'GET' || req.method === 'HEAD')
    return res.status(404).sendFile(site + '404.html');
  res.sendStatus(404);
});
const shutdownGraceMs = Number(process.env.SHUTDOWN_GRACE_MS || 30000);
if (
  !Number.isSafeInteger(shutdownGraceMs) ||
  shutdownGraceMs < 1000 ||
  shutdownGraceMs > 300000
)
  throw new Error('Invalid shutdown grace period.');
const server = app.listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log('TitanByte is listening on port ' + port);
  let shutdownStarted = false;
  const shutdown = (signal) => {
    if (shutdownStarted) {
      server.closeAllConnections?.();
      process.exit(1);
    }
    shutdownStarted = true;
    console.log(`Received ${signal}; draining requests and background work.`);
    void drainServer({
      server,
      timers: backgroundTimers,
      backgroundTasks,
      stopComponents: shutdownComponents,
      closeDatabase: () => db.close(),
      graceMs: shutdownGraceMs,
    })
      .then((drained) => {
        if (!drained) {
          console.error('Shutdown grace period expired.');
          process.exit(1);
        }
        console.log('Shutdown complete.');
      })
      .catch(() => {
        console.error('Graceful shutdown failed.');
        server.closeAllConnections?.();
        process.exit(1);
      });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
});
