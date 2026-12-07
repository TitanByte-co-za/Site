import test from 'node:test';
import assert from 'node:assert/strict';
import { backup, DatabaseSync } from 'node:sqlite';
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import {
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { scryptSync } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { fileURLToPath } from 'node:url';
import {
  currencyFractionDigits,
  decimalStringFromMinorUnits,
  formatMinorCurrency,
  isSupportedCurrency,
} from '../site/assets/currency.mjs';
import {
  plans,
  today,
  addDays,
  addMonths,
  allowance,
  transact,
  spendCredit,
} from './plans.mjs';
import { recurringBatch, reminderBatch, deliver } from './automation.mjs';
import { csv, xlsx } from './reports.mjs';
import { totals, normalize } from './public/document.mjs';
import { assignCompanyRole } from './company-operations.mjs';

test('quote currency formatting uses exact currency minor-unit scales', () => {
  assert.equal(isSupportedCurrency('JPY'), true);
  assert.equal(isSupportedCurrency('ZZZ'), false);
  assert.equal(currencyFractionDigits('JPY'), 0);
  assert.equal(currencyFractionDigits('ZAR'), 2);
  assert.equal(currencyFractionDigits('KWD'), 3);
  assert.equal(decimalStringFromMinorUnits(250, 'JPY'), '250');
  assert.equal(decimalStringFromMinorUnits(25000, 'ZAR'), '250.00');
  assert.equal(decimalStringFromMinorUnits(1234, 'KWD'), '1.234');
  assert.equal(
    decimalStringFromMinorUnits(9_007_199_254_740_993n, 'ZAR'),
    '90071992547409.93',
  );
  assert.match(formatMinorCurrency(402500, 'JPY'), /JP¥\s*402\s*500/);
  assert.match(formatMinorCurrency(1234, 'KWD'), /1,234/);
  assert.equal(formatMinorCurrency(402500, 'ZZZ'), 'Currency unavailable');
});
import { purgeExpiredSessions } from './session-maintenance.mjs';
import { migrate } from './migrate.mjs';
import {
  smtpSettings,
  createSmtpTransport,
  createMockMailTransport,
  renderEnquiryNotification,
  deliverCompanyOutbox,
} from './company-mail.mjs';
import { renderCompanyQuoteDraftHtml } from './company-quote-pdf.mjs';
import { createDatabaseBackup } from './backup-db.mjs';
import { blank as blankSignature } from './signature/public/model.mjs';
import { signatureAllowance } from './bundles.mjs';
import {
  createAccountSession,
  verifyAccountPassword,
} from './account-auth.mjs';

test('HTTP APIs expose unique request correlation IDs', async (t) => {
  const ctx = await start(t);
  const first = await ctx.call('/api/session?probe=private');
  const second = await ctx.call('/api/session');
  assert.match(first.headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
  assert.match(second.headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
  assert.notEqual(
    first.headers.get('x-request-id'),
    second.headers.get('x-request-id'),
  );
});

test('account authentication rate limit allows 15 requests per source window', async (t) => {
  const ctx = await start(t);
  for (let attempt = 0; attempt < 15; attempt++)
    assert.equal(
      (
        await ctx.call('/api/auth/login', {
          body: { username: 'x', password: 'not-a-valid-password' },
        })
      ).status,
      400,
    );
  assert.equal(
    (
      await ctx.call('/api/auth/login', {
        body: { username: 'x', password: 'not-a-valid-password' },
      })
    ).status,
    429,
  );
});

test('authentication and profile JSON bodies are bounded before the shared parser', async (t) => {
  const ctx = await start(t);
  const oversizedLogin = await ctx.call('/api/auth/login', {
    body: {
      username: 'bounded-user',
      password: 'valid-password',
      extra: 'x'.repeat(9 * 1024),
    },
  });
  assert.equal(oversizedLogin.status, 413);
  assert.equal(
    oversizedLogin.data.error,
    'Authentication request is too large.',
  );
  const oversizedLogout = await ctx.call('/api/logout', {
    body: { extra: 'x'.repeat(9 * 1024) },
  });
  assert.equal(oversizedLogout.status, 413);
  assert.equal(oversizedLogout.data.error, 'Logout request is too large.');

  const oversizedProfile = await ctx.call('/api/profile', {
    method: 'PUT',
    body: { name: 'Synthetic', extra: 'x'.repeat(9 * 1024) },
  });
  assert.equal(oversizedProfile.status, 413);
  assert.equal(oversizedProfile.data.error, 'Profile request is too large.');

  for (let attempt = 0; attempt < 15; attempt++)
    assert.equal(
      (
        await ctx.call('/api/auth/login', {
          body: { username: 'x', password: 'not-a-valid-password' },
        })
      ).status,
      400,
    );
  assert.equal(
    (
      await ctx.call('/api/auth/login', {
        body: { username: 'x', password: 'not-a-valid-password' },
      })
    ).status,
    429,
  );
});

test('protected Invoice Studio and PDF routes authenticate before JSON parsing', async (t) => {
  const ctx = await start(t);
  const workspace = await ctx.call('/api/studio/privacy', { rawBody: '{' });
  assert.equal(workspace.status, 401);
  assert.equal(workspace.data.error, 'Sign in to use Invoice Studio.');
  const pdf = await ctx.call('/api/pdf', { rawBody: '{' });
  assert.equal(pdf.status, 401);
  assert.equal(pdf.data.error, 'Sign in to export a PDF.');
});

test('ordinary JSON routes use a 64 KB limit while document exports retain a larger parser', async (t) => {
  const ctx = await start(t);
  const oversized = await ctx.call('/api/not-a-route', {
    body: { extra: 'x'.repeat(65 * 1024) },
  });
  assert.equal(oversized.status, 413);
});

test('account can revoke every active session without affecting another account', async (t) => {
  const ctx = await start(t),
    user = await ctx.user('logout-all-owner'),
    other = await ctx.user('logout-all-other');
  const secondLogin = await ctx.call('/api/auth/login', {
    body: { username: user.username, password: login.password },
  });
  assert.equal(secondLogin.status, 200);
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM sessions WHERE uid=?').get(user.id)
      .n,
    2,
  );
  assert.equal(
    (
      await ctx.call('/api/logout/all', {
        body: {},
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await ctx.call('/api/logout/all', {
        cookie: user.cookie,
        body: {},
        headers: { 'Sec-Fetch-Site': 'cross-site' },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call('/api/logout/all', {
        cookie: user.cookie,
        body: { extra: 'x'.repeat(9 * 1024) },
      })
    ).status,
    413,
  );
  const result = await ctx.call('/api/logout/all', {
    cookie: user.cookie,
    body: {},
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.revokedSessions, 2);
  assert.match(result.headers.get('set-cookie'), /tb_session=/);
  assert.match(result.headers.get('set-cookie'), /expires=/i);
  assert.equal(
    (await ctx.call('/api/session', { cookie: user.cookie })).data.username,
    null,
  );
  assert.equal(
    (await ctx.call('/api/session', { cookie: secondLogin.cookie })).data
      .username,
    null,
  );
  assert.equal(
    (await ctx.call('/api/session', { cookie: other.cookie })).data.username,
    other.username,
  );
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM sessions WHERE uid=?').get(user.id)
      .n,
    0,
  );
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM sessions WHERE uid=?').get(other.id)
      .n,
    1,
  );
  const renewedLogin = await ctx.call('/api/auth/login', {
    body: { username: user.username, password: login.password },
  });
  assert.equal(renewedLogin.status, 200);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' &&
      existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
        ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
        : undefined),
  });
  try {
    const page = await browser.newPage();
    await page.context().addCookies([
      {
        name: 'tb_session',
        value: renewedLogin.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    await page.goto(ctx.origin + '/account/');
    await page.locator('#profile-panel').waitFor({ state: 'visible' });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Sign out everywhere' }).click();
    await page.locator('#site-auth').waitFor({ state: 'visible' });
    assert.equal(
      (await ctx.call('/api/session', { cookie: renewedLogin.cookie })).data
        .username,
      null,
    );
    assert.equal(
      (await ctx.call('/api/session', { cookie: other.cookie })).data.username,
      other.username,
    );
  } finally {
    await browser.close();
  }
});

test('expired account sessions are deleted at their deadline using the expiry index', async (t) => {
  const ctx = await start(t);
  const user = await ctx.user('session-maintenance');
  const now = 2_000;
  const insert = ctx.db.prepare(
    'INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)',
  );
  insert.run('a'.repeat(64), user.id, now - 1);
  insert.run('b'.repeat(64), user.id, now);
  insert.run('c'.repeat(64), user.id, now + 1);

  assert.equal(purgeExpiredSessions(ctx.db, now), 2);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM sessions').get().n, 2);
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM sessions WHERE token=?')
      .get('c'.repeat(64)).n,
    1,
  );
  assert.ok(
    ctx.db
      .prepare('PRAGMA index_list(sessions)')
      .all()
      .some((index) => index.name === 'sessions_expiry'),
  );
  assert.throws(() => purgeExpiredSessions(ctx.db, -1), RangeError);
});

test('scheduled maintenance removes expired sessions and preserves active sessions', async (t) => {
  const ctx = await start(t, { worker: true });
  const user = await ctx.user('session-maintenance-worker');
  const now = Date.now();
  const insert = ctx.db.prepare(
    'INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)',
  );
  const expiredBefore = 'd'.repeat(64);
  const expiredAtBoundary = 'e'.repeat(64);
  const stillActive = 'f'.repeat(64);
  insert.run(expiredBefore, user.id, now - 1);
  insert.run(expiredAtBoundary, user.id, now);
  insert.run(stillActive, user.id, now + 60_000);

  for (let attempt = 0; attempt < 40; attempt++) {
    const remaining = ctx.db
      .prepare('SELECT COUNT(*) n FROM sessions WHERE token IN (?,?)')
      .get(expiredBefore, expiredAtBoundary).n;
    if (!remaining) break;
    await delay(100);
  }
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM sessions WHERE token IN (?,?)')
      .get(expiredBefore, expiredAtBoundary).n,
    0,
  );
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM sessions WHERE token=?')
      .get(stillActive).n,
    1,
  );
});

test('Signature export rate limit allows 18 requests per account window', async (t) => {
  const ctx = await start(t);
  const user = await ctx.user('signature-rate-limit');
  for (let attempt = 0; attempt < 18; attempt++)
    assert.equal(
      (
        await ctx.call('/tools/email-signature-studio/api/official-html', {
          cookie: user.cookie,
          body: {},
        })
      ).status,
      400,
    );
  assert.equal(
    (
      await ctx.call('/tools/email-signature-studio/api/official-html', {
        cookie: user.cookie,
        body: {},
      })
    ).status,
    429,
  );
});

test('internal quote PDF template escapes content and clearly labels an unapproved draft', () => {
  const html = renderCompanyQuoteDraftHtml({
    reference: 'DRAFT-TB-20261202-ABCD1234',
    title: '<script>offer()</script>',
    customer_name: '<img src=x onerror=alert(1)>',
    customer_business: 'Example Co',
    currency: null,
    vat_rate_bps: 1500,
    discount_cents: 25000,
    subtotal_cents: 425000,
    vat_cents: 60000,
    total_cents: 460000,
    expires_on: null,
    created_at: '2026-12-02T00:00:00.000Z',
    lines: [
      {
        description: '<svg onload=alert(1)>',
        quantity_milli: 1500,
        unit_price_cents: 250000,
      },
    ],
  });
  assert.match(html, /INTERNAL DRAFT · NOT AN OFFER/);
  assert.match(html, /must not be sent to a customer/);
  assert.match(html, /Draft discount/);
  assert.match(html, /250\.00 \(currency unset\)/);
  assert.match(html, /VAT calculation base/);
  assert.match(html, /4000\.00 \(currency unset\)/);
  assert.match(html, /&lt;script&gt;offer\(\)&lt;\/script&gt;/);
  assert.match(html, /&lt;svg onload=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<script>|<img|<svg/);
  assert.match(html, /currency unset/);
});

test('internal quote PDF uses the selected currency minor-unit exponent', () => {
  for (const [currency, amount, display] of [
    ['JPY', 250, 'JPY 250'],
    ['ZAR', 25000, 'ZAR 250.00'],
    ['KWD', 1234, 'KWD 1.234'],
  ]) {
    const html = renderCompanyQuoteDraftHtml({
      reference: 'DRAFT-TB-20261202-CURRENCY',
      title: 'Currency scale check',
      customer_name: 'Synthetic Customer',
      customer_business: null,
      currency,
      vat_rate_bps: null,
      discount_cents: null,
      subtotal_cents: amount,
      vat_cents: null,
      total_cents: amount,
      expires_on: null,
      created_at: '2026-12-02T00:00:00.000Z',
      lines: [
        {
          description: 'Test line',
          quantity_milli: 1000,
          unit_price_cents: amount,
        },
      ],
    });
    assert.ok(html.includes(display), `${currency} should display ${display}`);
  }
});

test('company mail outbox migration preserves queued rows and enables delivery state tracking', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE company_enquiries(id INTEGER PRIMARY KEY);
      INSERT INTO company_enquiries VALUES(7);
      CREATE TABLE company_notification_outbox(id INTEGER PRIMARY KEY,enquiry_id INTEGER NOT NULL REFERENCES company_enquiries(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('staff_enquiry_alert')),status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),created_at TEXT NOT NULL,UNIQUE(enquiry_id,kind));
      INSERT INTO company_notification_outbox VALUES(9,7,'staff_enquiry_alert','pending','2026-12-02T00:00:00.000Z');`);
    db.exec(
      readFileSync(
        new URL('./migrations/012-company-mail-outbox.sql', import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(
      {
        ...db
          .prepare(
            'SELECT id,enquiry_id,kind,status,attempts,created_at,updated_at FROM company_notification_outbox',
          )
          .get(),
      },
      {
        id: 9,
        enquiry_id: 7,
        kind: 'staff_enquiry_alert',
        status: 'pending',
        attempts: 0,
        created_at: '2026-12-02T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
    );
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
});

test('privacy request workflow is authenticated, account-scoped and deduplicates pending categories', async (t) => {
  const ctx = await start(t);
  assert.equal((await ctx.call('/api/legal/privacy-requests')).status, 401);
  const oversizedAnonymous = await ctx.call('/api/legal/privacy-requests', {
    body: { category: 'access', extra: 'x'.repeat(9 * 1024) },
  });
  assert.equal(oversizedAnonymous.status, 413);
  assert.equal(oversizedAnonymous.data.error, 'Privacy request is too large.');
  const first = await ctx.user('privacy-request-owner');
  const other = await ctx.user('privacy-request-other');
  assert.equal(
    (
      await ctx.call('/api/legal/privacy-requests', {
        cookie: first.cookie,
        body: { category: 'invented' },
      })
    ).status,
    400,
  );
  const submitted = await ctx.call('/api/legal/privacy-requests', {
    cookie: first.cookie,
    body: { category: 'access' },
  });
  assert.equal(submitted.status, 201);
  const duplicate = await ctx.call('/api/legal/privacy-requests', {
    cookie: first.cookie,
    body: { category: 'access' },
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.id, submitted.data.id);
  const ownerList = await ctx.call('/api/legal/privacy-requests', {
    cookie: first.cookie,
  });
  assert.equal(ownerList.data.requests.length, 1);
  assert.equal(ownerList.data.requests[0].category, 'access');
  assert.equal(ownerList.data.requests[0].stage, 'pending');
  const otherList = await ctx.call('/api/legal/privacy-requests', {
    cookie: other.cookie,
  });
  assert.equal(otherList.data.requests.length, 0);
});

test('company API rejects cross-site PATCH mutations before route handling', async (t) => {
  const ctx = await start(t);
  const admin = await ctx.user('patch-origin-admin');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'admin',?)",
    )
    .run(admin.id, new Date().toISOString());
  const response = await ctx.call('/api/company/admin/projects/1', {
    cookie: admin.cookie,
    method: 'PATCH',
    body: { status: 'active' },
    headers: {
      Origin: 'https://attacker.example',
      'Sec-Fetch-Site': 'cross-site',
    },
  });
  assert.equal(response.status, 403);
  assert.match(response.data.error, /site origin/i);
  const sameOrigin = await ctx.call('/api/company/admin/projects/1', {
    cookie: admin.cookie,
    method: 'PATCH',
    body: { status: 'active' },
    headers: { Origin: ctx.origin, 'Sec-Fetch-Site': 'same-origin' },
  });
  assert.equal(sameOrigin.status, 404);
  assert.match(sameOrigin.data.error, /project not found/i);
});

test('staff alert outbox retry is role-gated, audited, and acknowledges uncertain delivery', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  const admin = await ctx.user('outbox-retry-admin'),
    sales = await ctx.user('outbox-retry-sales');
  const now = new Date().toISOString();
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'admin',?)",
    )
    .run(admin.id, now);
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(sales.id, now);
  const submitted = await ctx.call('/api/company/enquiries', {
    body: {
      name: 'Synthetic Outbox Contact',
      email: 'outbox@example.test',
      service: 'Web Development',
      goal: 'Build something new',
      privacyAcknowledged: true,
      privacyNoticeVersion: 'test-notice-1',
    },
  });
  assert.equal(submitted.status, 201);
  const outboxId = ctx.db
    .prepare('SELECT id FROM company_notification_outbox WHERE enquiry_id=?')
    .get(submitted.data.id).id;
  const path = '/api/company/admin/notifications/' + outboxId + '/retry';
  const oversizedRetry = await ctx.call(path, {
    cookie: admin.cookie,
    body: { acknowledgeDuplicateRisk: 'x'.repeat(16 * 1024) },
  });
  assert.equal(oversizedRetry.status, 413);
  assert.equal(
    oversizedRetry.data.error,
    'Notification retry request is too large.',
  );
  assert.equal((await ctx.call(path, { body: {} })).status, 401);
  assert.equal(
    (await ctx.call(path, { cookie: sales.cookie, body: {} })).status,
    403,
  );
  assert.equal(
    (await ctx.call(path, { cookie: admin.cookie, body: { unexpected: true } }))
      .status,
    400,
  );

  ctx.db
    .prepare(
      "UPDATE company_notification_outbox SET status='failed',attempts=1,last_error_category='recipient_rejected' WHERE id=?",
    )
    .run(outboxId);
  const crossSite = await ctx.call(path, {
    cookie: admin.cookie,
    body: {},
    headers: {
      Origin: 'https://attacker.example',
      'Sec-Fetch-Site': 'cross-site',
    },
  });
  assert.equal(crossSite.status, 403);
  assert.equal(
    ctx.db
      .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
      .get(outboxId).status,
    'failed',
  );
  const retried = await ctx.call(path, { cookie: admin.cookie, body: {} });
  assert.equal(retried.status, 202);
  assert.deepEqual(retried.data, {
    id: outboxId,
    status: 'pending',
    queueOnly: true,
    duplicateRiskAccepted: false,
  });
  assert.deepEqual(
    {
      ...ctx.db
        .prepare(
          'SELECT status,attempts,last_error_category FROM company_notification_outbox WHERE id=?',
        )
        .get(outboxId),
    },
    { status: 'pending', attempts: 1, last_error_category: null },
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid=? AND action='notification.retry_queued' AND entity_id=?",
      )
      .get(admin.id, outboxId).n,
    1,
  );
  assert.equal(
    (await ctx.call(path, { cookie: admin.cookie, body: {} })).status,
    409,
  );

  ctx.db
    .prepare(
      "UPDATE company_notification_outbox SET status='uncertain',last_error_category='transport' WHERE id=?",
    )
    .run(outboxId);
  const unacknowledged = await ctx.call(path, {
    cookie: admin.cookie,
    body: {},
  });
  assert.equal(unacknowledged.status, 409);
  assert.match(unacknowledged.data.error, /possible duplicate/i);
  assert.equal(
    ctx.db
      .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
      .get(outboxId).status,
    'uncertain',
  );
  const competing = await Promise.all([
    ctx.call(path, {
      cookie: admin.cookie,
      body: { acknowledgePossibleDuplicate: true },
    }),
    ctx.call(path, {
      cookie: admin.cookie,
      body: { acknowledgePossibleDuplicate: true },
    }),
  ]);
  assert.deepEqual(competing.map((result) => result.status).sort(), [202, 409]);
  assert.equal(
    competing.find((result) => result.status === 202).data
      .duplicateRiskAccepted,
    true,
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid=? AND action='notification.uncertain_retry_acknowledged' AND entity_id=?",
      )
      .get(admin.id, outboxId).n,
    1,
  );
  assert.equal(
    ctx.db
      .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
      .get(outboxId).status,
    'pending',
  );

  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const context = await browser.newContext();
    await context.addCookies([
      {
        name: 'tb_session',
        value: admin.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    const page = await context.newPage();
    ctx.db
      .prepare(
        "UPDATE company_notification_outbox SET status='failed',last_error_category='recipient_rejected' WHERE id=?",
      )
      .run(outboxId);
    await page.goto(ctx.origin + '/admin/');
    const failedRetry = page.getByRole('button', { name: 'Queue retry' });
    await failedRetry.waitFor();
    await failedRetry.click();
    await page
      .locator('[data-notification-retry]')
      .waitFor({ state: 'detached' });
    assert.equal(
      ctx.db
        .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
        .get(outboxId).status,
      'pending',
    );

    ctx.db
      .prepare(
        "UPDATE company_notification_outbox SET status='uncertain',last_error_category='transport' WHERE id=?",
      )
      .run(outboxId);
    await page.reload();
    const uncertainRetry = page.getByRole('button', {
      name: 'Review and queue retry',
    });
    await uncertainRetry.waitFor();
    let warning = '';
    page.once('dialog', async (dialog) => {
      warning = dialog.message();
      await dialog.accept();
    });
    await uncertainRetry.click();
    await page
      .locator('[data-notification-retry]')
      .waitFor({ state: 'detached' });
    assert.match(
      warning,
      /may (?:already )?have reached the recipient.*duplicate/i,
    );
    assert.equal(
      ctx.db
        .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
        .get(outboxId).status,
      'pending',
    );

    const salesContext = await browser.newContext();
    await salesContext.addCookies([
      {
        name: 'tb_session',
        value: sales.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    const salesPage = await salesContext.newPage();
    await salesPage.goto(ctx.origin + '/admin/');
    await salesPage.locator('#admin-summary li').first().waitFor();
    assert.equal(
      await salesPage.locator('[data-notification-retry]').count(),
      0,
    );
    await salesContext.close();
  } finally {
    await browser.close();
  }
});

test('staff account suspension revokes sessions, is audited and protects the last active super administrator', async (t) => {
  const ctx = await start(t);
  const admin = await ctx.user('suspension-admin'),
    superUser = await ctx.user('suspension-super'),
    staff = await ctx.user('suspension-staff'),
    customer = await ctx.user('suspension-customer');
  const now = new Date().toISOString();
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'admin',?)",
    )
    .run(admin.id, now);
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
    )
    .run(superUser.id, now);
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(staff.id, now);
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + staff.id + '/status', {
        cookie: staff.cookie,
        method: 'PUT',
        body: { status: 'suspended' },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + staff.id + '/status', {
        cookie: admin.cookie,
        method: 'PUT',
        body: { status: 'paused' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + customer.id + '/status', {
        cookie: admin.cookie,
        method: 'PUT',
        body: { status: 'suspended' },
      })
    ).status,
    404,
  );
  assert.equal(
    (await ctx.call('/api/session', { cookie: customer.cookie })).data.username,
    customer.username,
  );
  const oversizedStaffStatus = await ctx.call(
    '/api/company/admin/staff/' + staff.id + '/status',
    {
      cookie: admin.cookie,
      method: 'PUT',
      body: { status: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedStaffStatus.status, 413);
  assert.equal(
    oversizedStaffStatus.data.error,
    'Staff status update request is too large.',
  );
  const suspended = await ctx.call(
    '/api/company/admin/staff/' + staff.id + '/status',
    { cookie: admin.cookie, method: 'PUT', body: { status: 'suspended' } },
  );
  assert.equal(suspended.status, 200);
  assert.equal(suspended.data.revokedSessions, 1);
  const suspensionMetadata = ctx.db
    .prepare('SELECT disabled_at,disabled_by FROM users WHERE id=?')
    .get(staff.id);
  assert.ok(suspensionMetadata.disabled_at);
  assert.equal(suspensionMetadata.disabled_by, admin.id);
  assert.equal(
    (await ctx.call('/api/session', { cookie: staff.cookie })).data.username,
    null,
  );
  assert.equal(
    (
      await ctx.call('/api/auth/login', {
        body: { username: staff.username, password: login.password },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff', { cookie: admin.cookie })
    ).data.staff.find((member) => member.id === staff.id).status,
    'suspended',
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + superUser.id + '/status', {
        cookie: admin.cookie,
        method: 'PUT',
        body: { status: 'suspended' },
      })
    ).status,
    409,
  );
  const reactivated = await ctx.call(
    '/api/company/admin/staff/' + staff.id + '/status',
    { cookie: admin.cookie, method: 'PUT', body: { status: 'active' } },
  );
  assert.equal(reactivated.status, 200);
  assert.deepEqual(
    {
      ...ctx.db
        .prepare('SELECT disabled_at,disabled_by FROM users WHERE id=?')
        .get(staff.id),
    },
    { disabled_at: null, disabled_by: null },
  );
  assert.equal(
    (
      await ctx.call('/api/auth/login', {
        body: { username: staff.username, password: login.password },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + staff.id + '/status', {
        cookie: admin.cookie,
        method: 'PUT',
        body: { status: 'active' },
      })
    ).data.changed,
    false,
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE entity_id=? AND action IN ('staff.suspended','staff.reactivated')",
      )
      .get(staff.id).n,
    2,
  );
});

test('login rechecks suspension before creating a session after password verification', async (t) => {
  const ctx = await start(t),
    admin = await ctx.user('suspension-race-admin'),
    staff = await ctx.user('suspension-race-staff');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'admin',?)",
    )
    .run(admin.id, new Date().toISOString());
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(staff.id, new Date().toISOString());

  const passwordRow = ctx.db
    .prepare('SELECT * FROM users WHERE id=?')
    .get(staff.id);
  let hashStarted, releaseHash;
  const hashStartedPromise = new Promise((resolve) => {
    hashStarted = resolve;
  });
  const hashGate = new Promise((resolve) => {
    releaseHash = resolve;
  });
  const verification = verifyAccountPassword(
    passwordRow,
    login.password,
    async (password, salt, length) => {
      hashStarted();
      await hashGate;
      return scryptSync(password, salt, length);
    },
  );
  await hashStartedPromise;
  const suspended = await ctx.call(
    '/api/company/admin/staff/' + staff.id + '/status',
    { cookie: admin.cookie, method: 'PUT', body: { status: 'suspended' } },
  );
  assert.equal(suspended.status, 200);
  releaseHash();
  assert.equal(await verification, 'verified');
  assert.equal(
    createAccountSession(ctx.db, {
      userId: staff.id,
      tokenDigest: 'race-test-token-digest',
      previousTokenDigest: '',
      issuedAt: Date.now(),
      maxAge: 30 * 86400000,
    }),
    null,
  );
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM sessions WHERE uid=?').get(staff.id)
      .n,
    0,
  );

  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + staff.id + '/status', {
        cookie: admin.cookie,
        method: 'PUT',
        body: { status: 'active' },
      })
    ).status,
    200,
  );
  assert.equal(
    (await ctx.call('/api/session', { cookie: staff.cookie })).data.username,
    null,
  );
});

const day = today();
const body = {
  document: {
    type: 'Invoice',
    issued: day,
    due: day,
    to: 'Client',
    items: [{ description: 'Consulting', quantity: 1, price: 100 }],
    blocks: [{ kind: 'parties' }, { kind: 'items' }],
  },
  issue: true,
};
const login = { username: 'legacy-user', password: 'stable-password-1' };

test('public legal pages disclose draft status and unverified supplier particulars', async (t) => {
  const ctx = await start(t);
  for (const path of [
    '/legal/',
    '/legal/privacy/',
    '/legal/terms/',
    '/legal/cookies/',
    '/legal/accessibility/',
    '/security/',
  ]) {
    const response = await fetch(ctx.origin + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('x-frame-options'), 'DENY', path);
    assert.match(
      response.headers.get('content-security-policy'),
      /frame-ancestors 'none'/,
      path,
    );
    assert.equal(
      response.headers.get('permissions-policy'),
      'camera=(), microphone=(), geolocation=()',
      path,
    );
    assert.match(await response.text(), /Draft for review\./, path);
  }
  const terms = await fetch(ctx.origin + '/legal/terms/').then((response) =>
    response.text(),
  );
  assert.match(
    terms,
    /Verified supplier particulars are not included in this draft/,
  );
  const security = await fetch(ctx.origin + '/security/')
    .then((response) => response.text())
    .then((html) => html.replace(/\s+/g, ' '));
  assert.match(security, /dedicated secure evidence channel has not/);
  assert.match(security, /operational owner and deployed response procedure/);
  assert.match(security, /qualified legal reviewer/);
  assert.match(security, /policy owner, approval date and review schedule/);
  assert.doesNotMatch(security, /TitanByte accepts good-faith reports/);
});

test('public routes load without static content security policy violations', async (t) => {
  const ctx = await start(t);
  const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../site');
  const htmlFiles = [];
  function collectHtml(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) collectHtml(path);
      else if (entry.isFile() && extname(path).toLowerCase() === '.html')
        htmlFiles.push(path);
    }
  }
  collectHtml(siteRoot);

  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });

  try {
    const page = await browser.newPage();
    const violations = [];
    page.on('console', (message) => {
      if (/content security policy/i.test(message.text()))
        violations.push(message.text());
    });
    for (const file of htmlFiles) {
      const suffix = relative(siteRoot, file).split(sep).join('/');
      const path =
        suffix === 'index.html'
          ? '/'
          : suffix.endsWith('/index.html')
            ? '/' + suffix.slice(0, -'index.html'.length)
            : '/' + suffix;
      const response = await fetch(ctx.origin + path);
      assert.equal(response.status, 200, path);
      const policy = response.headers.get('content-security-policy');
      assert.match(policy, /default-src 'self'/, path);
      assert.match(policy, /script-src 'self'/, path);
      if (!policy.includes("'unsafe-inline'"))
        assert.match(policy, /'sha256-/, path);
      await page.goto(ctx.origin + path);
      if (path === '/admin/')
        await page.waitForURL((url) => url.pathname === '/account/');
    }
    assert.deepEqual(violations, []);
  } finally {
    await browser.close();
  }
});

test('public name controls explicitly use text types for their autocomplete tokens', async (t) => {
  const ctx = await start(t);
  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const page = await browser.newPage();
    for (const [path, selectors] of [
      [
        '/account/',
        [
          'input[name="username"][autocomplete="username"]',
          'input[name="name"][autocomplete="name"]',
        ],
      ],
      [
        '/contact/',
        [
          'input[name="Name"][autocomplete="name"]',
          'input[name="Business"][autocomplete="organization"]',
        ],
      ],
    ]) {
      await page.goto(ctx.origin + path);
      for (const selector of selectors)
        assert.equal(
          await page.locator(selector).getAttribute('type'),
          'text',
          `${path} ${selector}`,
        );
    }
  } finally {
    await browser.close();
  }
});

test('SQLite online backup restores the migrated schema and synthetic operational data', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'tb-restore-drill-'));
  const restoredData = join(directory, 'restored-data');
  const ctx = await start(t, { enquiryEnabled: true });
  const owner = await ctx.user('backup-drill-owner');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(owner.id, new Date().toISOString());
  const enquiry = await ctx.call('/api/company/enquiries', {
    body: {
      name: 'Synthetic Backup Visitor',
      email: 'backup@example.test',
      phone: '',
      service: 'Web Development',
      goal: 'Build something new',
      business: 'Synthetic Backup Ltd',
      budget: '',
      requirements: 'Fixture used only for a disposable local restore test.',
      privacyAcknowledged: true,
      privacyNoticeVersion: 'test-notice-1',
    },
  });
  assert.equal(enquiry.status, 201, JSON.stringify(enquiry.data));
  assert.equal(ctx.db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  const backupPath = join(directory, 'application-backup.sqlite');
  await backup(ctx.db, backupPath);
  const restore = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
      backupPath,
      restoredData,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(restore.status, 0, restore.stderr);
  const restored = new DatabaseSync(join(restoredData, 'studio.sqlite'));
  try {
    assert.equal(
      restored.prepare('PRAGMA integrity_check').get().integrity_check,
      'ok',
    );
    assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(), []);
    const appliedMigrations = restored
      .prepare('SELECT name FROM studio_migrations ORDER BY name')
      .all()
      .map((row) => row.name);
    const expectedMigrations = readdirSync(
      new URL('./migrations/', import.meta.url),
    )
      .filter((name) => name.endsWith('.sql'))
      .sort();
    assert.deepEqual(appliedMigrations, expectedMigrations);
    assert.equal(
      restored.prepare('SELECT username FROM users WHERE id=?').get(owner.id)
        .username,
      owner.username,
    );
    assert.equal(
      restored
        .prepare('SELECT reference FROM company_enquiries WHERE id=?')
        .get(enquiry.data.id).reference,
      enquiry.data.reference,
    );
  } finally {
    restored.close();
  }
  await ctx.stop();
  const recovered = await start(t, {
    enquiryEnabled: true,
    dataDir: restoredData,
  });
  const loginResult = await recovered.call('/api/auth/login', {
    body: { username: owner.username, password: login.password },
  });
  assert.equal(loginResult.status, 200);
  const session = await recovered.call('/api/session', {
    cookie: owner.cookie,
  });
  assert.equal(session.status, 200);
  assert.equal(session.data.username, owner.username);
  const queue = await recovered.call('/api/company/admin', {
    cookie: owner.cookie,
  });
  assert.equal(queue.status, 200);
  assert.equal(queue.data.enquiries[0].reference, enquiry.data.reference);
  t.after(() => rmSync(directory, { recursive: true, force: true }));
});

test('backup CLI verifies WAL snapshots and requires a private destination outside DATA_DIR', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tb-backup-command-'));
  const dataDirectory = join(directory, 'data');
  const destinationDirectory = join(directory, 'private-backups');
  mkdirSync(dataDirectory, { mode: 0o700 });
  const sourcePath = join(dataDirectory, 'studio.sqlite');
  const source = new DatabaseSync(sourcePath);
  let restored;
  let restoredProbe;

  try {
    source.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,hash TEXT);
      CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
      CREATE TABLE credits(uid INTEGER, day TEXT, used INTEGER, PRIMARY KEY(uid,day));
      CREATE TABLE profiles (
        uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, character TEXT NOT NULL
      );
    `);
    migrate(source);
    source.exec(`
      INSERT INTO users(id, username, salt, hash) VALUES(1, 'synthetic-backup-user', 'salt', 'hash');
      INSERT INTO sessions VALUES('synthetic-session', 1, 1893456000000);
      INSERT INTO credits VALUES(1, '2026-12-03', 7);
    `);
    assert.equal(existsSync(sourcePath + '-wal'), true);

    const backupPath = await createDatabaseBackup(
      sourcePath,
      destinationDirectory,
      new Date('2026-12-03T00:00:00.000Z'),
    );
    assert.equal(existsSync(backupPath), true);
    assert.equal(
      source.prepare('SELECT username FROM users WHERE id=1').get().username,
      'synthetic-backup-user',
    );
    restored = new DatabaseSync(backupPath, { readOnly: true });
    assert.equal(
      restored.prepare('PRAGMA integrity_check').get().integrity_check,
      'ok',
    );
    assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(
      restored.prepare('SELECT used FROM credits WHERE uid=1').get().used,
      7,
    );

    const restoreDirectory = join(directory, 'restored-data');
    const restore = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        backupPath,
        restoreDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(restore.status, 0, restore.stderr);
    assert.match(restore.stdout, /restored to an empty data directory/);
    if (process.platform !== 'win32') {
      assert.equal(statSync(restoreDirectory).mode & 0o777, 0o700);
      assert.equal(
        statSync(join(restoreDirectory, 'studio.sqlite')).mode & 0o777,
        0o600,
      );
    }
    const restoredDatabase = new DatabaseSync(
      join(restoreDirectory, 'studio.sqlite'),
      { readOnly: true },
    );
    try {
      assert.equal(
        restoredDatabase.prepare('PRAGMA integrity_check').get()
          .integrity_check,
        'ok',
      );
      assert.deepEqual(
        restoredDatabase.prepare('PRAGMA foreign_key_check').all(),
        [],
      );
      assert.equal(
        restoredDatabase.prepare('SELECT username FROM users WHERE id=1').get()
          .username,
        'synthetic-backup-user',
      );
      assert.equal(
        restoredDatabase
          .prepare(
            "SELECT COUNT(*) n FROM studio_migrations WHERE name='017-session-expiry-index.sql'",
          )
          .get().n,
        1,
      );
    } finally {
      restoredDatabase.close();
    }
    const liveWalRestoreDirectory = join(directory, 'live-wal-restored-data');
    const liveWalRestore = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        sourcePath,
        liveWalRestoreDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(liveWalRestore.status, 0, liveWalRestore.stderr);
    const liveWalDatabase = new DatabaseSync(
      join(liveWalRestoreDirectory, 'studio.sqlite'),
      { readOnly: true },
    );
    try {
      assert.equal(
        liveWalDatabase.prepare('SELECT username FROM users WHERE id=1').get()
          .username,
        'synthetic-backup-user',
      );
      assert.equal(
        liveWalDatabase.prepare('PRAGMA integrity_check').get().integrity_check,
        'ok',
      );
    } finally {
      liveWalDatabase.close();
    }
    const incompleteSchemaPath = join(
      dataDirectory,
      'incomplete-schema.sqlite',
    );
    await backup(source, incompleteSchemaPath);
    const incompleteSchema = new DatabaseSync(incompleteSchemaPath);
    incompleteSchema.exec('DROP INDEX sessions_expiry');
    incompleteSchema.close();
    const incompleteSchemaDirectory = join(
      directory,
      'incomplete-schema-restored-data',
    );
    const refuseIncompleteSchema = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        incompleteSchemaPath,
        incompleteSchemaDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.notEqual(refuseIncompleteSchema.status, 0);
    assert.match(
      refuseIncompleteSchema.stderr,
      /schema does not match its recorded TitanByte migration history/,
    );
    assert.equal(existsSync(incompleteSchemaDirectory), false);
    const refuseOverwrite = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        backupPath,
        restoreDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.notEqual(refuseOverwrite.status, 0);
    assert.match(refuseOverwrite.stderr, /must be empty/);
    restoredProbe = new DatabaseSync(join(restoreDirectory, 'studio.sqlite'), {
      readOnly: true,
    });
    assert.equal(
      restoredProbe.prepare('SELECT username FROM users WHERE id=1').get()
        .username,
      'synthetic-backup-user',
    );
    const emptyRestoreTarget = join(directory, 'empty-restore-target');
    const restoreAlias = join(directory, 'restore-alias');
    mkdirSync(emptyRestoreTarget, { mode: 0o700 });
    symlinkSync(
      emptyRestoreTarget,
      restoreAlias,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const refuseSymlink = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        backupPath,
        restoreAlias,
      ],
      { encoding: 'utf8' },
    );
    assert.notEqual(refuseSymlink.status, 0);
    assert.match(refuseSymlink.stderr, /must not be a symbolic link/);
    assert.deepEqual(readdirSync(emptyRestoreTarget), []);
    if (process.platform !== 'win32') {
      const untrustedParent = join(directory, 'untrusted-parent');
      const unsafeRestoreDirectory = join(untrustedParent, 'restore-data');
      mkdirSync(untrustedParent, { mode: 0o777 });
      chmodSync(untrustedParent, 0o777);
      const refuseUntrustedParent = spawnSync(
        process.execPath,
        [
          fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
          backupPath,
          unsafeRestoreDirectory,
        ],
        { encoding: 'utf8' },
      );
      assert.notEqual(refuseUntrustedParent.status, 0);
      assert.match(refuseUntrustedParent.stderr, /trusted parent/);
      assert.equal(existsSync(unsafeRestoreDirectory), false);
    }
    if (process.platform !== 'win32') {
      assert.equal(statSync(backupPath).mode & 0o777, 0o600);
      assert.equal(statSync(destinationDirectory).mode & 0o777, 0o700);
    }

    const cliDirectory = join(directory, 'cli-backups');
    mkdirSync(cliDirectory, { mode: 0o700 });
    const cli = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./backup-db.mjs', import.meta.url)),
        cliDirectory,
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, DATA_DIR: dataDirectory },
      },
    );
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /Verified SQLite backup created/);
    const missingDestination = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./backup-db.mjs', import.meta.url))],
      {
        encoding: 'utf8',
        env: { ...process.env, DATA_DIR: dataDirectory },
      },
    );
    assert.notEqual(missingDestination.status, 0);
    assert.match(missingDestination.stderr, /Usage: npm run backup:db/);
    const cliBackups = readdirSync(cliDirectory).filter((name) =>
      name.endsWith('.sqlite'),
    );
    assert.equal(cliBackups.length, 1);
    const cliCopy = new DatabaseSync(join(cliDirectory, cliBackups[0]), {
      readOnly: true,
    });
    try {
      assert.equal(
        cliCopy.prepare('PRAGMA integrity_check').get().integrity_check,
        'ok',
      );
      assert.deepEqual(cliCopy.prepare('PRAGMA foreign_key_check').all(), []);
    } finally {
      cliCopy.close();
    }
    if (process.platform !== 'win32') {
      const sourceSymlink = join(directory, 'source-symlink.sqlite');
      symlinkSync(sourcePath, sourceSymlink, 'file');
      await assert.rejects(
        createDatabaseBackup(sourceSymlink, destinationDirectory),
        /must be a regular file/,
      );
      rmSync(sourceSymlink);
    }
    const sourceHardlink = join(directory, 'source-hardlink.sqlite');
    linkSync(sourcePath, sourceHardlink);
    await assert.rejects(
      createDatabaseBackup(sourceHardlink, destinationDirectory),
      /exactly one hard link/,
    );
    rmSync(sourceHardlink);

    const invalidSourcePath = join(dataDirectory, 'invalid.sqlite');
    const invalidSource = new DatabaseSync(invalidSourcePath);
    invalidSource.exec(`
      PRAGMA foreign_keys=OFF;
      CREATE TABLE parents(id INTEGER PRIMARY KEY);
      CREATE TABLE children(parent_id INTEGER REFERENCES parents(id));
      INSERT INTO children VALUES(404);
    `);
    invalidSource.close();
    const invalidRestoreDirectory = join(directory, 'invalid-restored-data');
    const invalidRestore = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        invalidSourcePath,
        invalidRestoreDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.notEqual(invalidRestore.status, 0);
    assert.match(invalidRestore.stderr, /foreign-key violations/);
    assert.equal(existsSync(invalidRestoreDirectory), false);
    const unrelatedPath = join(dataDirectory, 'unrelated.sqlite');
    const unrelated = new DatabaseSync(unrelatedPath);
    unrelated.exec(`
      CREATE TABLE users(id INTEGER PRIMARY KEY);
      CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
      CREATE TABLE credits(uid INTEGER, day TEXT, used INTEGER);
      CREATE TABLE studio_migrations(name TEXT PRIMARY KEY, applied TEXT NOT NULL);
      INSERT INTO studio_migrations VALUES('017-session-expiry-index.sql', 'now');
    `);
    unrelated.close();
    const unrelatedRestoreDirectory = join(
      directory,
      'unrelated-restored-data',
    );
    const unrelatedRestore = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL('./restore-db.mjs', import.meta.url)),
        unrelatedPath,
        unrelatedRestoreDirectory,
      ],
      { encoding: 'utf8' },
    );
    assert.notEqual(unrelatedRestore.status, 0);
    assert.match(
      unrelatedRestore.stderr,
      /contiguous, recognizable TitanByte migration history/,
    );
    assert.equal(existsSync(unrelatedRestoreDirectory), false);
    const rejectedDirectory = join(directory, 'rejected-backups');
    mkdirSync(rejectedDirectory, { mode: 0o700 });
    await assert.rejects(
      createDatabaseBackup(invalidSourcePath, rejectedDirectory),
      /foreign-key violations/,
    );
    assert.deepEqual(readdirSync(rejectedDirectory), []);

    const rejectedDataBackupDirectory = join(dataDirectory, 'backups');
    await assert.rejects(
      createDatabaseBackup(sourcePath, rejectedDataBackupDirectory),
      /outside DATA_DIR/,
    );
    assert.equal(existsSync(rejectedDataBackupDirectory), false);
    const dataAlias = join(directory, 'data-alias');
    symlinkSync(
      dataDirectory,
      dataAlias,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const rejectedAliasBackupDirectory = join(dataAlias, 'alias-backups');
    await assert.rejects(
      createDatabaseBackup(sourcePath, rejectedAliasBackupDirectory),
      /outside DATA_DIR/,
    );
    assert.equal(existsSync(rejectedAliasBackupDirectory), false);
    await assert.rejects(
      createDatabaseBackup(
        sourcePath,
        fileURLToPath(new URL('../site/', import.meta.url)),
      ),
      /outside public web roots/,
    );
    if (process.platform !== 'win32') {
      const exposedDirectory = join(directory, 'exposed-backups');
      mkdirSync(exposedDirectory);
      chmodSync(exposedDirectory, 0o755);
      await assert.rejects(
        createDatabaseBackup(sourcePath, exposedDirectory),
        /must not grant group or other access/,
      );
    }
  } finally {
    restoredProbe?.close();
    restored?.close();
    source.close();
    const temporaryRoot = resolve(tmpdir());
    const temporaryPath = resolve(directory);
    const relativeTemporaryPath = relative(temporaryRoot, temporaryPath);
    assert.ok(
      relativeTemporaryPath &&
        !isAbsolute(relativeTemporaryPath) &&
        relativeTemporaryPath !== '..' &&
        !relativeTemporaryPath.startsWith(`..${sep}`),
      'backup fixture cleanup must remain under the system temp directory',
    );
    rmSync(temporaryPath, { recursive: true, force: true });
  }
});

