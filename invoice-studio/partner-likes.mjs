import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { transact } from './plans.mjs';

const path = '/api/partners/likes';
const partners = JSON.parse(readFileSync(new URL('../scripts/partner-journal.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const slugs = new Set(partners.map(partner => partner.slug));
const format = /(?:^|;\s*)tb_partner_voter=([0-9a-f]{48})\.([0-9a-f]{64})(?:;|$)/;
const year = 365 * 86_400_000;

export function installPartnerLikes(app, db) {
  const key = db.prepare('SELECT secret FROM partner_voter_signing_key WHERE id=1').get().secret;
  const sign = (purpose, token) => createHmac('sha256', key).update(purpose).update(token).digest('hex');
  const tally = db.prepare('SELECT slug, COUNT(*) AS likes FROM partner_article_votes GROUP BY slug');
  const count = db.prepare('SELECT COUNT(*) AS likes FROM partner_article_votes WHERE slug=?');
  const hasVote = db.prepare('SELECT 1 FROM partner_article_votes WHERE slug=? AND voter_hash=?');
  const add = db.prepare('INSERT OR IGNORE INTO partner_article_votes (slug, voter_hash) VALUES (?, ?)');
  const remove = db.prepare('DELETE FROM partner_article_votes WHERE slug=? AND voter_hash=?');
  const budgets = new Map();
  const cookie = {httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV==='production', path, maxAge:year};

  function readVoter(req) {
    const match = format.exec(req.headers.cookie || '');
    if (!match) return null;
    const [, token, signature] = match;
    if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(sign('cookie:', token), 'hex'))) return null;
    return sign('vote:', token);
  }

  function stats(slug, voter) {
    return { likes: count.get(slug).likes, liked: Boolean(voter && hasVote.get(slug, voter)) };
  }

  app.get(path, (_req, res) => {
    const counts = new Map(tally.all().map(row => [row.slug, row.likes]));
    res.json({partners: [...slugs].map(slug => ({slug, likes:counts.get(slug) ?? 0}))});
  });

  app.get(path + '/:slug', (req, res) => {
    const {slug} = req.params;
    if (!slugs.has(slug)) return res.sendStatus(404);
    const voter = readVoter(req);
    const prepare = req.query.prepare === '1';
    if (!voter && prepare) {
      const token = randomBytes(24).toString('hex');
      res.cookie('tb_partner_voter', token + '.' + sign('cookie:', token), cookie);
    }
    res.json({...stats(slug, voter), ready:Boolean(voter || prepare)});
  });

  app.put(path + '/:slug', (req, res) => {
    const {slug} = req.params;
    const liked = req.body?.liked;
    if (!slugs.has(slug)) return res.sendStatus(404);
    if (typeof liked !== 'boolean') return res.status(400).json({error:'Choose whether to like this article.'});
    const voter = readVoter(req);
    if (!voter) return res.status(409).json({error:'Enable cookies to like this article.'});
    const now = Date.now();
    for (const [ip, budget] of budgets) if (budget.until <= now) budgets.delete(ip);
    const budget = budgets.get(req.ip) ?? {used:0, until:now + 60_000};
    if (budget.used >= 24 || (!budgets.has(req.ip) && budgets.size >= 5000))
      return res.set('Retry-After', '60').status(429).json({error:'Try again in a minute.'});
    budget.used++;
    budgets.set(req.ip, budget);

    const result = transact(db, () => {
      (liked ? add : remove).run(slug, voter);
      return stats(slug, voter);
    });
    res.json(result);
  });
}
