import express from 'express';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { clean, assetURL } from './public/model.mjs';
import { compile } from './public/email.mjs';
import { today, transact, WorkspaceError } from '../plans.mjs';

import { signatureAllowance, spendSignatureCredit } from '../bundles.mjs';

const balanceView = ({ daily, monthly, extra, remaining, plan }) => ({
  daily,
  monthly,
  extra,
  remaining,
  tier: plan.key,
  branded: !plan.features.includes('watermarkRemoval'),
});
const base = '/tools/email-signature-studio';
const directory = fileURLToPath(new URL('./public/', import.meta.url));
const policy =
  "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; frame-src 'self' about:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const requestId =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const digest = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function installSignatureStudio(app, db, account) {
  const router = express.Router();
  const findClaim = db.prepare(
    'SELECT digest FROM signature_claims WHERE uid=? AND day=? AND request_id=?',
  );
  const saveClaim = db.prepare(
    'INSERT INTO signature_claims (uid,day,request_id,digest) VALUES (?,?,?,?)',
  );
  const recent = new Map();
  router.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': policy,
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    });
    next();
  });
  router.get('/api/account', (req, res) => {
    const user = account(req);
    const balances = user
      ? balanceView(signatureAllowance(db, user.id))
      : {
          daily: 1,
          monthly: 0,
          extra: 0,
          remaining: null,
          tier: 'free',
          branded: true,
        };
    res.json({ enabled: true, username: user?.username ?? null, ...balances });
  });
  router.post(
    '/api/official-html',
    (req, res, next) => {
      const user = account(req);
      if (!user)
        return res
          .status(401)
          .json({ error: 'Sign in to your TitanByte account first.' });
      const protocol =
        process.env.NODE_ENV === 'production' ? 'https://' : 'http://';
      if (
        req.get('Sec-Fetch-Site') === 'cross-site' ||
        (req.get('Origin') && req.get('Origin') !== protocol + req.get('Host'))
      )
        return res
          .status(403)
          .json({ error: 'Start the export from the TitanByte site.' });
      if (!req.is('application/json'))
        return res.status(415).json({ error: 'Use application/json.' });
      const at = Date.now();
      for (const [id, entry] of recent)
        if (entry.until <= at) recent.delete(id);
      const entry = recent.get(user.id) ?? { count: 0, until: at + 60000 };
      if (entry.count >= 18 || (!recent.has(user.id) && recent.size >= 5000))
        return res
          .status(429)
          .json({ error: 'Too many export requests. Try again shortly.' });
      entry.count++;
      recent.set(user.id, entry);
      req.signatureUser = user;
      next();
    },
    express.json({ limit: '750kb' }),
    (req, res) => {
      const { id, document, hybrid, layout } = req.body ?? {};
      if (
        typeof id !== 'string' ||
        !requestId.test(id) ||
        !['universal', 'themed', 'hybrid'].includes(layout)
      )
        return res.status(400).json({
          error:
            'Choose a supported layout and send a valid export request ID.',
        });
      if (
        (layout === 'hybrid' && !assetURL(hybrid)) ||
        (layout !== 'hybrid' && hybrid)
      )
        return res.status(400).json({
          error:
            'Use a public HTTPS artwork URL with the hosted artwork layout.',
        });
      const assets = Object.fromEntries(
        Object.entries(document?.assets ?? {})
          .slice(0, 40)
          .filter(([key]) => !Object.hasOwn(Object.prototype, key))
          .map(([key, asset]) => [key, { url: assetURL(asset?.url) }]),
      );
      let design;
      try {
        design = clean({ ...document, assets });
      } catch {
        return res
          .status(400)
          .json({ error: 'Send a valid TitanByte signature project.' });
      }
      const day = today(),
        uid = req.signatureUser.id;
      const fingerprint = digest({ document, hybrid, layout });
      const result = transact(db, () => {
        const prior = findClaim.get(uid, day, id);
        if (prior && prior.digest !== fingerprint)
          throw new WorkspaceError(
            409,
            'This request ID already belongs to a different export.',
          );
        const { branded } = balanceView(signatureAllowance(db, uid, day));
        const output = compile(design, {
          hybrid: assetURL(hybrid),
          layout,
          branded,
        });
        if (!prior) {
          spendSignatureCredit(db, uid, day);
          saveClaim.run(uid, day, id, fingerprint);
        }
        return { ...output, ...balanceView(signatureAllowance(db, uid, day)) };
      });
      res.json(result);
    },
  );
  router.use('/api', (_req, res) =>
    res.status(404).json({ error: 'Signature Studio endpoint not found.' }),
  );
  router.use(express.static(directory, { dotfiles: 'deny' }));
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof WorkspaceError)
      return res.status(error.status).json({ error: error.message });
    if ([400, 413].includes(error.status))
      return res
        .status(error.status)
        .json({ error: 'The export request is invalid or too large.' });
    console.error('Email Signature Studio request failed.');
    res
      .status(500)
      .json({ error: 'The signature export could not be completed.' });
  });
  app.get(/^\/tools\/email-signature-studio$/i, (_req, res) =>
    res.redirect(308, base + '/'),
  );
  app.use(base, router);
}