test(
  'POSIX startup rejects aliased database files without changing target permissions',
  { skip: process.platform === 'win32' },
  () => {
    const directory = mkdtempSync(join(tmpdir(), 'tb-symlink-db-'));
    const dataDirectory = join(directory, 'data');
    mkdirSync(dataDirectory, { mode: 0o700 });
    const targetPath = join(directory, 'external.sqlite');
    const target = new DatabaseSync(targetPath);
    target.close();
    chmodSync(targetPath, 0o644);
    const databasePath = join(dataDirectory, 'studio.sqlite');
    const assertDatabaseAliasRejected = () => {
      const result = spawnSync(process.execPath, ['server.mjs'], {
        cwd: import.meta.dirname,
        env: {
          ...process.env,
          DATA_DIR: dataDirectory,
          HOST: '127.0.0.1',
          NODE_ENV: 'test',
          PORT: '0',
          STUDIO_JOB_INTERVAL_MS: '0',
        },
        encoding: 'utf8',
        timeout: 10000,
      });
      assert.equal(result.error, undefined, result.error?.message);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /must be a regular file with one link/);
      assert.equal(statSync(targetPath).mode & 0o777, 0o644);
    };
    symlinkSync(targetPath, databasePath);

    try {
      assertDatabaseAliasRejected();
      rmSync(databasePath);
      linkSync(targetPath, databasePath);
      assert.equal(lstatSync(databasePath).nlink, 2);
      assertDatabaseAliasRejected();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },
);

test('browser: contact enquiry controls remain keyboard reachable through optional details', async (t) => {
  const ctx = await start(t);
  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.goto(ctx.origin + '/contact/');
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(() => document.activeElement.matches('.skip')),
      true,
      'first Tab should focus the skip link',
    );
    let summaryFocused = false;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      if (
        await page
          .locator('details.plan-details > summary')
          .evaluate((element) => element === document.activeElement)
      ) {
        summaryFocused = true;
        break;
      }
    }
    assert.equal(
      summaryFocused,
      true,
      'Tab sequence should reach the optional-details disclosure',
    );
    await page.keyboard.press('Enter');
    await page.locator('input[name="Business"]').waitFor({ state: 'visible' });
    await page.waitForTimeout(150);
    const expected = [
      ['Business', 'input'],
      ['Budget', 'select'],
      ['Requirements', 'textarea'],
    ];
    for (const [name, tag] of expected) {
      await page.keyboard.press('Tab');
      assert.deepEqual(
        await page.evaluate(() => ({
          name: document.activeElement.name,
          tag: document.activeElement.tagName.toLowerCase(),
        })),
        { name, tag },
        `${name} should follow in keyboard order`,
      );
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.activeElement).outlineWidth,
        ),
        '3px',
        `${name} should show its focus indicator`,
      );
    }
    assert.equal(
      await page
        .locator('input[name="website"]')
        .evaluate((element) => element.tabIndex),
      -1,
      'honeypot must remain out of the tab order',
    );
  } finally {
    await browser.close();
  }
});

test('staff enquiry queue renders visitor markup as text without executing it', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  const staff = await ctx.user('xss-review-admin');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
    )
    .run(staff.id, new Date().toISOString());
  const hostileName = '<svg onload=alert(1)> Synthetic Visitor';
  const submitted = await ctx.call('/api/company/enquiries', {
    body: {
      name: hostileName,
      email: 'xss@example.test',
      service: 'Web Development',
      goal: 'Build something new',
      privacyAcknowledged: true,
      privacyNoticeVersion: 'test-notice-1',
    },
  });
  assert.equal(submitted.status, 201);
  const converted = await ctx.call(
    '/api/company/admin/enquiries/' + submitted.data.id,
    { cookie: staff.cookie, method: 'PATCH', body: { status: 'converted' } },
  );
  assert.equal(converted.status, 200);
  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const context = await browser.newContext();
    await context.addCookies([
      {
        name: 'tb_session',
        value: staff.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    const page = await context.newPage();
    const dialogs = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.type());
      await dialog.dismiss();
    });
    await page.goto(ctx.origin + '/admin/');
    await page.locator('#enquiry-list h3').waitFor();
    const heading = page
      .locator('#enquiry-list h3')
      .filter({ hasText: 'Synthetic Visitor' });
    assert.equal(
      await heading.innerText(),
      submitted.data.reference + ' · ' + hostileName,
    );
    assert.equal(await page.locator('#enquiry-list svg').count(), 0);
    const customerHeading = page
      .locator('#customer-list h3')
      .filter({ hasText: 'Synthetic Visitor' });
    await customerHeading.waitFor();
    assert.equal(await customerHeading.innerText(), hostileName);
    assert.equal(await page.locator('#customer-list svg').count(), 0);
    assert.deepEqual(dialogs, []);
  } finally {
    await browser.close();
  }
});

async function start(
  t,
  {
    brokenPdf = false,
    worker = false,
    legacy = false,
    enquiryEnabled = false,
    dataDir: providedDataDir = null,
  } = {},
) {
  const data = providedDataDir || mkdtempSync(join(tmpdir(), 'tb-studio-'));
  if (providedDataDir) mkdirSync(data, { recursive: true });
  if (process.platform !== 'win32') chmodSync(data, 0o755);
  let db;
  const placeholder = createServer().listen(0, '127.0.0.1');
  await once(placeholder, 'listening');
  const port = placeholder.address().port;
  await new Promise((resolve) => placeholder.close(resolve));
  const dbPath = join(data, 'studio.sqlite');
  if (legacy) {
    const before = new DatabaseSync(dbPath);
    before.exec(
      'CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,hash TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER); CREATE TABLE credits(uid INTEGER,day TEXT,used INTEGER,PRIMARY KEY(uid,day)); CREATE TABLE profiles(uid INTEGER PRIMARY KEY,name TEXT,email TEXT,phone TEXT,character TEXT);',
    );
    const salt = 'existing-user-salt';
    before
      .prepare('INSERT INTO users VALUES (1,?,?,?)')
      .run(
        login.username,
        salt,
        scryptSync(login.password, salt, 32).toString('hex'),
      );
    before
      .prepare('INSERT INTO profiles VALUES (1,?,?,?,?)')
      .run('Before Migration', 'legacy@example.test', '', '{}');
    before.prepare('INSERT INTO credits VALUES (1,?,1)').run(day);
    before.close();
    if (process.platform !== 'win32') chmodSync(dbPath, 0o644);
  }
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: data,
      STUDIO_JOB_INTERVAL_MS: worker ? '1000' : '0',
      CHROMIUM_PATH: brokenPdf
        ? join(data, 'missing')
        : process.env.CHROMIUM_PATH || '',
      ENQUIRY_INTAKE_ENABLED: enquiryEnabled ? 'true' : 'false',
      ENQUIRY_PRIVACY_NOTICE_VERSION: enquiryEnabled ? 'test-notice-1' : '',
      ENQUIRY_RETENTION_DAYS: enquiryEnabled ? '30' : '',
      COMPANY_OUTBOX_ENABLED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(server, 'exit');
  let stopped = false;
  async function stop() {
    if (stopped) return;
    stopped = true;
    db?.close();
    server.kill();
    const exited = await Promise.race([
      closed.then(() => true),
      delay(1000).then(() => false),
    ]);
    if (!exited) {
      server.kill('SIGKILL');
      await closed;
    }
    for (let i = 0; i < 15; i++) {
      try {
        rmSync(data, { recursive: true, force: true });
        break;
      } catch (error) {
        if (i === 14) throw error;
        await delay(100);
      }
    }
  }
  t.after(stop);
  let startup = '';
  server.stdout.on('data', (data) => {
    startup += data;
  });
  server.stderr.on('data', (data) => {
    startup += data;
  });
  const origin = 'http://127.0.0.1:' + port;
  // Linux CI/WSL can start several SQLite-backed server processes at once.
  // Allow 30 seconds for readiness while still failing immediately on exit.
  for (let attempt = 0; attempt < 750; attempt++) {
    if (server.exitCode !== null) throw Error(startup);
    try {
      if ((await fetch(origin + '/api/session')).ok) break;
    } catch {}
    if (attempt === 749) throw Error(startup);
    await delay(40);
  }
  db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout=5000');
  if (process.platform !== 'win32') {
    assert.equal(
      statSync(data).mode & 0o777,
      0o700,
      'database directory should be private to its owner',
    );
    assert.equal(
      statSync(dbPath).mode & 0o777,
      0o600,
      'SQLite database should be private to its owner',
    );
  }

  async function call(
    path,
    { cookie, body, rawBody, method = 'POST', headers = {} } = {},
  ) {
    const hasBody = body !== undefined || rawBody !== undefined;
    const response = await fetch(origin + path, {
      method: hasBody ? method : 'GET',
      headers: {
        ...headers,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const data = response.headers
      .get('content-type')
      ?.includes('application/json')
      ? await response.json()
      : Buffer.from(await response.arrayBuffer());
    return {
      status: response.status,
      data,
      headers: response.headers,
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    };
  }
  async function user(username) {
    const registered = await call('/api/auth/register', {
      body: { ...login, username },
    });
    assert.equal(registered.status, 200);
    return {
      cookie: registered.cookie,
      id: db.prepare('SELECT id FROM users WHERE username=?').get(username).id,
      username,
    };
  }
  function plan(user, key, starts = day, interval = 'month') {
    if (key === 'free')
      return db.prepare('DELETE FROM subscriptions WHERE uid=?').run(user.id);
    db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?)').run(
      user.id,
      key,
      interval,
      starts,
      addMonths(starts, interval === 'year' ? 12 : 1),
    );
  }
  return { origin, call, db, user, plan, data, stop };
}

test('SMTP transport requires STARTTLS or uses implicit TLS as configured', () => {
  const base = {
    SMTP_HOST: 'smtp.example.test',
    SMTP_USER: 'synthetic-user',
    SMTP_PASSWORD: 'synthetic-password',
    COMPANY_EMAIL_FROM: 'TitanByte <noreply@example.test>',
    COMPANY_NOTIFICATION_TO: 'ops@example.test',
  };
  const startTls = createSmtpTransport({
    ...base,
    SMTP_PORT: '587',
    SMTP_SECURE: 'false',
  });
  assert.equal(startTls.options.secure, false);
  assert.equal(startTls.options.requireTLS, true);
  startTls.close();

  const implicitTls = createSmtpTransport({
    ...base,
    SMTP_PORT: '465',
    SMTP_SECURE: 'true',
  });
  assert.equal(implicitTls.options.secure, true);
  assert.equal(implicitTls.options.requireTLS, false);
  implicitTls.close();
});

test('company enquiries require configured privacy acceptance and are visible only to authorised staff', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  assert.equal(
    (await ctx.call('/api/company/admin/quotes/1/draft.pdf')).status,
    401,
  );
  const config = await ctx.call('/api/company/enquiries/config');
  assert.deepEqual(config.data, {
    enabled: true,
    privacyNoticeVersion: 'test-notice-1',
  });
  const oversizedSubmission = await ctx.call('/api/company/enquiries', {
    body: { requirements: 'x'.repeat(70 * 1024) },
  });
  assert.equal(oversizedSubmission.status, 413);
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_enquiries').get().n,
    0,
  );
  const adminPage = await ctx.call('/admin/');
  assert.equal(adminPage.status, 200);
  assert.match(
    adminPage.headers.get('content-security-policy'),
    /script-src 'self'/,
  );
  assert.equal(
    (await ctx.call('/contact/')).headers.get('x-frame-options'),
    'DENY',
  );
  const submission = {
    name: 'Test Visitor',
    email: 'visitor@example.test',
    phone: '',
    service: 'Web Development',
    goal: 'Build something new',
    business: 'Example Co',
    budget: 'Not yet determined',
    requirements: 'Synthetic test only',
    privacyAcknowledged: true,
    privacyNoticeVersion: 'test-notice-1',
  };
  assert.equal(
    (
      await ctx.call('/api/company/enquiries', {
        body: { ...submission, privacyAcknowledged: false },
      })
    ).status,
    400,
  );
  const created = await ctx.call('/api/company/enquiries', {
    body: submission,
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.match(created.data.reference, /^TB-\d{8}-[A-F0-9]{8}$/);
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_notification_outbox').get()
      .n,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/enquiries', {
        body: { ...submission, website: 'spam-bot' },
      })
    ).status,
    200,
  );
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_enquiries').get().n,
    1,
  );
  assert.equal((await ctx.call('/api/company/admin')).status, 401);
  const staff = await ctx.user('company-staff');
  assert.equal(
    (await ctx.call('/api/company/admin', { cookie: staff.cookie })).status,
    403,
  );
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(staff.id, new Date().toISOString());
  const queue = await ctx.call('/api/company/admin', { cookie: staff.cookie });
  assert.equal(queue.status, 200);
  assert.equal(queue.data.stats.total, 1);
  assert.equal(queue.data.enquiries[0].email, 'visitor@example.test');
  assert.equal(
    (await ctx.call('/api/company/admin?q=TB-', { cookie: staff.cookie })).data
      .enquiries.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin?status=invalid', {
        cookie: staff.cookie,
      })
    ).status,
    400,
  );
  const updated = await ctx.call(
    '/api/company/admin/enquiries/' + created.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { status: 'in_progress', note: 'Synthetic internal note' },
    },
  );
  assert.equal(updated.status, 200);
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/enquiries/' + created.data.id + '/notes',
        { cookie: staff.cookie },
      )
    ).data.notes[0].note,
    'Synthetic internal note',
  );
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_audit_log').get().n,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/enquiries/' + created.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { status: 'invented' },
      })
    ).status,
    400,
  );
  const converted = await ctx.call(
    '/api/company/admin/enquiries/' + created.data.id,
    { cookie: staff.cookie, method: 'PATCH', body: { status: 'converted' } },
  );
  assert.equal(converted.status, 200);
  assert.ok(converted.data.customerId);
  const conversionAuditCount = ctx.db
    .prepare(
      "SELECT COUNT(*) n FROM company_audit_log WHERE action='customer.converted'",
    )
    .get().n;
  const repeatedConversion = await ctx.call(
    '/api/company/admin/enquiries/' + created.data.id,
    { cookie: staff.cookie, method: 'PATCH', body: { status: 'converted' } },
  );
  assert.equal(repeatedConversion.status, 200);
  const oversizedEnquiryUpdate = await ctx.call(
    '/api/company/admin/enquiries/' + created.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { notes: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedEnquiryUpdate.status, 413);
  assert.equal(
    oversizedEnquiryUpdate.data.error,
    'Enquiry update request is too large.',
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE action='customer.converted'",
      )
      .get().n,
    conversionAuditCount,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/enquiries/' + created.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { status: 'new' },
      })
    ).status,
    409,
  );
  const customers = await ctx.call('/api/company/admin/customers?q=Example', {
    cookie: staff.cookie,
  });
  assert.equal(customers.data.customers.length, 1);
  assert.equal(
    (
      await ctx.call('/api/company/admin/customers?status=prospect', {
        cookie: staff.cookie,
      })
    ).data.customers.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/customers?status=active', {
        cookie: staff.cookie,
      })
    ).data.customers.length,
    0,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/customers?status=unknown', {
        cookie: staff.cookie,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/customers?q=%25', {
        cookie: staff.cookie,
      })
    ).data.customers.length,
    0,
  );
  const profile = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId,
    { cookie: staff.cookie },
  );
  assert.equal(profile.data.customer.enquiryReference, created.data.reference);
  const oversizedCustomerUpdate = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { business: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedCustomerUpdate.status, 413);
  assert.equal(
    oversizedCustomerUpdate.data.error,
    'Customer update request is too large.',
  );
  const communicationsPath =
    '/api/company/admin/customers/' +
    converted.data.customerId +
    '/communications';
  assert.equal(
    (await ctx.call(communicationsPath, { method: 'POST', body: {} })).status,
    401,
  );
  assert.equal(
    (
      await ctx.call(communicationsPath, {
        cookie: staff.cookie,
        method: 'POST',
        body: {
          channel: 'unknown',
          direction: 'inbound',
          summary: 'Synthetic test only',
        },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call(communicationsPath, {
        cookie: staff.cookie,
        method: 'POST',
        body: {
          channel: 'email',
          direction: 'inbound',
          summary: '😀',
        },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call(communicationsPath, {
        cookie: staff.cookie,
        method: 'POST',
        body: {
          channel: 'email',
          direction: 'outbound',
          summary: 'x'.repeat(1001),
        },
      })
    ).status,
    400,
  );
  const oversizedCommunication = await ctx.call(communicationsPath, {
    cookie: staff.cookie,
    method: 'POST',
    body: {
      channel: 'email',
      direction: 'inbound',
      summary: 'x'.repeat(16 * 1024),
    },
  });
  assert.equal(oversizedCommunication.status, 413);
  assert.equal(
    oversizedCommunication.data.error,
    'Communication log request is too large.',
  );
  const communication = await ctx.call(communicationsPath, {
    cookie: staff.cookie,
    method: 'POST',
    body: {
      channel: 'email',
      direction: 'inbound',
      summary: 'Synthetic communication history entry',
    },
  });
  assert.equal(communication.status, 201, JSON.stringify(communication.data));
  assert.equal(
    communication.data.summary,
    'Synthetic communication history entry',
  );
  const profileWithCommunication = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId,
    { cookie: staff.cookie },
  );
  assert.deepEqual(profileWithCommunication.data.communications[0], {
    id: communication.data.id,
    channel: 'email',
    direction: 'inbound',
    summary: 'Synthetic communication history entry',
    createdAt: communication.data.createdAt,
    author: 'company-staff',
  });
  assert.ok(
    profileWithCommunication.data.activity.some(
      (event) => event.action === 'customer.communication_logged',
    ),
  );
  const contactsPath =
    '/api/company/admin/customers/' + converted.data.customerId + '/contacts';
  assert.equal(
    (await ctx.call(contactsPath, { method: 'POST', body: {} })).status,
    401,
  );
  assert.equal(
    (
      await ctx.call(contactsPath, {
        cookie: staff.cookie,
        body: { name: 'No way to reach this contact' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call(contactsPath, {
        cookie: staff.cookie,
        body: {
          name: 'Synthetic invalid contact',
          email: 'invalid',
          phone: '',
        },
      })
    ).status,
    400,
  );
  const oversizedContact = await ctx.call(contactsPath, {
    cookie: staff.cookie,
    body: {
      name: 'Synthetic oversized contact',
      email: 'contact@example.test',
      contactTitle: 'x'.repeat(16 * 1024),
    },
  });
  assert.equal(oversizedContact.status, 413);
  assert.equal(
    oversizedContact.data.error,
    'Customer contact request is too large.',
  );
  const addedContact = await ctx.call(contactsPath, {
    cookie: staff.cookie,
    body: {
      name: 'Synthetic secondary contact',
      contactTitle: 'Operations lead',
      email: 'operations@example.test',
    },
  });
  assert.equal(addedContact.status, 201, JSON.stringify(addedContact.data));
  assert.equal(addedContact.data.contactTitle, 'Operations lead');
  const contactPath =
    '/api/company/admin/customer-contacts/' + addedContact.data.id;
  const updatedContact = await ctx.call(contactPath, {
    cookie: staff.cookie,
    method: 'PATCH',
    body: { contactTitle: 'Finance manager', phone: '+27115551234' },
  });
  assert.equal(updatedContact.status, 200);
  assert.equal(updatedContact.data.name, 'Synthetic secondary contact');
  assert.equal(updatedContact.data.contactTitle, 'Finance manager');
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/customers/' + converted.data.customerId,
        { cookie: staff.cookie },
      )
    ).data.contacts[0].phone,
    '+27115551234',
  );
  const removedContact = await ctx.call(contactPath, {
    cookie: staff.cookie,
    method: 'DELETE',
    body: {},
  });
  assert.deepEqual(removedContact.data, {
    id: addedContact.data.id,
    customerId: converted.data.customerId,
    deleted: true,
  });
  assert.ok(
    ctx.db
      .prepare(
        "SELECT 1 FROM company_audit_log WHERE action='customer.contact_deleted' AND entity_id=?",
      )
      .get(converted.data.customerId),
  );
  const retainedContact = await ctx.call(contactsPath, {
    cookie: staff.cookie,
    body: {
      name: 'Synthetic retention contact',
      phone: '+27115551235',
    },
  });
  assert.equal(retainedContact.status, 201);
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/customers/' +
          converted.data.customerId +
          '/projects',
        { cookie: staff.cookie, method: 'POST', body: { title: 'AB' } },
      )
    ).status,
    400,
  );
  const project = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/projects',
    {
      cookie: staff.cookie,
      method: 'POST',
      body: {
        title: 'Website discovery',
        description: 'Synthetic project record',
      },
    },
  );
  assert.equal(project.status, 201, JSON.stringify(project.data));
  assert.match(project.data.reference, /^PROJ-TB-\d{8}-[A-F0-9]{8}$/);
  const oversizedProjectCreate = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/projects',
    {
      cookie: staff.cookie,
      method: 'POST',
      body: { title: 'Synthetic project', description: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedProjectCreate.status, 413);
  assert.equal(
    oversizedProjectCreate.data.error,
    'Project request is too large.',
  );
  assert.equal(
    project.data.expiresAt,
    ctx.db
      .prepare('SELECT expires_at FROM company_customers WHERE id=?')
      .get(converted.data.customerId).expires_at,
  );
  const activeProject = await ctx.call(
    '/api/company/admin/projects/' + project.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { status: 'active', description: 'Updated synthetic project' },
    },
  );
  assert.equal(activeProject.data.status, 'active');
  const oversizedProjectUpdate = await ctx.call(
    '/api/company/admin/projects/' + project.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { description: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedProjectUpdate.status, 413);
  assert.equal(
    oversizedProjectUpdate.data.error,
    'Project request is too large.',
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/customers/' + converted.data.customerId,
        { cookie: staff.cookie },
      )
    ).data.projects[0].description,
    'Updated synthetic project',
  );
  const projectReader = await ctx.user('company-project-reader');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'management_readonly',?)",
    )
    .run(projectReader.id, new Date().toISOString());
  assert.equal(
    (
      await ctx.call(contactsPath, {
        cookie: projectReader.cookie,
        body: {
          name: 'Read-only cannot create contacts',
          email: 'blocked@example.test',
        },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call(communicationsPath, {
        cookie: projectReader.cookie,
        method: 'POST',
        body: {
          channel: 'phone',
          direction: 'outbound',
          summary: 'Read-only account must not create this entry',
        },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/customers/' +
          converted.data.customerId +
          '/projects',
        {
          cookie: projectReader.cookie,
          method: 'POST',
          body: { title: 'Blocked project' },
        },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/projects/' + project.data.id, {
        cookie: projectReader.cookie,
        method: 'PATCH',
        body: { status: 'completed' },
      })
    ).status,
    403,
  );
  const edited = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { status: 'active', note: 'Synthetic CRM note' },
    },
  );
  assert.equal(edited.data.status, 'active');
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/customers/' + converted.data.customerId,
        { cookie: staff.cookie },
      )
    ).data.notes[0].note,
    'Synthetic CRM note',
  );
  assert.equal(
    (await ctx.call('/api/company/admin/summary', { cookie: staff.cookie }))
      .data.customerCount,
    1,
  );
  const pricedWithoutCurrency = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/quotes',
    {
      cookie: staff.cookie,
      body: {
        title: 'Missing currency check',
        lineItems: [
          {
            description: 'Priced service',
            quantityMilli: 1000,
            unitPriceCents: 100,
          },
        ],
      },
    },
  );
  assert.equal(pricedWithoutCurrency.status, 400);
  const oversizedQuoteCreate = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/quotes',
    {
      cookie: staff.cookie,
      method: 'POST',
      body: { padding: 'x'.repeat(300 * 1024) },
    },
  );
  assert.equal(oversizedQuoteCreate.status, 413);
  assert.equal(oversizedQuoteCreate.data.error, 'Quote request is too large.');
  const draft = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/quotes',
    {
      cookie: staff.cookie,
      body: {
        title: 'Website discovery',
        lineItems: [
          {
            description: 'Discovery workshop',
            quantityMilli: 1000,
            unitPriceCents: null,
          },
        ],
      },
    },
  );
  assert.equal(draft.status, 201, JSON.stringify(draft.data));
  assert.equal(draft.data.status, 'draft');
  assert.equal(draft.data.subtotalCents, null);
  assert.equal(draft.data.totalCents, null);
  const oversizedQuoteUpdate = await ctx.call(
    '/api/company/admin/quotes/' + draft.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { padding: 'x'.repeat(300 * 1024) },
    },
  );
  assert.equal(oversizedQuoteUpdate.status, 413);
  assert.equal(oversizedQuoteUpdate.data.error, 'Quote request is too large.');
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: {
          lineItems: [
            {
              description: 'Priced service',
              quantityMilli: 1000,
              unitPriceCents: 100,
            },
          ],
        },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
      })
    ).data.lines[0].unitPriceCents,
    null,
  );
  const profileWithQuote = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId,
    { cookie: staff.cookie },
  );
  assert.equal(profileWithQuote.data.quotes[0].reference, draft.data.reference);
  assert.ok(
    profileWithQuote.data.activity.some(
      (event) => event.action === 'quote.draft_created',
    ),
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { discountCents: 1000 },
      })
    ).status,
    400,
  );
  const priced = await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
    cookie: staff.cookie,
    method: 'PATCH',
    body: {
      currency: 'ZAR',
      lineItems: [
        {
          description: 'Discovery workshop',
          quantityMilli: 1500,
          unitPriceCents: 250000,
        },
        { description: 'Support', quantityMilli: 500, unitPriceCents: 50000 },
      ],
    },
  });
  assert.equal(priced.data.subtotalCents, 400000);
  assert.equal(priced.data.totalCents, null);
  const versionsPath =
    '/api/company/admin/quotes/' + draft.data.id + '/versions';
  assert.equal((await ctx.call(versionsPath + '?limit=1')).status, 401);
  const latestVersion = await ctx.call(versionsPath + '?limit=1', {
    cookie: staff.cookie,
  });
  assert.equal(latestVersion.status, 200);
  assert.equal(latestVersion.data.versions.length, 1);
  assert.equal(latestVersion.data.versions[0].snapshot.lines.length, 2);
  assert.equal(latestVersion.data.versions[0].snapshot.subtotal_cents, 400000);
  assert.ok(latestVersion.data.nextBefore);
  const firstVersion = await ctx.call(
    versionsPath + '?limit=1&before=' + latestVersion.data.nextBefore,
    { cookie: staff.cookie },
  );
  assert.equal(firstVersion.status, 200);
  assert.equal(firstVersion.data.versions.length, 1);
  assert.equal(firstVersion.data.versions[0].snapshot.lines.length, 1);
  assert.equal(firstVersion.data.nextBefore, null);
  const restorePath =
    '/api/company/admin/quotes/' +
    draft.data.id +
    '/versions/' +
    latestVersion.data.versions[0].id +
    '/restore';
  assert.equal(
    (
      await ctx.call(restorePath, {
        cookie: projectReader.cookie,
        method: 'POST',
        body: {},
      })
    ).status,
    403,
  );
  const restored = await ctx.call(restorePath, {
    cookie: staff.cookie,
    method: 'POST',
    body: {},
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.approved, false);
  assert.equal(restored.data.lines.length, 2);
  assert.equal(restored.data.subtotal_cents, 400000);
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
      })
    ).data.lines.length,
    2,
  );
  assert.ok(
    ctx.db
      .prepare(
        "SELECT 1 FROM company_audit_log WHERE action='quote.draft_version_restored' AND entity_id=?",
      )
      .get(draft.data.id),
  );
  const restoredHistory = await ctx.call(versionsPath, {
    cookie: staff.cookie,
  });
  assert.equal(restoredHistory.data.versions.length, 3);
  assert.equal(restoredHistory.data.versions[0].snapshot.lines.length, 2);
  ctx.db.exec(
    `CREATE TRIGGER ignore_quote_restore BEFORE UPDATE ON company_quotes WHEN OLD.id=${draft.data.id} BEGIN SELECT RAISE(IGNORE); END`,
  );
  assert.equal(
    (
      await ctx.call(restorePath, {
        cookie: staff.cookie,
        method: 'POST',
        body: {},
      })
    ).status,
    409,
  );
  ctx.db.exec('DROP TRIGGER ignore_quote_restore');
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_quote_versions').get().n,
    3,
  );
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM company_quote_lines WHERE quote_id=?')
      .get(draft.data.id).n,
    2,
  );
  ctx.db
    .prepare('UPDATE company_quote_versions SET snapshot=? WHERE id=?')
    .run('{}', firstVersion.data.versions[0].id);
  const corruptedRestorePath =
    '/api/company/admin/quotes/' +
    draft.data.id +
    '/versions/' +
    firstVersion.data.versions[0].id +
    '/restore';
  assert.equal(
    (
      await ctx.call(
        corruptedRestorePath.replace(/\/\d+\/restore$/, '/999999/restore'),
        {
          cookie: staff.cookie,
          method: 'POST',
          body: {},
        },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await ctx.call(corruptedRestorePath, {
        cookie: staff.cookie,
        method: 'POST',
        body: {},
      })
    ).status,
    409,
  );
  assert.equal(
    ctx.db
      .prepare('SELECT subtotal_cents FROM company_quotes WHERE id=?')
      .get(draft.data.id).subtotal_cents,
    400000,
  );
  assert.equal(
    (await ctx.call(versionsPath + '?limit=21', { cookie: staff.cookie }))
      .status,
    400,
  );
  assert.equal(
    (await ctx.call(versionsPath + '?before=1.5', { cookie: staff.cookie }))
      .status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/999999/versions', {
        cookie: staff.cookie,
      })
    ).status,
    404,
  );
  assert.equal(
    (await ctx.call('/api/company/admin/quotes', { cookie: staff.cookie })).data
      .quotes.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes?q=Website', {
        cookie: staff.cookie,
      })
    ).data.quotes.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes?q=not-found', {
        cookie: staff.cookie,
      })
    ).data.quotes.length,
    0,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes?q=%25', {
        cookie: staff.cookie,
      })
    ).data.quotes.length,
    0,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes?status=draft', {
        cookie: staff.cookie,
      })
    ).data.quotes.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes?status=approved', {
        cookie: staff.cookie,
      })
    ).status,
    400,
  );
  const summary = await ctx.call('/api/company/admin/summary', {
    cookie: staff.cookie,
  });
  assert.equal(summary.data.pendingNotifications, 1);
  assert.equal(
    summary.data.pendingNotificationRows[0].reference,
    created.data.reference,
  );
  assert.equal(
    summary.data.quotes.find((row) => row.status === 'draft').count,
    1,
  );
  assert.equal(summary.data.outstandingActions, 1);
  const expiry = new Date(Date.now() + 86400000).toISOString();
  const other = ctx.db
    .prepare(
      "INSERT INTO company_enquiries(reference,name,email,service,goal,privacy_notice_version,created_at,updated_at,expires_at) VALUES('TB-OTHER-00000000','Other Visitor','other@example.test','Other','Build something new','test-notice-1',?,?,?)",
    )
    .run(new Date().toISOString(), new Date().toISOString(), expiry);
  assert.equal(
    (
      await ctx.call('/api/company/admin/enquiries/' + other.lastInsertRowid, {
        cookie: projectReader.cookie,
        method: 'PATCH',
        body: { archived: true },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin?includeArchived=yes', {
        cookie: staff.cookie,
      })
    ).status,
    400,
  );
  const archived = await ctx.call(
    '/api/company/admin/enquiries/' + other.lastInsertRowid,
    { cookie: staff.cookie, method: 'PATCH', body: { archived: true } },
  );
  assert.ok(archived.data.archivedAt);
  assert.equal(
    (
      await ctx.call('/api/company/admin?q=TB-OTHER-00000000', {
        cookie: staff.cookie,
      })
    ).data.enquiries.length,
    0,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin?q=TB-OTHER-00000000&includeArchived=true',
        { cookie: staff.cookie },
      )
    ).data.enquiries[0].archivedAt,
    archived.data.archivedAt,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/enquiries/' + other.lastInsertRowid, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { archived: false },
      })
    ).data.archivedAt,
    null,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin?q=TB-OTHER-00000000', {
        cookie: staff.cookie,
      })
    ).data.enquiries.length,
    1,
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE entity_type='enquiry' AND action IN ('enquiry.archived','enquiry.restored')",
      )
      .get().n,
    2,
  );
  assert.equal(smtpSettings({}), null);
  const smtpEnv = {
    SMTP_HOST: 'smtp.example.test',
    SMTP_PORT: '587',
    SMTP_SECURE: 'false',
    SMTP_USER: 'test-user',
    SMTP_PASSWORD: 'test-only-secret',
    COMPANY_EMAIL_FROM: 'TitanByte <noreply@example.test>',
    COMPANY_NOTIFICATION_TO: 'ops@example.test',
  };
  const settings = smtpSettings(smtpEnv);
  assert.equal(settings.port, 587);
  const transporter = createSmtpTransport(smtpEnv);
  assert.ok(transporter);
  transporter.close();
  const template = renderEnquiryNotification(
    { reference: 'TB-<unsafe>', service: '<script>alert(1)</script>' },
    'https://titanbyte.co.za',
  );
  assert.match(template.html, /&lt;script&gt;/);
  assert.doesNotMatch(template.html, /<script>/);
  const preview = createMockMailTransport(),
    messages = [],
    sendMail = preview.sendMail.bind(preview);
  preview.sendMail = async (message) => {
    const info = await sendMail(message);
    messages.push(info.message.toString());
    return info;
  };
  const delivery = await deliverCompanyOutbox(ctx.db, {
    from: settings.from,
    to: settings.to,
    origin: 'https://titanbyte.co.za',
    transport: preview,
    limit: 1,
  });
  assert.equal(delivery.sent, 1);
  assert.equal(
    ctx.db
      .prepare(
        'SELECT status,attempts FROM company_notification_outbox WHERE enquiry_id=?',
      )
      .get(created.data.id).status,
    'sent',
  );
  assert.match(messages[0], new RegExp(created.data.reference));
  assert.doesNotMatch(messages[0], /visitor@example\.test/);
  const another = ctx.db
    .prepare(
      "INSERT INTO company_notification_outbox(enquiry_id,kind,created_at,updated_at) VALUES(?,'staff_enquiry_alert',?,?)",
    )
    .run(
      other.lastInsertRowid,
      new Date().toISOString(),
      new Date().toISOString(),
    );
  const uncertain = await deliverCompanyOutbox(ctx.db, {
    from: settings.from,
    to: settings.to,
    origin: 'https://titanbyte.co.za',
    transport: {
      sendMail: async () => {
        throw Object.assign(Error('SMTP test failure'), {
          code: 'ECONNECTION',
        });
      },
    },
  });
  assert.equal(uncertain.uncertain, 1);
  assert.equal(
    ctx.db
      .prepare(
        'SELECT status,last_error_category FROM company_notification_outbox WHERE id=?',
      )
      .get(another.lastInsertRowid).status,
    'uncertain',
  );
  assert.equal(
    (
      await deliverCompanyOutbox(ctx.db, {
        from: settings.from,
        to: settings.to,
        origin: 'https://titanbyte.co.za',
        transport: preview,
      })
    ).sent,
    0,
  );
  const mailSummary = await ctx.call('/api/company/admin/summary', {
    cookie: staff.cookie,
  });
  assert.equal(mailSummary.data.uncertainNotifications, 1);
  assert.equal(
    mailSummary.data.pendingNotificationRows.find(
      (row) => row.id === another.lastInsertRowid,
    ).status,
    'uncertain',
  );
  const deliveredOutboxId = ctx.db
    .prepare('SELECT id FROM company_notification_outbox WHERE enquiry_id=?')
    .get(created.data.id).id;
  const staleTime = new Date(Date.now() - 180000).toISOString();
  const freshTime = new Date().toISOString();
  ctx.db
    .prepare(
      "UPDATE company_notification_outbox SET status='sending',last_error_category=NULL,updated_at=? WHERE id=?",
    )
    .run(staleTime, another.lastInsertRowid);
  ctx.db
    .prepare(
      "UPDATE company_notification_outbox SET status='sending',last_error_category=NULL,updated_at=? WHERE id=?",
    )
    .run(freshTime, deliveredOutboxId);
  await deliverCompanyOutbox(ctx.db, {
    from: settings.from,
    to: settings.to,
    origin: 'https://titanbyte.co.za',
    transport: preview,
  });
  const interrupted = ctx.db
    .prepare(
      'SELECT status,last_error_category FROM company_notification_outbox WHERE id=?',
    )
    .get(another.lastInsertRowid);
  assert.equal(interrupted.status, 'uncertain');
  assert.equal(interrupted.last_error_category, 'interrupted');
  assert.equal(
    ctx.db
      .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
      .get(deliveredOutboxId).status,
    'sending',
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid IS NULL AND action='notification.interrupted' AND entity_id=?",
      )
      .get(another.lastInsertRowid).n,
    1,
  );
  await deliverCompanyOutbox(ctx.db, {
    from: settings.from,
    to: settings.to,
    origin: 'https://titanbyte.co.za',
    transport: preview,
  });
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid IS NULL AND action='notification.interrupted' AND entity_id=?",
      )
      .get(another.lastInsertRowid).n,
    1,
  );
  preview.close();
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) n FROM company_quote_versions').get().n,
    3,
  );
  const calculated = await ctx.call(
    '/api/company/admin/quotes/' + draft.data.id,
    {
      cookie: staff.cookie,
      method: 'PATCH',
      body: { currency: 'ZAR', vatRateBps: 1500, discountCents: 40000 },
    },
  );
  assert.equal(calculated.data.subtotalCents, 400000);
  assert.equal(calculated.data.discountCents, 40000);
  assert.equal(calculated.data.vatBaseCents, 360000);
  assert.equal(calculated.data.vatCents, 54000);
  assert.equal(calculated.data.totalCents, 414000);
  assert.equal(calculated.data.approved, false);
  assert.equal(calculated.data.termsVersion, null);
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { currency: null },
      })
    ).status,
    400,
  );
  for (const currency of ['JPY', 'KWD']) {
    const updated = await ctx.call(
      '/api/company/admin/quotes/' + draft.data.id,
      {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { currency },
      },
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.data.currency, currency);
    assert.equal(updated.data.subtotalCents, 400000);
    assert.equal(updated.data.totalCents, 414000);
  }
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { currency: 'ZZZ' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
      })
    ).data.currency,
    'KWD',
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { discountCents: 400001 },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id + '/send', {
        cookie: staff.cookie,
      })
    ).status,
    404,
  );
  const readonly = await ctx.user('company-reader');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'management_readonly',?)",
    )
    .run(readonly.id, new Date().toISOString());
  const readonlyQueue = await ctx.call('/api/company/admin', {
    cookie: readonly.cookie,
  });
  assert.equal(readonlyQueue.status, 200);
  assert.equal(readonlyQueue.data.restricted, true);
  assert.equal(readonlyQueue.data.enquiries.length, 0);
  const readonlySummary = await ctx.call('/api/company/admin/summary', {
    cookie: readonly.cookie,
  });
  assert.equal(readonlySummary.status, 200);
  assert.equal(Object.hasOwn(readonlySummary.data, 'recentActivity'), false);
  assert.equal(
    Object.hasOwn(readonlySummary.data, 'pendingNotificationRows'),
    false,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/customers', {
        cookie: readonly.cookie,
      })
    ).status,
    403,
  );
  assert.equal(
    (await ctx.call('/api/company/admin/quotes', { cookie: readonly.cookie }))
      .status,
    403,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/quotes/' + draft.data.id + '/versions',
        { cookie: readonly.cookie },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/quotes/' + draft.data.id + '/draft.pdf',
        { cookie: readonly.cookie },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + draft.data.id, {
        cookie: readonly.cookie,
        method: 'PATCH',
        body: { title: 'Blocked edit' },
      })
    ).status,
    403,
  );
  const technician = await ctx.user('company-technician');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'technical',?)",
    )
    .run(technician.id, new Date().toISOString());
  assert.equal(
    (
      await ctx.call('/api/company/admin/enquiries/' + created.data.id, {
        cookie: staff.cookie,
        method: 'PATCH',
        body: { assignedTo: technician.id },
      })
    ).status,
    200,
  );
  assert.equal(
    (await ctx.call('/api/company/admin', { cookie: technician.cookie })).data
      .enquiries.length,
    1,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/summary', {
        cookie: technician.cookie,
      })
    ).data.assignedEnquiries,
    0,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/enquiries/' + created.data.id + '/notes',
        { cookie: technician.cookie },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/enquiries/' + other.lastInsertRowid + '/notes',
        { cookie: technician.cookie },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/enquiries/' + created.data.id + '/notes',
        { cookie: readonly.cookie },
      )
    ).status,
    403,
  );
  const root = await ctx.user('company-root');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
    )
    .run(root.id, new Date().toISOString());
  assert.equal(
    (await ctx.call('/api/company/admin/staff', { cookie: root.cookie })).data
      .canChangeRoles,
    true,
  );
  assert.equal(
    (await ctx.call('/api/company/admin/staff', { cookie: staff.cookie }))
      .status,
    403,
  );
  const rootTwo = await ctx.user('company-root-two');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
    )
    .run(rootTwo.id, new Date().toISOString());
  const competing = await Promise.all([
    ctx.call('/api/company/admin/staff/' + rootTwo.id + '/role', {
      cookie: root.cookie,
      method: 'PUT',
      body: { role: 'admin' },
    }),
    ctx.call('/api/company/admin/staff/' + root.id + '/role', {
      cookie: rootTwo.cookie,
      method: 'PUT',
      body: { role: 'admin' },
    }),
  ]);
  assert.deepEqual(competing.map((result) => result.status).sort(), [200, 403]);
  const activeRootId = ctx.db
    .prepare("SELECT uid FROM company_roles WHERE role='super_admin'")
    .get().uid;
  const activeRoot = activeRootId === root.id ? root : rootTwo;
  const suspendedRoot = await ctx.user('company-suspended-root');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
    )
    .run(suspendedRoot.id, new Date().toISOString());
  ctx.db
    .prepare('UPDATE users SET disabled_at=? WHERE id=?')
    .run(new Date().toISOString(), suspendedRoot.id);
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + activeRoot.id + '/role', {
        cookie: activeRoot.cookie,
        method: 'PUT',
        body: { role: 'admin' },
      })
    ).status,
    409,
    'suspended super-admin accounts must not count toward the active safeguard',
  );
  assert.throws(
    () => assignCompanyRole(ctx.db, activeRoot.id, 'admin'),
    /last super administrator cannot be removed/,
  );
  const revocable = await ctx.user('revocable-staff');
  const offline = await ctx.user('offline-bootstrap');
  assignCompanyRole(ctx.db, offline.id, 'technical');
  assert.equal(
    ctx.db
      .prepare('SELECT source FROM company_role_history WHERE target_uid=?')
      .get(offline.id).source,
    'offline_bootstrap',
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + revocable.id + '/role', {
        cookie: staff.cookie,
        method: 'PUT',
        body: { role: 'technical' },
      })
    ).status,
    403,
  );
  const oversizedStaffRoleUpdate = await ctx.call(
    '/api/company/admin/staff/' + revocable.id + '/role',
    {
      cookie: activeRoot.cookie,
      method: 'PUT',
      body: { role: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedStaffRoleUpdate.status, 413);
  assert.equal(
    oversizedStaffRoleUpdate.data.error,
    'Staff role update request is too large.',
  );
  const changedRole = await ctx.call(
    '/api/company/admin/staff/' + revocable.id + '/role',
    { cookie: activeRoot.cookie, method: 'PUT', body: { role: 'technical' } },
  );
  assert.deepEqual(changedRole.data, {
    id: revocable.id,
    role: 'technical',
    changed: true,
  });
  assert.equal(
    ctx.db
      .prepare('SELECT new_role FROM company_role_history WHERE target_uid=?')
      .get(revocable.id).new_role,
    'technical',
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/staff/' + activeRoot.id + '/role', {
        cookie: activeRoot.cookie,
        method: 'PUT',
        body: { role: 'admin' },
      })
    ).status,
    409,
  );
  assert.throws(
    () => assignCompanyRole(ctx.db, activeRoot.id, 'admin'),
    /last super administrator cannot be removed/,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/staff/' + activeRoot.id + '/sessions/revoke',
        { cookie: activeRoot.cookie, body: {} },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/staff/' + revocable.id + '/sessions/revoke',
        { cookie: staff.cookie, body: {} },
      )
    ).status,
    403,
  );
  const oversizedSessionRevocation = await ctx.call(
    '/api/company/admin/staff/' + revocable.id + '/sessions/revoke',
    {
      cookie: activeRoot.cookie,
      body: { reason: 'x'.repeat(16 * 1024) },
    },
  );
  assert.equal(oversizedSessionRevocation.status, 413);
  assert.equal(
    oversizedSessionRevocation.data.error,
    'Staff session revocation request is too large.',
  );
  const revoked = await ctx.call(
    '/api/company/admin/staff/' + revocable.id + '/sessions/revoke',
    { cookie: activeRoot.cookie, body: {} },
  );
  assert.deepEqual(revoked.data, { id: revocable.id, revokedSessions: 1 });
  assert.equal(
    (await ctx.call('/api/session', { cookie: revocable.cookie })).data
      .username,
    null,
  );
  for (let i = 0; i < 3; i++)
    assert.equal(
      (
        await ctx.call('/api/company/enquiries', {
          body: {
            ...submission,
            requirements: 'invalid ' + i,
            privacyNoticeVersion: 'wrong',
          },
        })
      ).status,
      400,
    );
  assert.equal(
    (await ctx.call('/api/company/enquiries', { body: submission })).status,
    429,
  );
  assert.equal(
    ctx.db
      .prepare(
        'SELECT COUNT(*) n FROM company_customer_communications WHERE customer_id=?',
      )
      .get(converted.data.customerId).n,
    1,
  );
  assert.equal(
    ctx.db
      .prepare(
        'SELECT COUNT(*) n FROM company_customer_contacts WHERE customer_id=?',
      )
      .get(converted.data.customerId).n,
    1,
  );
  ctx.db
    .prepare('DELETE FROM company_customers WHERE id=?')
    .run(converted.data.customerId);
  assert.equal(
    ctx.db
      .prepare(
        'SELECT COUNT(*) n FROM company_customer_communications WHERE customer_id=?',
      )
      .get(converted.data.customerId).n,
    0,
  );
  assert.equal(
    ctx.db
      .prepare(
        'SELECT COUNT(*) n FROM company_customer_contacts WHERE customer_id=?',
      )
      .get(converted.data.customerId).n,
    0,
  );
});

test('dashboard outstanding actions count open unarchived enquiries for management and assigned staff', async (t) => {
  const ctx = await start(t),
    admin = await ctx.user('dashboard-actions-admin'),
    technician = await ctx.user('dashboard-actions-tech');
  const quoteStatusPlan = ctx.db
    .prepare(
      'EXPLAIN QUERY PLAN SELECT status,COUNT(*) count FROM company_quotes GROUP BY status',
    )
    .all()
    .map((row) => row.detail)
    .join('\n');
  assert.match(
    quoteStatusPlan,
    /USING COVERING INDEX company_quotes_status_created/,
  );
  assert.doesNotMatch(quoteStatusPlan, /USE TEMP B-TREE FOR GROUP BY/);
  const filteredQuotePlan = ctx.db
    .prepare(
      "EXPLAIN QUERY PLAN SELECT q.id,q.reference,q.title,q.status,q.currency,q.vat_rate_bps,q.discount_cents,q.subtotal_cents,q.vat_cents,q.total_cents,q.expires_on,q.created_at,c.id,c.name FROM company_quotes q JOIN company_customers c ON c.id=q.customer_id WHERE q.status='draft' ORDER BY q.created_at DESC,q.id DESC LIMIT 100",
    )
    .all()
    .map((row) => row.detail)
    .join('\n');
  assert.match(filteredQuotePlan, /USING INDEX company_quotes_status_created/);
  assert.doesNotMatch(filteredQuotePlan, /USE TEMP B-TREE FOR ORDER BY/);
  const createdAt = new Date().toISOString(),
    expiry = '2099-01-01T00:00:00.000Z';
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'admin',?)",
    )
    .run(admin.id, createdAt);
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'technical',?)",
    )
    .run(technician.id, createdAt);
  const addEnquiry = (reference, status, assignedTo = null) =>
    ctx.db
      .prepare(
        'INSERT INTO company_enquiries(reference,name,email,service,goal,status,assigned_to,privacy_notice_version,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      )
      .run(
        reference,
        reference,
        reference.toLowerCase() + '@example.test',
        'Testing',
        'Synthetic dashboard test',
        status,
        assignedTo,
        'test-notice-1',
        expiry,
        createdAt,
        createdAt,
      );
  addEnquiry('TB-DASH-NEW', 'new');
  addEnquiry('TB-DASH-PROGRESS', 'in_progress', technician.id);
  addEnquiry('TB-DASH-WAITING', 'waiting');
  addEnquiry('TB-DASH-CLOSED', 'closed');
  const archived = addEnquiry('TB-DASH-ARCHIVED', 'new', technician.id);
  ctx.db
    .prepare('UPDATE company_enquiries SET archived_at=? WHERE id=?')
    .run(createdAt, archived.lastInsertRowid);

  const summary = await ctx.call('/api/company/admin/summary', {
    cookie: admin.cookie,
  });
  assert.equal(summary.data.outstandingActions, 3);
  const technicalSummary = await ctx.call('/api/company/admin/summary', {
    cookie: technician.cookie,
  });
  assert.deepEqual(Object.keys(technicalSummary.data).sort(), [
    'assignedEnquiries',
    'outstandingActions',
    'role',
  ]);
  assert.equal(technicalSummary.data.assignedEnquiries, 1);
  assert.equal(technicalSummary.data.outstandingActions, 1);
});

test('company enquiry intake is disabled unless explicitly configured', async (t) => {
  const ctx = await start(t);
  const health = await ctx.call('/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(health.data, { status: 'ok' });
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(
    (await ctx.call('/api/company/enquiries/config')).data.enabled,
    false,
  );
  assert.equal(
    (await ctx.call('/api/company/enquiries', { body: {} })).status,
    503,
  );
});

test('quote calculations accept the safe-integer limit and reject subtotal or VAT overflow', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  const enquiry = await ctx.call('/api/company/enquiries', {
    body: {
      name: 'Boundary Test',
      email: 'boundary@example.test',
      phone: '',
      service: 'Web Development',
      goal: 'Build something new',
      business: 'Boundary Test Co',
      budget: 'Not yet determined',
      requirements: 'Synthetic arithmetic test only',
      privacyAcknowledged: true,
      privacyNoticeVersion: 'test-notice-1',
    },
  });
  assert.equal(enquiry.status, 201);
  const staff = await ctx.user('quote-boundary-staff');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(staff.id, new Date().toISOString());
  const converted = await ctx.call(
    '/api/company/admin/enquiries/' + enquiry.data.id,
    { cookie: staff.cookie, method: 'PATCH', body: { status: 'converted' } },
  );
  assert.equal(converted.status, 200);
  const quoteUrl =
    '/api/company/admin/customers/' + converted.data.customerId + '/quotes';
  const boundaryLines = [
    {
      description: 'Primary amount',
      quantityMilli: 1000,
      unitPriceCents: 9_000_000_000_000_000,
    },
    {
      description: 'Remainder',
      quantityMilli: 1000,
      unitPriceCents: 7_199_254_740_991,
    },
  ];
  const exactLimit = await ctx.call(quoteUrl, {
    cookie: staff.cookie,
    body: {
      title: 'Safe integer limit',
      currency: 'ZAR',
      vatRateBps: 0,
      lineItems: boundaryLines,
    },
  });
  assert.equal(exactLimit.status, 201, JSON.stringify(exactLimit.data));
  assert.equal(exactLimit.data.subtotalCents, Number.MAX_SAFE_INTEGER);
  assert.equal(exactLimit.data.vatCents, 0);
  assert.equal(exactLimit.data.totalCents, Number.MAX_SAFE_INTEGER);

  const subtotalOverflow = await ctx.call(quoteUrl, {
    cookie: staff.cookie,
    body: {
      title: 'Subtotal overflow',
      currency: 'ZAR',
      vatRateBps: 0,
      lineItems: [
        ...boundaryLines,
        {
          description: 'One more cent',
          quantityMilli: 1000,
          unitPriceCents: 1,
        },
      ],
    },
  });
  assert.equal(subtotalOverflow.status, 400);

  const vatOverflow = await ctx.call(quoteUrl, {
    cookie: staff.cookie,
    body: {
      title: 'VAT overflow',
      currency: 'ZAR',
      vatRateBps: 1,
      lineItems: boundaryLines,
    },
  });
  assert.equal(vatOverflow.status, 400);
});

test('quote review status is a reversible audited internal workflow', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  const enquiry = await ctx.call('/api/company/enquiries', {
    body: {
      name: 'Review Workflow Fixture',
      email: 'review@example.test',
      phone: '',
      service: 'Web Development',
      goal: 'Build something new',
      business: 'Review Fixture Ltd',
      budget: '',
      requirements: 'Synthetic quote review workflow test.',
      privacyAcknowledged: true,
      privacyNoticeVersion: 'test-notice-1',
    },
  });
  assert.equal(enquiry.status, 201);
  const manager = await ctx.user('quote-review-manager');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'sales',?)",
    )
    .run(manager.id, new Date().toISOString());
  const converted = await ctx.call(
    '/api/company/admin/enquiries/' + enquiry.data.id,
    {
      cookie: manager.cookie,
      method: 'PATCH',
      body: { status: 'converted' },
    },
  );
  assert.equal(converted.status, 200);
  const created = await ctx.call(
    '/api/company/admin/customers/' + converted.data.customerId + '/quotes',
    {
      cookie: manager.cookie,
      body: {
        title: 'Synthetic review fixture',
        currency: 'ZAR',
        vatRateBps: 0,
        lineItems: [
          {
            description: 'Synthetic work',
            quantityMilli: 1000,
            unitPriceCents: 10000,
          },
        ],
      },
    },
  );
  assert.equal(created.status, 201);
  const statusPath = '/api/company/admin/quotes/' + created.data.id + '/status',
    changeStatus = (status, cookie = manager.cookie, body = { status }) =>
      ctx.call(statusPath, { cookie, method: 'PATCH', body });
  assert.equal(
    (
      await ctx.call(statusPath, {
        method: 'PATCH',
        body: { status: 'review' },
      })
    ).status,
    401,
  );
  const reader = await ctx.user('quote-review-reader');
  ctx.db
    .prepare(
      "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'management_readonly',?)",
    )
    .run(reader.id, new Date().toISOString());
  assert.equal((await changeStatus('review', reader.cookie)).status, 403);
  assert.equal((await changeStatus('approved')).status, 400);
  assert.equal(
    (
      await changeStatus('review', manager.cookie, {
        status: 'review',
        extra: 1,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await changeStatus('review', manager.cookie, {
        status: 'review',
        extra: 'x'.repeat(9 * 1024),
      })
    ).status,
    413,
  );
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/999999/status', {
        cookie: manager.cookie,
        method: 'PATCH',
        body: { status: 'review' },
      })
    ).status,
    404,
  );
  const submitted = await changeStatus('review');
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.status, 'review');
  assert.equal(submitted.data.approved, false);
  assert.equal(submitted.data.termsVersion, null);
  assert.equal(
    ctx.db
      .prepare('SELECT status FROM company_quotes WHERE id=?')
      .get(created.data.id).status,
    'review',
  );
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid=? AND action='quote.review_requested' AND entity_id=?",
      )
      .get(manager.id, created.data.id).n,
    1,
  );
  assert.equal((await changeStatus('review')).status, 409);
  assert.equal(
    (
      await ctx.call('/api/company/admin/quotes/' + created.data.id, {
        cookie: manager.cookie,
        method: 'PATCH',
        body: { title: 'Must return to draft before editing' },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await ctx.call(
        '/api/company/admin/quotes/' + created.data.id + '/draft.pdf',
        { cookie: manager.cookie },
      )
    ).status,
    404,
  );
  const returned = await changeStatus('draft');
  assert.equal(returned.status, 200);
  assert.equal(returned.data.status, 'draft');
  assert.equal(returned.data.approved, false);
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE actor_uid=? AND action='quote.review_returned_to_draft' AND entity_id=?",
      )
      .get(manager.id, created.data.id).n,
    1,
  );
  ctx.db.exec(
    `CREATE TRIGGER ignore_quote_review BEFORE UPDATE ON company_quotes WHEN OLD.id=${created.data.id} BEGIN SELECT RAISE(IGNORE); END`,
  );
  const auditBeforeConflict = ctx.db
    .prepare(
      "SELECT COUNT(*) n FROM company_audit_log WHERE entity_type='quote' AND entity_id=?",
    )
    .get(created.data.id).n;
  assert.equal((await changeStatus('review')).status, 409);
  assert.equal(
    ctx.db
      .prepare(
        "SELECT COUNT(*) n FROM company_audit_log WHERE entity_type='quote' AND entity_id=?",
      )
      .get(created.data.id).n,
    auditBeforeConflict,
  );
});

test('browser: staff converts an enquiry and creates an unapproved quote draft', async (t) => {
  const ctx = await start(t, { enquiryEnabled: true });
  const { chromium } = await import('playwright');
  const { existsSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const staff = await ctx.user('admin-ui-user');
    ctx.db
      .prepare(
        "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'super_admin',?)",
      )
      .run(staff.id, new Date().toISOString());
    const tech = await ctx.user('admin-ui-tech');
    ctx.db
      .prepare(
        "INSERT INTO company_roles(uid,role,created_at) VALUES(?,'technical',?)",
      )
      .run(tech.id, new Date().toISOString());
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(ctx.origin + '/contact/');
    await page.getByLabel('Your name').fill('UI Prospect');
    await page.getByLabel('Choose a service').selectOption('Web Development');
    await page
      .getByLabel('Choose a project goal')
      .selectOption('Build something new');
    await page.getByLabel('Email address').fill('ui-prospect@example.test');
    await page.locator('input[name="privacyAcknowledged"]').check();
    const contactSubmit = page.locator('#enquiry-form [type="submit"]');
    await page.waitForFunction(
      () => !document.querySelector('#enquiry-form [type="submit"]').disabled,
    );
    assert.match(await contactSubmit.innerText(), /Send enquiry/);
    await contactSubmit.click();
    await page.getByText(/Your enquiry reference is TB-/).waitFor();
    await page
      .getByText('Your enquiry will be submitted to TitanByte.')
      .waitFor();
    assert.equal(
      ctx.db.prepare('SELECT COUNT(*) n FROM company_enquiries').get().n,
      1,
    );
    await context.addCookies([
      {
        name: 'tb_session',
        value: staff.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    await page.goto(ctx.origin + '/admin/');
    await page.getByText('Live data from the TitanByte database.').waitFor();
    await page.locator('#staff-section').waitFor({ state: 'visible' });
    assert.equal(
      await page
        .locator('#staff-list article')
        .filter({ hasText: 'admin-ui-user' })
        .locator('[data-revoke]')
        .isDisabled(),
      true,
    );
    const enquiry = page.locator('#enquiry-list article').first();
    await enquiry
      .getByLabel(/Assignee for/)
      .selectOption({ label: 'admin-ui-tech' });
    await enquiry.getByLabel(/Status for/).selectOption('converted');
    await enquiry.getByRole('button', { name: 'Save update' }).click();
    await page
      .locator('#customer-list h3')
      .filter({ hasText: 'UI Prospect' })
      .waitFor();
    const customerSearch = page.locator('#customer-search'),
      customerStatus = page.locator('#customer-status');
    await customerStatus.selectOption('active');
    await page
      .locator('#customer-list')
      .getByText('No CRM records match these filters.')
      .waitFor();
    await customerStatus.selectOption('prospect');
    await page
      .locator('#customer-list h3')
      .filter({ hasText: 'UI Prospect' })
      .waitFor();
    let releaseSlowCustomerSearch, startSlowCustomerSearch;
    const slowCustomerSearchStarted = new Promise((resolve) => {
      startSlowCustomerSearch = resolve;
    });
    await page.route(
      /\/api\/company\/admin\/customers\?q=slow-customer&status=prospect$/,
      async (route) => {
        startSlowCustomerSearch();
        await new Promise((resolve) => {
          releaseSlowCustomerSearch = resolve;
        });
        await route.continue();
      },
    );
    const slowCustomerResponse = page.waitForResponse((response) =>
      response.url().endsWith('?q=slow-customer&status=prospect'),
    );
    await customerSearch.fill('slow-customer');
    await slowCustomerSearchStarted;
    await customerSearch.fill('UI Prospect');
    await page
      .locator('#customer-list h3')
      .filter({ hasText: 'UI Prospect' })
      .waitFor();
    releaseSlowCustomerSearch();
    await slowCustomerResponse;
    await page.waitForTimeout(50);
    assert.equal(
      await page
        .locator('#customer-list')
        .getByText('No CRM records match these filters.')
        .count(),
      0,
    );
    await page.unroute(
      /\/api\/company\/admin\/customers\?q=slow-customer&status=prospect$/,
    );
    await page.getByLabel('Include archived enquiries').check();
    const archivedRow = page.locator('#enquiry-list article').first();
    await archivedRow.locator('[data-archive]').click();
    await archivedRow
      .getByRole('button', { name: 'Restore from archive' })
      .waitFor();
    const customerRefresh = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        response.url().includes('/api/company/admin/customers'),
    );
    await archivedRow.locator('[data-archive]').click();
    await archivedRow.getByRole('button', { name: 'Archive' }).waitFor();
    await customerRefresh;
    const customer = page
      .locator('#customer-list article')
      .filter({ hasText: 'UI Prospect' });
    await customer.locator('details').first().locator('summary').click();
    const communications = customer.locator('[data-customer-communications]');
    await communications.locator('summary').click();
    const communicationForm = communications.locator(
      '[data-communication-form]',
    );
    await communicationForm.locator('[name="channel"]').selectOption('phone');
    await communicationForm
      .locator('[name="summary"]')
      .fill('Synthetic browser call recap');
    await communicationForm
      .getByRole('button', { name: 'Log communication' })
      .click();
    await communicationForm
      .getByRole('status')
      .getByText('Communication logged. No email was sent.')
      .waitFor();
    await communications
      .getByText(/inbound phone · admin-ui-user · Synthetic browser call recap/)
      .waitFor();
    const contacts = customer.locator('[data-customer-contacts]');
    await contacts.locator('summary').click();
    const contactForm = contacts.locator('[data-contact-form]');
    await contactForm.locator('[name="name"]').fill('UI secondary contact');
    await contactForm
      .locator('[name="contactTitle"]')
      .fill('Project coordinator');
    await contactForm.locator('[name="email"]').fill('ui-contact@example.test');
    await contactForm.getByRole('button', { name: 'Add contact' }).click();
    await contactForm.getByRole('status').getByText('Contact added.').waitFor();
    const contactCard = contacts.locator('article').first();
    await contactCard
      .getByRole('heading', { name: 'UI secondary contact' })
      .waitFor();
    await contactCard
      .locator('[name="contactTitle"]')
      .fill('Account coordinator');
    await contactCard.getByRole('button', { name: 'Save contact' }).click();
    await page.waitForFunction(
      () =>
        document.querySelector(
          '[data-customer-contacts] article [name="contactTitle"]',
        )?.value === 'Account coordinator',
    );
    page.once('dialog', (dialog) => dialog.accept());
    await contacts.getByRole('button', { name: 'Remove contact' }).click();
    await contacts.getByText('No additional contacts are recorded.').waitFor();
    await customer
      .locator('[data-customer-edit] [name="business"]')
      .fill('UI Prospect Updated');
    await customer
      .getByRole('button', { name: 'Save customer details' })
      .click();
    await customer
      .locator('[data-customer-status]')
      .getByText('Customer details saved and audited.')
      .waitFor();
    const projects = customer.locator('[data-projects]');
    await projects.locator('summary').click();
    await projects.getByRole('button', { name: 'New project' }).click();
    const projectForm = projects.locator('[data-project-form]');
    await projectForm.getByLabel('Project title').fill('UI discovery project');
    await projectForm
      .locator('textarea[name="description"]')
      .fill('Synthetic browser test project');
    await projectForm.getByRole('button', { name: 'Create project' }).click();
    await projects.locator('article').first().waitFor();
    const projectCard = projects.locator('article').first();
    await projectCard.locator('[name="title"]').fill('UI discovery updated');
    await projectCard
      .locator('[name="description"]')
      .fill('Updated from the staff dashboard');
    await projectCard.locator('select').selectOption('active');
    await projectCard.getByRole('button', { name: 'Save project' }).click();
    await projectCard
      .getByRole('status')
      .getByText('Project updated.')
      .waitFor();
    const newQuoteButton = customer.getByRole('button', {
      name: 'New quote draft',
    });
    await newQuoteButton.click();
    await customer.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await newQuoteButton.isEnabled(), true);
    await newQuoteButton.click();
    const form = customer.locator('form');
    await form.getByLabel('Draft title').fill('Internal website estimate');
    const quoteCurrency = form.getByLabel('Currency code (optional)');
    await form.getByLabel('VAT rate in basis points (optional)').fill('1500');
    await form
      .getByLabel('Discount amount in minor units (optional)')
      .fill('25000');
    const quoteExpiry = new Date(Date.now() + 86400000)
      .toISOString()
      .slice(0, 10);
    await form.getByLabel('Draft expiry (optional)').fill(quoteExpiry);
    await form.locator('input[name="description"]').fill('Initial discovery');
    await form.getByLabel('Quantity').fill('1.5');
    await form
      .getByLabel('Unit price in minor units (optional)')
      .fill('250000');
    await form.getByRole('button', { name: 'Save draft' }).click();
    await form
      .getByRole('status')
      .getByText('Choose a currency before entering line prices.')
      .waitFor();
    assert.equal(
      await page.locator('#quote-list article').count(),
      0,
      'a priced quote without currency should not be submitted',
    );
    await quoteCurrency.fill('JPY');
    await form.getByRole('button', { name: 'Save draft' }).click();
    await page
      .locator('#quote-list')
      .getByText('Internal website estimate')
      .waitFor();
    assert.match(
      await page.locator('#quote-list article').first().innerText(),
      /JP¥\s*402\s*500/,
    );
    const quoteSearch = page.locator('#quote-search'),
      quoteStatus = page.locator('#quote-status');
    let releaseSlowSearch, startSlowSearch;
    const slowSearchStarted = new Promise((resolve) => {
      startSlowSearch = resolve;
    });
    await page.route(
      /\/api\/company\/admin\/quotes\?q=slow-query$/,
      async (route) => {
        startSlowSearch();
        await new Promise((resolve) => {
          releaseSlowSearch = resolve;
        });
        await route.continue();
      },
    );
    const slowSearchResponse = page.waitForResponse((response) =>
      response.url().endsWith('?q=slow-query'),
    );
    await quoteSearch.fill('slow-query');
    await slowSearchStarted;
    await quoteSearch.fill('Internal website estimate');
    await page
      .locator('#quote-list')
      .getByText('Internal website estimate')
      .waitFor();
    releaseSlowSearch();
    await slowSearchResponse;
    await page.waitForTimeout(50);
    assert.equal(
      await page
        .locator('#quote-list')
        .getByText('No quote drafts match these filters.')
        .count(),
      0,
    );
    await page.unroute(/\/api\/company\/admin\/quotes\?q=slow-query$/);
    await quoteStatus.selectOption('review');
    await page
      .locator('#quote-list')
      .getByText('No quote drafts match these filters.')
      .waitFor();
    await quoteStatus.selectOption('draft');
    await page
      .locator('#quote-list')
      .getByText('Internal website estimate')
      .waitFor();
    assert.deepEqual(
      {
        ...ctx.db
          .prepare(
            'SELECT currency,vat_rate_bps,discount_cents,subtotal_cents,vat_cents,total_cents,expires_on FROM company_quotes',
          )
          .get(),
      },
      {
        currency: 'JPY',
        vat_rate_bps: 1500,
        discount_cents: 25000,
        subtotal_cents: 375000,
        vat_cents: 52500,
        total_cents: 402500,
        expires_on: quoteExpiry,
      },
    );
    await customer.locator('[data-customer-quotes] summary').click();
    await customer
      .locator('[data-customer-quote-list]')
      .getByText(/Internal website estimate/)
      .waitFor();
    await customer.locator('[data-customer-activity] summary').click();
    await customer
      .locator('[data-customer-activity-list]')
      .getByText(/quote.draft_created/)
      .waitFor();
    assert.match(
      await page.locator('#quote-list').innerText(),
      /not approved and cannot be sent/,
    );
    await quoteStatus.selectOption('');
    await page
      .locator('#quote-list')
      .getByText(/UI Prospect · draft ·/)
      .waitFor();
    const quoteCard = page.locator('#quote-list article').first();
    const quoteId = ctx.db
      .prepare('SELECT id FROM company_quotes WHERE title=?')
      .get('Internal website estimate').id;
    const reviewTransition = page.waitForResponse(
      (response) =>
        response
          .url()
          .includes(`/api/company/admin/quotes/${quoteId}/status`) &&
        response.request().method() === 'PATCH',
    );
    await quoteCard
      .getByRole('button', { name: 'Mark ready for internal review' })
      .click();
    const reviewedResponse = await reviewTransition;
    assert.equal(reviewedResponse.status(), 200);
    assert.equal((await reviewedResponse.json()).status, 'review');
    assert.equal(
      ctx.db
        .prepare('SELECT status FROM company_quotes WHERE id=?')
        .get(quoteId).status,
      'review',
    );
    const reviewedCard = page.locator('#quote-list article').first();
    await reviewedCard.getByText(/UI Prospect · review ·/).waitFor();
    assert.match(await reviewedCard.innerText(), /· review ·/);
    assert.equal(await reviewedCard.locator('[data-edit]').count(), 0);
    assert.equal(await reviewedCard.locator('[data-pdf]').count(), 0);
    const returnTransition = page.waitForResponse(
      (response) =>
        response
          .url()
          .includes(`/api/company/admin/quotes/${quoteId}/status`) &&
        response.request().method() === 'PATCH',
    );
    await reviewedCard.getByRole('button', { name: 'Return to draft' }).click();
    assert.equal((await returnTransition).status(), 200);
    const quoteCardAfterReview = page.locator('#quote-list article').first();
    await quoteCardAfterReview.getByText(/UI Prospect · draft ·/).waitFor();
    assert.match(await quoteCardAfterReview.innerText(), /· draft ·/);
    await quoteCard.getByRole('button', { name: 'Edit draft' }).click();
    const edit = quoteCard.locator('form');
    await edit.getByRole('button', { name: 'Add line item' }).click();
    await edit.getByLabel('Description').nth(1).fill('Optional maintenance');
    await edit.getByLabel('Quantity').nth(1).fill('2');
    await edit
      .getByLabel('Unit price in minor units (optional)')
      .nth(1)
      .fill('50000');
    const quoteEditResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        response.url().includes('/api/company/admin/quotes/'),
    );
    await edit.getByRole('button', { name: 'Save draft' }).click();
    await quoteEditResponse;
    await page
      .locator('#quote-list')
      .getByText('Internal website estimate')
      .waitFor();
    assert.deepEqual(
      {
        ...ctx.db
          .prepare(
            'SELECT currency,vat_rate_bps,discount_cents,subtotal_cents,vat_cents,total_cents,expires_on FROM company_quotes',
          )
          .get(),
      },
      {
        currency: 'JPY',
        vat_rate_bps: 1500,
        discount_cents: 25000,
        subtotal_cents: 475000,
        vat_cents: 67500,
        total_cents: 517500,
        expires_on: quoteExpiry,
      },
    );
    await quoteCard.getByRole('button', { name: 'Version history' }).click();
    const versionHistory = quoteCard.locator('[data-version-history]');
    await versionHistory.locator('details').first().waitFor();
    for (const version of await versionHistory.locator('details').all())
      await version.locator('summary').click();
    assert.match(await versionHistory.innerText(), /Initial discovery/);
    assert.match(await versionHistory.innerText(), /Optional maintenance/);
    const originalVersion = versionHistory.locator('details').nth(1);
    page.once('dialog', (dialog) => dialog.accept());
    const restoreResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/restore'),
    );
    await originalVersion
      .getByRole('button', { name: 'Restore as current draft' })
      .click();
    assert.equal((await restoreResponse).status(), 200);
    await page
      .locator('#admin-status')
      .getByText('Saved version restored as a new draft version.')
      .waitFor();
    assert.equal(
      ctx.db.prepare('SELECT subtotal_cents FROM company_quotes').get()
        .subtotal_cents,
      375000,
    );
    assert.equal(
      ctx.db.prepare('SELECT COUNT(*) n FROM company_quote_versions').get().n,
      3,
    );
    const pdfCard = page.locator('#quote-list article').first(),
      creditsBefore = ctx.db
        .prepare('SELECT COUNT(*) n FROM credit_exports WHERE uid=?')
        .get(staff.id).n;
    const pdfResponse = page.waitForResponse((response) =>
      response.url().endsWith(`/quotes/${quoteId}/draft.pdf`),
    );
    const pdfDownload = page.waitForEvent('download');
    await pdfCard
      .getByRole('button', { name: 'Download internal draft PDF' })
      .click();
    assert.equal((await pdfResponse).status(), 200);
    const downloaded = await pdfDownload;
    assert.match(downloaded.suggestedFilename(), /^DRAFT-TB-[A-F0-9-]+\.pdf$/);
    assert.equal(
      readFileSync(await downloaded.path())
        .subarray(0, 5)
        .toString(),
      '%PDF-',
    );
    assert.equal(
      ctx.db
        .prepare('SELECT COUNT(*) n FROM credit_exports WHERE uid=?')
        .get(staff.id).n,
      creditsBefore,
    );
    assert.equal(
      ctx.db
        .prepare(
          "SELECT COUNT(*) n FROM company_audit_log WHERE action='quote.draft_pdf_generated'",
        )
        .get().n,
      1,
    );
    let techCard = page
      .locator('#staff-list article')
      .filter({ hasText: 'admin-ui-tech' });
    await techCard.getByRole('button', { name: 'Suspend account' }).click();
    await page
      .locator('#staff-list article')
      .filter({ hasText: 'admin-ui-tech' })
      .getByText(/suspended/)
      .waitFor();
    const enquiryId = ctx.db
      .prepare('SELECT id FROM company_enquiries LIMIT 1')
      .get().id;
    assert.equal(
      (
        await ctx.call('/api/company/admin/enquiries/' + enquiryId, {
          cookie: staff.cookie,
          method: 'PATCH',
          body: { assignedTo: tech.id },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await ctx.call('/api/company/admin/enquiries/' + enquiryId, {
          cookie: staff.cookie,
          method: 'PATCH',
          body: { note: 'Synthetic follow-up while assignee is suspended' },
        })
      ).status,
      200,
    );
    techCard = page
      .locator('#staff-list article')
      .filter({ hasText: 'admin-ui-tech' });
    await techCard.getByRole('button', { name: 'Reactivate account' }).click();
    await page
      .locator('#staff-list article')
      .filter({ hasText: 'admin-ui-tech' })
      .getByText(/active/)
      .waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      'Admin page should not overflow a 390px viewport.',
    );
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
  }
});
const route = '/api/studio';
const api = (ctx, user, path, body, method) =>
  ctx.call(route + path, { cookie: user.cookie, body, method });
const business = async (ctx, user, name) => {
  const result = await api(ctx, user, '/businesses', {
    name,
    address: '1 Main Road',
    vat: true,
    vatId: '4123456789',
    rate: 15,
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return '/businesses/' + result.data.id;
};
const doc = async (ctx, user, path, overrides = {}) => {
  const result = await api(ctx, user, path + '/documents', {
    ...body,
    ...overrides,
  });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return result.data;
};

test('integer decimal arithmetic and inclusive, zero-rated and exempt VAT', () => {
  const input = normalize({
    vat: true,
    rate: 15,
    taxMode: 'inclusive',
    items: [
      { quantity: 1, price: 115 },
      { quantity: 1, price: 25, tax: 'zero' },
      { quantity: 1, price: 10, tax: 'exempt' },
    ],
  });
  assert.deepEqual(totals(input), {
    lines: [11500, 2500, 1000],
    subtotal: 13500,
    tax: 1500,
    total: 15000,
  });
  assert.equal(
    totals(normalize({ items: [{ quantity: 1.005, price: 1 }] })).total,
    101,
  );
});
test('CSV and Excel encode hostile spreadsheet text without formulas', () => {
  assert.match(csv([[' =1', '@SUM(A1)']]), /' =1/);
  const files = unzipSync(xlsx([['=1', '> &'], [1]]));
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /<c t="inlineStr"><is><t xml:space="preserve">=1/);
  assert.doesNotMatch(sheet, /<f>/);
});
test('workspace entitlements, payments, VAT, scheduling, history and account boundaries', async (t) => {
  const ctx = await start(t, { worker: true, legacy: true });
  const { db } = ctx;
  const free = await ctx.user('free-account');
  const starter = await ctx.user('starter-account');
  const pro = await ctx.user('pro-account');
  const elite = await ctx.user('elite-account');
  const signed = await ctx.call('/api/auth/login', { body: login });
  assert.equal(signed.status, 200);
  assert.equal(
    (await ctx.call('/api/profile', { cookie: signed.cookie })).data.name,
    'Before Migration',
  );
  assert.equal(signed.data.daily, 0);
  ctx.plan(starter, 'starter');
  ctx.plan(pro, 'pro');
  ctx.plan(elite, 'elite');
  const sp = await business(ctx, starter, 'Starter Co');
  const pp = await business(ctx, pro, 'Pro Co');
  const ep = await business(ctx, elite, 'Elite Co');
  assert.equal(
    (await api(ctx, free, '/businesses', { name: 'Forbidden' })).status,
    403,
  );
  assert.equal((await api(ctx, free, pp + '/documents')).status, 403);
  assert.equal((await api(ctx, pro, ep + '/documents')).status, 404);
  assert.equal((await api(ctx, starter, sp + '/recurring')).status, 403);
  assert.equal((await api(ctx, starter, sp + '/analytics')).status, 403);
  assert.equal((await api(ctx, pro, pp + '/vat')).status, 403);
  assert.equal((await api(ctx, pro, pp + '/exports/audit')).status, 403);
  assert.equal(
    (await api(ctx, pro, '/businesses', { name: 'Second' })).status,
    409,
  );
  assert.equal((await api(ctx, elite, ep + '/vat')).status, 200);
  for (let i = 1; i < 5; i++) await business(ctx, elite, 'Elite ' + i);
  assert.equal(
    (await api(ctx, elite, '/businesses', { name: 'Sixth' })).status,
    409,
  );
  for (let i = 0; i < 15; i++)
    assert.equal(
      (await api(ctx, starter, sp + '/customers', { name: 'Client ' + i }))
        .status,
      200,
    );
  assert.equal(
    (await api(ctx, starter, sp + '/customers', { name: 'Over limit' })).status,
    409,
  );
  const customer = (
    await api(ctx, pro, pp + '/customers', {
      name: 'Original address',
      billing: '10 First Street',
      email: 'client@example.test',
    })
  ).data;
  const issue = await doc(ctx, pro, pp, { customerId: customer.id });
  assert.equal(issue.total, 11500);
  assert.equal(
    (
      await api(
        ctx,
        pro,
        pp + '/customers/' + customer.id,
        {
          name: 'New address',
          billing: '20 Second Street',
          email: customer.email,
        },
        'PUT',
      )
    ).status,
    200,
  );
  const saved = (await api(ctx, pro, pp + '/documents/' + issue.id)).data;
  assert.match(saved.document.toDetails, /First Street/);
  const payments = pp + '/documents/' + issue.id + '/payment';
  assert.equal(
    (await api(ctx, pro, payments, { amount: '25.00', method: 'EFT' })).data
      .balance,
    9000,
  );
  assert.equal(
    (
      await api(ctx, pro, pp + '/documents/' + issue.id + '/credit', {
        reason: 'Adjustment',
        amount: '10.00',
        vat: '1.30',
      })
    ).status,
    200,
  );
  assert.equal(
    (await api(ctx, pro, pp + '/documents/' + issue.id)).data.balance,
    8000,
  );
  const starterInvoice = await doc(ctx, starter, sp);
  assert.equal(
    (
      await api(
        ctx,
        starter,
        sp + '/documents/' + starterInvoice.id + '/payment',
        { reference: 'EFT' },
      )
    ).data.balance,
    0,
  );
  const quote = await doc(ctx, pro, pp, { kind: 'Quote' });
  const converted = await api(
    ctx,
    pro,
    pp + '/documents/' + quote.id + '/action',
    { action: 'convert' },
  );
  assert.equal(converted.data.kind, 'Invoice');
  assert.equal(
    (
      await api(ctx, pro, pp + '/documents/' + quote.id + '/action', {
        action: 'convert',
      })
    ).status,
    409,
  );
  const analytics = (await api(ctx, pro, pp + '/analytics?period=today')).data;
  assert.deepEqual(
    [analytics.invoiced, analytics.received, analytics.outstanding],
    [11500, 2500, 8000],
  );
  const statement = (
    await api(
      ctx,
      pro,
      pp + '/customers/' + customer.id + '/statement?period=today',
    )
  ).data;
  assert.equal(statement.closing, 8000);
  const report = await api(ctx, pro, pp + '/exports/invoices?format=xlsx');
  assert.equal(report.status, 200);
  assert.ok(unzipSync(report.data)['xl/workbook.xml']);
  const [parallelA, parallelB] = await Promise.all([
    doc(ctx, pro, pp),
    doc(ctx, pro, pp),
  ]);
  assert.notEqual(parallelA.number, parallelB.number);
  assert.equal(
    (await api(ctx, pro, payments, { amount: '80.00' })).status,
    200,
  );
  assert.equal(
    (
      await api(
        ctx,
        pro,
        pp + '/reminders',
        { enabled: true, offsets: [0], template: 'Invoice {{number}}' },
        'PUT',
      )
    ).status,
    200,
  );
  reminderBatch(db, day);
  assert.equal(
    db
      .prepare('SELECT COUNT(*) AS n FROM email_jobs WHERE document_id=?')
      .get(issue.id).n,
    0,
  );
  const slot = await api(ctx, pro, pp + '/recurring', {
    customerId: customer.id,
    documentId: issue.id,
    frequency: 'monthly',
    start: day,
  });
  assert.equal(slot.status, 200, JSON.stringify(slot.data));
  let job;
  for (let retry = 0; retry < 30; retry++) {
    job = db
      .prepare(
        'SELECT status,document_id FROM job_runs WHERE schedule_id=? AND occurrence=?',
      )
      .get(slot.data.id, day);
    if (job) break;
    await delay(150);
  }
  assert.equal(job?.status, 'generated');
  recurringBatch(db, day);
  assert.equal(
    db
      .prepare('SELECT COUNT(*) AS count FROM job_runs WHERE schedule_id=?')
      .get(slot.data.id).count,
    1,
  );
  assert.equal(allowance(db, pro.id).daily, 0);
  db.prepare('UPDATE recurring SET next_date=? WHERE id=?').run(
    addDays(day, -1),
    slot.data.id,
  );
  for (let i = 0; i < 100; i++)
    transact(db, () => spendCredit(db, pro.id, 'test'));
  recurringBatch(db, day);
  assert.equal(
    db.prepare('SELECT status FROM recurring WHERE id=?').get(slot.data.id)
      .status,
    'failed',
  );
  assert.equal(allowance(db, pro.id).monthly, 0);
  ctx.plan(pro, 'free');
  assert.equal((await api(ctx, pro, pp + '/documents')).status, 403);
  const history = (await api(ctx, pro, '/history/documents')).data.records;
  assert.equal(
    history.some((row) => row.id === issue.id),
    true,
  );
  assert.equal(
    (await api(ctx, free, '/history/documents')).data.records.length,
    0,
  );
  assert.equal(allowance(db, 1).daily, 0);
});
test('Johannesburg midnight, monthly replenishment, and boundary date anchoring', () => {
  assert.equal(today(new Date('2026-11-29T22:00:00Z')), '2026-11-30');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');

  assert.equal(plans.elite.credits, 300);
  // Test a year billed subscription across two month allocations with a minimal isolated schema.
  const store = new DatabaseSync(':memory:');
  try {
    store.exec(
      'CREATE TABLE subscriptions(uid,plan,interval,starts,ends); CREATE TABLE credits(uid,day,used,PRIMARY KEY(uid,day)); CREATE TABLE credit_exports(uid,day,cycle,bucket,purpose,created);',
    );
    store.exec(
      "INSERT INTO subscriptions VALUES (1,'pro','year','2026-01-31','2027-01-31')",
    );
    transact(store, () => spendCredit(store, 1, 'test', '2026-02-27'));
    transact(store, () => spendCredit(store, 1, 'test', '2026-02-27'));
    assert.equal(allowance(store, 1, '2026-02-27').monthly, 99);
    assert.equal(allowance(store, 1, '2026-02-28').monthly, 100);
    assert.equal(allowance(store, 1, '2026-02-28').daily, 1);
  } finally {
    store.close();
  }
});
test('Signature pack exports charge each successful action and appear in credit history', async (t) => {
  const ctx = await start(t);
  const user = await ctx.user('signature-pack-credit-history');
  ctx.plan(user, 'starter');
  const date = today();
  const balance = allowance(ctx.db, user.id, date);
  ctx.db
    .prepare('INSERT INTO credits(uid,day,used) VALUES(?,?,?)')
    .run(user.id, date, 1);
  const seedMonthly = ctx.db.prepare(
    'INSERT INTO credit_exports(uid,day,cycle,bucket,purpose,created) VALUES(?,?,?,?,?,?)',
  );
  for (let i = 0; i < balance.plan.credits; i++)
    seedMonthly.run(
      user.id,
      date,
      balance.plan.cycle,
      'monthly',
      'Synthetic prior export',
      '2000-01-01T00:00:00.000Z',
    );
  ctx.db
    .prepare('INSERT INTO subscription_addons VALUES(?,?,?,?,?)')
    .run(user.id, 'signature', 'starter', date, addMonths(date, 1));

  const exportPath = '/tools/email-signature-studio/api/official-html';
  const request = {
    id: '123e4567-e89b-42d3-a456-426614174000',
    document: blankSignature(),
    layout: 'universal',
    hybrid: '',
  };
  const first = await ctx.call(exportPath, {
    cookie: user.cookie,
    body: request,
  });
  assert.equal(first.status, 200);
  assert.equal(
    ctx.db
      .prepare('UPDATE signature_claims SET day=? WHERE uid=? AND request_id=?')
      .run(addDays(date, -1), user.id, request.id).changes,
    1,
  );
  const retry = await ctx.call(exportPath, {
    cookie: user.cookie,
    body: request,
  });
  assert.equal(retry.status, 200);
  ctx.plan(user, 'pro');
  const entitlementRetry = await ctx.call(exportPath, {
    cookie: user.cookie,
    body: request,
  });
  assert.equal(entitlementRetry.status, 200);
  assert.equal(
    entitlementRetry.data.branded,
    false,
    'a retry renders with the current watermark entitlement',
  );
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM signature_addon_exports WHERE uid=?')
      .get(user.id).n,
    1,
    'changing tiers before a retry must not spend a second credit',
  );
  ctx.plan(user, 'starter');
  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM signature_addon_exports WHERE uid=?')
      .get(user.id).n,
    1,
    'a retry after Johannesburg midnight with the same request ID must not spend twice',
  );

  const { chromium } = await import('playwright');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const browserContext = await browser.newContext({ acceptDownloads: true });
    await browserContext.addCookies([
      {
        name: 'tb_session',
        value: user.cookie.split('=')[1],
        url: ctx.origin,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    const page = await browserContext.newPage();
    const requestIds = [];
    page.on('request', (requestEvent) => {
      if (requestEvent.url().endsWith('/api/official-html'))
        requestIds.push(JSON.parse(requestEvent.postData()).id);
    });
    await page.goto(ctx.origin + '/tools/email-signature-studio/');
    await page.locator('#account').waitFor({ state: 'visible' });
    await page.locator('#export').click();
    const officialExport = page.getByRole('button', {
      name: 'Official HTML (shared credit)',
    });
    for (let i = 0; i < 2; i++) {
      const download = page.waitForEvent('download');
      await officialExport.click();
      await download;
    }
    assert.equal(requestIds.length, 2);
    assert.equal(new Set(requestIds).size, 2);
    await browserContext.close();
  } finally {
    await browser.close();
  }

  assert.equal(
    ctx.db
      .prepare('SELECT COUNT(*) n FROM signature_addon_exports WHERE uid=?')
      .get(user.id).n,
    3,
  );
  const account = await ctx.call('/api/studio/account', {
    cookie: user.cookie,
  });
  assert.equal(account.status, 200);
  const packHistory = account.data.history.filter(
    (row) => row.bucket === 'signature pack',
  );
  assert.equal(packHistory.length, 3);
  assert.ok(packHistory.every((row) => row.day === date));
  assert.ok(
    packHistory.every(
      (row) => row.purpose === 'Email Signature Studio official HTML',
    ),
  );
});

test('reactivating an expired Signature pack starts a fresh credit cycle', async (t) => {
  const ctx = await start(t);
  const user = await ctx.user('signature-pack-reactivation');
  ctx.plan(user, 'starter');
  const date = today();
  const oldStart = addDays(date, -45);
  const oldCycle = addMonths(oldStart, 1);
  ctx.db
    .prepare('INSERT INTO subscription_addons VALUES(?,?,?,?,?)')
    .run(user.id, 'signature', 'starter', oldStart, date);
  const priorExport = ctx.db.prepare(
    'INSERT INTO signature_addon_exports(uid,cycle,created) VALUES(?,?,?)',
  );
  for (let i = 0; i < 25; i++)
    priorExport.run(user.id, oldCycle, '2000-01-01T00:00:00.000Z');

  const result = spawnSync(
    process.execPath,
    ['bundle-admin.mjs', user.username, 'signature', 'activate'],
    {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: ctx.data, NODE_ENV: 'test' },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const addon = ctx.db
    .prepare(
      'SELECT starts,ends FROM subscription_addons WHERE uid=? AND kind=?',
    )
    .get(user.id, 'signature');
  assert.equal(addon.starts, date);
  assert.equal(addon.ends, addMonths(date, 1));
  assert.equal(signatureAllowance(ctx.db, user.id, date).extra, 25);

  const originalCycle = signatureAllowance(ctx.db, user.id, date).cycle;
  priorExport.run(user.id, originalCycle, '2000-01-01T00:00:00.000Z');
  const removal = spawnSync(
    process.execPath,
    ['bundle-admin.mjs', user.username, 'signature', 'remove'],
    {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: ctx.data, NODE_ENV: 'test' },
    },
  );
  assert.equal(removal.status, 0, removal.stderr);
  const sameDayReactivation = spawnSync(
    process.execPath,
    ['bundle-admin.mjs', user.username, 'signature', 'activate'],
    {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: ctx.data, NODE_ENV: 'test' },
    },
  );
  assert.equal(sameDayReactivation.status, 0, sameDayReactivation.stderr);
  const reactivated = signatureAllowance(ctx.db, user.id, date);
  assert.notEqual(reactivated.cycle, originalCycle);
  assert.equal(reactivated.extra, 25);

  ctx.db
    .prepare(
      'UPDATE subscription_addons SET starts=?,ends=? WHERE uid=? AND kind=?',
    )
    .run(oldStart, addMonths(date, 1), user.id, 'signature');
  const activeCycle = signatureAllowance(ctx.db, user.id, date).cycle;
  ctx.db
    .prepare('DELETE FROM signature_addon_exports WHERE uid=?')
    .run(user.id);
  for (let i = 0; i < 25; i++)
    priorExport.run(user.id, activeCycle, '2000-01-01T00:00:00.000Z');
  const extension = spawnSync(
    process.execPath,
    ['bundle-admin.mjs', user.username, 'signature', 'activate'],
    {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: ctx.data, NODE_ENV: 'test' },
    },
  );
  assert.equal(extension.status, 0, extension.stderr);
  assert.equal(
    ctx.db
      .prepare('SELECT starts FROM subscription_addons WHERE uid=? AND kind=?')
      .get(user.id, 'signature').starts,
    oldStart,
  );
  assert.equal(signatureAllowance(ctx.db, user.id, date).extra, 0);
});
test('existing PDF generator and transaction-safe concurrent exports', async (t) => {
  const ctx = await start(t);
  const user = await ctx.user('pdf-user');
  const results = await Promise.all(
    [1, 2].map(() =>
      ctx.call('/api/pdf', { cookie: user.cookie, body: body.document }),
    ),
  );
  assert.deepEqual(results.map((row) => row.status).sort(), [200, 429]);
  const pdf = results.find((row) => row.status === 200).data;
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.includes(Buffer.from('https://titanbyte.co.za/')));
  assert.equal(allowance(ctx.db, user.id).daily, 0);
  const starter = await ctx.user('starter-pdf');
  ctx.plan(starter, 'starter');
  const branded = await ctx.call('/api/pdf', {
    cookie: starter.cookie,
    body: body.document,
  });
  assert.equal(branded.status, 200);
  assert.ok(branded.data.includes(Buffer.from('https://titanbyte.co.za/')));
  const starterSecond = await ctx.call('/api/pdf', {
    cookie: starter.cookie,
    body: body.document,
  });
  assert.equal(starterSecond.status, 200);
  assert.equal(starterSecond.headers.get('x-monthly-credits'), '24');
  ctx.plan(starter, 'pro');
  const unbranded = await ctx.call('/api/pdf', {
    cookie: starter.cookie,
    body: body.document,
  });
  assert.equal(unbranded.status, 200);
  assert.equal(
    unbranded.data.includes(Buffer.from('https://titanbyte.co.za/')),
    false,
  );
  assert.equal(unbranded.headers.get('x-monthly-credits'), '98');
});
test('failed PDF rendering leaves credits unchanged', async (t) => {
  const ctx = await start(t, { brokenPdf: true });
  const user = await ctx.user('broken-pdf-user');
  assert.equal(
    (await ctx.call('/api/pdf', { cookie: user.cookie, body: body.document }))
      .status,
    500,
  );
  assert.equal(allowance(ctx.db, user.id).daily, 1);
});

test('browser: public pricing, paid workspace, editor, payments and mobile', async (t) => {
  const ctx = await start(t);
  const { chromium } = await import('playwright');
  const { existsSync, mkdirSync } = await import('node:fs');
  const installedChrome =
    'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (process.platform === 'win32' && existsSync(installedChrome)
        ? installedChrome
        : undefined),
  });
  try {
    const page = await browser.newPage({
      reducedMotion: 'reduce',
      viewport: { width: 1450, height: 930 },
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(ctx.origin + '/pricing/#invoice-studio-pricing');
    await page.getByRole('heading', { name: 'Pro · Best value' }).waitFor();
    const prices = await page.locator('.studio-plan strong').allTextContents();
    assert.deepEqual(prices, [
      'R49/month',
      'R29/month',
      'R19/month',
      'R0 forever',
    ]);
    const studio = '/tools/invoice-studio/';
    const workspace = studio + 'workspace.html?page=';
    await page.goto(ctx.origin + workspace + 'subscription');
    await page
      .getByRole('button', { name: 'Create an account', exact: true })
      .click();
    await page.locator('#site-auth [name=username]').fill('ui-account');
    await page.locator('#site-auth [name=password]').fill('stable-password-1');
    await page.locator('#auth-action').click();
    await page
      .getByRole('heading', { name: 'Subscription', exact: true })
      .waitFor();
    assert.match(
      await page.locator('#finance-main').innerText(),
      /current plan is Free/,
    );
    await page.goto(ctx.origin + studio);
    await page.getByRole('button', { name: 'Save to workspace' }).click();
    await page.getByRole('heading', { name: 'Available on Starter' }).waitFor();
    const user = ctx.db
      .prepare("SELECT id FROM users WHERE username='ui-account'")
      .get();
    ctx.plan(user, 'starter');
    await page.goto(ctx.origin + workspace + 'businesses');
    await page.getByRole('button', { name: 'New business' }).click();
    await page.getByLabel('Business name').fill('Karoo Studio');
    await page.getByLabel('Address', { exact: true }).fill('1 Market Road');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('cell', { name: 'Karoo Studio' }).waitFor();
    await page.goto(ctx.origin + workspace + 'customers');
    await page.getByRole('button', { name: 'Add customer' }).click();
    await page.getByLabel('Customer name').fill('Cape Workshop');
    await page.getByLabel('Billing address').fill('2 Main Road');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('cell', { name: 'Cape Workshop' }).waitFor();
    await page.goto(ctx.origin + workspace + 'catalogue');
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Product or service name').fill('Consulting');
    await page.getByLabel('Unit price (ZAR)').fill('250');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('cell', { name: 'Consulting' }).waitFor();
    await page.goto(ctx.origin + workspace + 'quotations');
    await page.getByRole('link', { name: 'New quotation' }).click();
    await page
      .locator('#attach-customer')
      .selectOption({ label: 'Cape Workshop' })
      .catch(async (error) => {
        throw Error(
          error.message +
            '\n' +
            (await page.locator('#editor-library').innerText()) +
            '\n' +
            (await page.locator('#status').textContent()) +
            '\n' +
            errors.join(', '),
        );
      });
    await page.locator('#insert-product').selectOption({ label: 'Consulting' });
    assert.match(await page.locator('#paper').innerText(), /Cape Workshop/);
    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.getByText('Draft saved.', { exact: true }).waitFor();
    page.on('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Issue document' }).click();
    await page.getByRole('button', { name: 'Convert to invoice' }).click();
    await page.getByRole('button', { name: 'Issue document' }).click();
    await page.getByRole('button', { name: 'Mark fully paid' }).waitFor();
    ctx.plan(user, 'pro');
    await page.reload();
    await page
      .getByRole('button', { name: 'Record payment', exact: true })
      .click();
    await page.getByLabel('Amount (ZAR)').fill('50');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('heading', { name: /partially paid/ }).waitFor();
    await page.goto(ctx.origin + workspace + 'overview');
    await page
      .getByRole('heading', { name: 'Payments received', exact: true })
      .waitFor();
    assert.equal(
      await page.locator('select[name=period]').inputValue(),
      'month',
    );
    assert.equal(await page.locator('input[name=from]').isVisible(), false);
    const finance = await page.locator('#finance-main').innerText();
    assert.match(finance, /50[,.]00/);
    ctx.plan(user, 'elite');
    await page.goto(ctx.origin + workspace + 'businesses');
    await page.getByRole('button', { name: 'New business' }).click();
    await page.getByLabel('Business name').fill('Second Workspace');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('cell', { name: 'Second Workspace' }).waitFor();
    await page
      .locator('#business-switch')
      .selectOption({ label: 'Karoo Studio' });
    await page.getByRole('cell', { name: 'Karoo Studio' }).waitFor();
    await page.goto(ctx.origin + workspace + 'reports');
    await page.getByText('VAT summary', { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => localStorage.setItem('titanbyte-theme', 'dark'));
    await page.goto(ctx.origin + workspace + 'subscription');
    await page
      .getByRole('heading', { name: 'Subscription', exact: true })
      .waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const screenshot = process.env.FINANCE_SCREENSHOT_DIR;
    if (screenshot) {
      mkdirSync(screenshot, { recursive: true });
      await page.screenshot({
        path: join(screenshot, 'studio-subscription-mobile.png'),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1450, height: 930 });
      await page.goto(ctx.origin + workspace + 'overview');
      await page
        .getByRole('heading', { name: 'Overview', exact: true })
        .waitFor();
      await page.screenshot({
        path: join(screenshot, 'studio-overview-desktop.png'),
        fullPage: true,
      });
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('pricing page explains unavailable plan data and offers a contact path', async (t) => {
  const ctx = await start(t);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/plans', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Service unavailable.' }),
      }),
    );
    await page.goto(ctx.origin + '/pricing/#invoice-studio-pricing');
    await page
      .getByRole('heading', {
        name: 'Plan details are temporarily unavailable.',
      })
      .waitFor();
    await page
      .getByRole('link', { name: 'Ask about Invoice Studio' })
      .waitFor();
    assert.equal(
      await page
        .getByRole('link', { name: 'Ask about Invoice Studio' })
        .getAttribute('href'),
      '/contact/?product=studio-bundle',
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('reminder queue skips a paid invoice and records provider acceptance and rejection', async (t) => {
  const ctx = await start(t);
  const pro = await ctx.user('email-fixture');
  ctx.plan(pro, 'pro');
  const base = await business(ctx, pro, 'Email Fixture');
  const customer = (
    await api(ctx, pro, base + '/customers', {
      name: 'Recipient',
      billing: '1 Test Way',
      email: 'recipient@example.test',
    })
  ).data;
  const settled = await doc(ctx, pro, base, { customerId: customer.id });
  const accepted = await doc(ctx, pro, base, { customerId: customer.id });
  const failed = await doc(ctx, pro, base, { customerId: customer.id });
  assert.equal(
    (
      await api(
        ctx,
        pro,
        base + '/reminders',
        {
          enabled: true,
          offsets: [0],
          template: '{{number}} {{balance}} {{link}}',
        },
        'PUT',
      )
    ).status,
    200,
  );
  reminderBatch(ctx.db, day);
  reminderBatch(ctx.db, day);
  assert.equal(
    ctx.db.prepare('SELECT COUNT(*) AS count FROM email_jobs').get().count,
    3,
  );
  assert.equal(
    (await api(ctx, pro, base + '/documents/' + settled.id + '/payment', {}))
      .status,
    200,
  );
  let publicLink;
  const sent = [];
  await deliver(
    ctx.db,
    {
      url: 'https://mailer.example.test/send',
      token: 'test-token',
      origin: ctx.origin,
      from: 'invoice@example.test',
    },
    async (_url, options) => {
      const payload = JSON.parse(options.body);
      sent.push(payload.subject);
      assert.equal(payload.to, 'recipient@example.test');
      assert.match(options.headers['Idempotency-Key'], /^titanbyte-email-/);
      publicLink ??= payload.text.match(/https?:\/\/[^ ]+/)?.[0];
      return new Response('', {
        status: payload.subject.endsWith(accepted.number) ? 200 : 400,
      });
    },
  );
  assert.deepEqual(sent, [
    'Payment reminder for ' + accepted.number,
    'Payment reminder for ' + failed.number,
  ]);
  assert.deepEqual(
    ctx.db
      .prepare('SELECT status FROM email_jobs ORDER BY id')
      .all()
      .map((row) => row.status),
    ['skipped', 'accepted', 'failed'],
  );
  const reader = await fetch(publicLink);
  assert.equal(reader.status, 200);
  assert.match(await reader.text(), new RegExp(accepted.number));
  assert.equal(reader.headers.get('referrer-policy'), 'no-referrer');
  const adjustment = await api(
    ctx,
    pro,
    base + '/documents/' + settled.id + '/credit',
    { reason: 'Credit after settlement', amount: '10.00', vat: '1.30' },
  );
  assert.equal(adjustment.status, 200);
  const adjusted = (await api(ctx, pro, base + '/documents/' + settled.id))
    .data;
  assert.equal(adjusted.balance, 0);
  assert.equal(adjusted.total - adjusted.paid - adjusted.credited, -1000);
});
