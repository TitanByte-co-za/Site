import { meetAllowance } from '../bundles.mjs';
import express from 'express';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { availableParallelism, totalmem } from 'node:os';
import {
  configFrom,
  mediaService,
  allowedToShare,
  publication,
  TOKEN_SECONDS,
} from './config.mjs';
import { createRateLimiter } from './rate-limit.mjs';
import { hashPassword } from '../password-hash.mjs';

const path = fileURLToPath(new URL('./public/', import.meta.url));
const nonce = () => randomBytes(18).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const DAY = 86400000;
const testClockOffset = Number(process.env.MEET_TEST_CLOCK_OFFSET_MS ?? 0);
const now = () =>
  Date.now() +
  (process.env.NODE_ENV === 'test' && Number.isSafeInteger(testClockOffset)
    ? testClockOffset
    : 0);
const clean = (value, max) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { meet: true, status, code });
};
const routePattern =
  /^\/meet(?:\/(?:new|join|dashboard|settings|history|admin|privacy|room\/[a-zA-Z0-9_-]{24}))?\/?$/;
const managers = ['host', 'moderator'];
const active = (r) => r && !r.ended && r.expires > now();
const online = (p) =>
  p.status === 'admitted' && (p.sid || now() - p.activity < 90000);
const security =
  "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:;";

export function installMeet(app, db, account, env = process.env) {
  const cfg = configFrom(env),
    media = mediaService(cfg),
    api = express.Router();
  const queues = new Map(),
    streams = new Map(),
    chat = new Map(),
    sweepTasks = new Set(),
    limits = createRateLimiter();
  let healthy = null,
    errors = 0,
    sweeping = false;
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const room = (id) => get('SELECT * FROM meet_rooms WHERE id=?', id);
  const person = (id, p) =>
    get('SELECT * FROM meet_members WHERE room=? AND id=?', id, p);
  const people = (id) =>
    all(
      "SELECT * FROM meet_members WHERE room=? AND status IN ('admitted','waiting') ORDER BY created,id LIMIT 225",
      id,
    );
  const audit = (id, actor, action, target = null) =>
    run(
      'INSERT INTO meet_events(room,actor,action,target,created) VALUES(?,?,?,?,?)',
      id,
      actor,
      action,
      target,
      now(),
    );
  const key = (req) =>
    /(?:^|;\s*)tb_meet=([a-f0-9]{64})(?:;|$)/.exec(
      req.headers.cookie || '',
    )?.[1];
  const blocked = (uid) =>
    uid && Boolean(get('SELECT 1 FROM meet_disabled WHERE uid=?', uid));
  const invite = (req, id) => {
    const origin =
      cfg.origin ||
      (cfg.production ? null : `http://127.0.0.1:${req.socket.localPort}`);
    if (!origin)
      fail(503, 'origin', 'Meeting public origin is not configured.');
    return origin + '/meet/room/' + id;
  };
  const safeRoom = (r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    scheduled: r.scheduled,
    expires: r.expires,
    started: r.started,
    ended: r.ended,
    locked: !!r.locked,
    password: !!r.password,
    config: JSON.parse(r.config),
  });
  function rate(key, max, window = 60000) {
    if (!limits.hit(key, { limit: max, windowMs: window }))
      fail(429, 'rate', 'Too many requests. Try again shortly.');
  }
  function sequential(id, fn) {
    const next = (queues.get(id) || Promise.resolve()).catch(() => {}).then(fn);
    queues.set(id, next);
    return next.finally(() => {
      if (queues.get(id) === next) queues.delete(id);
    });
  }
  function lookup(id) {
    if (typeof id !== 'string' || !/^[\w-]{24}$/.test(id))
      fail(404, 'missing', 'Meeting not found.');
    const found = room(id);
    if (!found)
      fail(404, 'missing', 'Meeting not found. Check the invitation link.');
    return found;
  }
  function own(req, r) {
    const uid = req.user?.id,
      browser = key(req);
    return (
      (uid &&
        get('SELECT * FROM meet_members WHERE room=? AND uid=?', r.id, uid)) ||
      (browser &&
        get(
          'SELECT * FROM meet_members WHERE room=? AND browser=? AND uid IS NULL',
          r.id,
          digest(browser),
        )) ||
      null
    );
  }
  function live(r) {
    if (r.ended) fail(410, 'ended', 'This meeting has ended.');
    if (r.expires <= now())
      fail(410, 'expired', 'This invitation has expired.');
    if (r.scheduled > now())
      fail(425, 'scheduled', 'This meeting has not started yet.');
  }
  function member(req, r, roles) {
    live(r);
    const p = own(req, r);
    if (!p || p.status !== 'admitted')
      fail(403, p?.status || 'entry', 'Meeting entry is required.');
    if (roles && !roles.includes(p.role))
      fail(403, 'role', 'You do not have permission for this action.');
    return p;
  }
  function messages(r) {
    if (JSON.parse(r.config).retainChat)
      return all(
        'SELECT * FROM (SELECT id,author,name,body,created FROM meet_chat WHERE room=? ORDER BY created DESC,id DESC LIMIT 80) ORDER BY created,id',
        r.id,
      );
    return chat.get(r.id) || [];
  }
  function state(r, p) {
    const meeting = safeRoom(r),
      admitted = p.status === 'admitted' && active(r),
      roster = admitted ? people(r.id) : [];
    if (!admitted && meeting.config.private) {
      meeting.title = 'Private meeting';
      meeting.description = '';
    }
    return {
      meeting,
      ready: !!media,
      member: {
        id: p.id,
        name: p.name,
        status: p.status,
        role: p.role,
        share: admitted && allowedToShare(r, p),
        mic: !!p.mic,
      },
      participants: roster.filter(online).map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        raised: !!p.raised,
      })),
      waiting: managers.includes(p.role)
        ? roster
            .filter((p) => p.status === 'waiting')
            .map((p) => ({ id: p.id, name: p.name }))
        : [],
      messages: admitted && meeting.config.chat ? messages(r) : [],
      presenter: admitted ? r.presenter : null,
    };
  }
  function broadcast(id) {
    const r = room(id);
    for (const client of streams.get(id) || []) {
      const p = person(id, client.id);
      if (
        !r ||
        !p ||
        blocked(p.uid) ||
        (p.uid && account(client.req)?.id !== p.uid) ||
        !client.res.write('data: ' + JSON.stringify(state(r, p)) + '\n\n')
      )
        client.res.end();
    }
  }
  function options(input) {
    const max = Number(input.maxParticipants ?? cfg.maxPeople);
    if (!Number.isInteger(max) || max < 2 || max > cfg.maxPeople)
      fail(
        400,
        'capacity',
        'Choose a participant limit between 2 and ' + cfg.maxPeople + '.',
      );
    const privateRoom = input.access === 'private';
    return {
      maxParticipants: max,
      private: privateRoom,
      guest: !privateRoom && input.guest !== false,
      waiting: privateRoom || input.waiting === true,
      camera: input.camera !== false,
      microphone: input.microphone !== false,
      chat: input.chat !== false,
      retainChat: input.retainChat === true,
      sharing: ['all', 'host', 'moderators', 'individual'].includes(
        input.sharing,
      )
        ? input.sharing
        : 'all',
    };
  }
  async function passwordFor(value) {
    if (value === undefined || value === '') return '';
    if (typeof value !== 'string' || value.length < 6 || value.length > 128)
      fail(400, 'password', 'Use a password of 6 to 128 characters.');
    const salt = randomBytes(16).toString('hex');
    const derived = await hashPassword(value, salt, 32);
    if (!derived)
      fail(503, 'busy', 'Meeting password checks are busy. Try again shortly.');
    return salt + ':' + derived.toString('hex');
  }
  async function passwordMatches(value, stored) {
    if (!stored) return true;
    if (typeof value !== 'string' || value.length > 128) return false;
    const [salt, expected] = stored.split(':');
    const derived = await hashPassword(value, salt, 32);
    if (!derived)
      fail(503, 'busy', 'Meeting password checks are busy. Try again shortly.');
    return timingSafeEqual(Buffer.from(expected, 'hex'), derived);
  }
  function usage(uid) {
    const month = new Date();
    month.setUTCDate(1);
    month.setUTCHours(0, 0, 0, 0);
    return get(
      'SELECT CAST(COALESCE(SUM(p.seconds+CASE WHEN p.sid IS NOT NULL THEN MAX(0,(?-p.joined)/1000) ELSE 0 END),0)/60 AS INTEGER) AS minutes FROM meet_rooms r JOIN meet_members p ON p.room=r.id WHERE r.host=? AND r.created>=?',
      now(),
      uid,
      Number(month),
    ).minutes;
  }
  const quota = (r) =>
    cfg.monthlyMinutes && usage(r.host) >= cfg.monthlyMinutes;
  const hostTimeUsed = (r) =>
    meetAllowance(db, r.host, now()).remainingMs === 0;
  function requireHostTime(r) {
    if (hostTimeUsed(r))
      fail(
        403,
        'host_time',
        'The host has used today’s meeting time. The allowance refreshes at midnight South African time.',
      );
  }
  const missing = (error) => error.status === 404 || error.code === 'not_found';
  async function absentOk(promise) {
    try {
      await promise;
    } catch (error) {
      if (!missing(error)) throw error;
    }
  }
  function close(r, p) {
    const at = now();
    run(
      'UPDATE meet_members SET sid=NULL,left_at=?,seconds=seconds+? WHERE room=? AND id=?',
      at,
      p.sid ? Math.max(0, Math.floor((at - p.joined) / 1000)) : 0,
      r.id,
      p.id,
    );
  }
  async function release(r, p, disconnected = false) {
    if (r.presenter !== p.id) return;
    if (media && !disconnected)
      await absentOk(media.permissions({ ...r, presenter: null }, p));
    run(
      'UPDATE meet_rooms SET presenter=NULL,presenter_at=NULL WHERE id=? AND presenter=?',
      r.id,
      p.id,
    );
  }
  async function end(r, actor) {
    if (!r.ended) {
      run(
        'UPDATE meet_rooms SET ended=?,presenter=NULL,presenter_at=NULL WHERE id=?',
        now(),
        r.id,
      );
      for (const p of people(r.id)) close(r, p);
      audit(r.id, actor, 'meeting.ended');
      chat.delete(r.id);
      broadcast(r.id);
    }
    if (media && r.started) await absentOk(media.end(r.id));
  }
  api.use((req, res, next) => {
    if (req.get('Sec-Fetch-Site') === 'cross-site')
      fail(403, 'origin', 'Open Meet from the TitanByte site.');
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin =
        cfg.origin ||
        (cfg.production ? 'https://' : 'http://') + req.get('Host');
      if (req.get('Origin') && req.get('Origin') !== origin)
        fail(403, 'origin', 'Open Meet from the TitanByte site.');
      if (!req.is('application/json'))
        fail(415, 'format', 'Use JSON for this request.');
      if (Number(req.get('Content-Length') || 0) > 8192)
        fail(413, 'size', 'The request is too large.');
    }
    res.set('Cache-Control', 'no-store');
    req.user = account(req);
    if (blocked(req.user?.id))
      fail(403, 'account', 'This account cannot use Meet.');
    next();
  });
  api.use(express.json({ limit: '8kb' }));
  api.get('/health', (_req, res) =>
    res.json({ app: true, configured: !!media, media: healthy }),
  );
  api.get('/readyz', (_req, res) => {
    if (!media || healthy !== true)
      return res.status(503).json({ status: 'unavailable' });
    res.json({ status: 'ready' });
  });
  api.get('/account', (req, res) =>
    res.json({
      username: req.user?.username || null,
      admin: cfg.admins.has(req.user?.id),
      ready: !!media,
      maxParticipants: cfg.maxPeople,
    }),
  );
  api.post('/meetings', async (req, res) => {
    if (!req.user)
      fail(401, 'login', 'Sign in with TitanByte to host a meeting.');
    const host = req.user.id,
      input = req.body || {},
      title = clean(input.title, 100);
    rate('create:' + host, 20, 3600000);
    if (!title) fail(400, 'title', 'Enter a meeting title.');
    const requestKey = clean(req.get('Idempotency-Key'), 64) || null;
    const password = await passwordFor(input.password);
    const past =
      requestKey &&
      get(
        'SELECT id FROM meet_rooms WHERE host=? AND create_key=?',
        host,
        requestKey,
      );
    if (past) return res.json({ id: past.id, invite: invite(req, past.id) });
    const at = now(),
      scheduled = input.scheduled ? Date.parse(input.scheduled) : at,
      expires = input.expires
        ? Date.parse(input.expires)
        : scheduled + cfg.maxHours * 3600000;
    if (
      !Number.isFinite(scheduled) ||
      scheduled < at - 60000 ||
      scheduled > at + 365 * DAY ||
      !Number.isFinite(expires) ||
      expires <= Math.max(scheduled, at) ||
      expires > scheduled + cfg.maxHours * 3600000
    )
      fail(
        400,
        'schedule',
        'Choose a valid start and expiry within ' + cfg.maxHours + ' hours.',
      );
    if (
      get(
        'SELECT COUNT(*) AS n FROM meet_rooms WHERE host=? AND ended IS NULL AND expires>?',
        host,
        at,
      ).n >= cfg.maxActive
    )
      fail(409, 'quota', 'End an existing meeting before creating another.');
    if (
      get(
        'SELECT COUNT(*) AS n FROM meet_rooms WHERE ended IS NULL AND expires>?',
        at,
      ).n >= cfg.maxRooms
    )
      fail(503, 'capacity', 'Meeting capacity has been reached.');
    const id = nonce();
    run(
      'INSERT INTO meet_rooms(id,host,title,description,config,password,created,scheduled,expires,create_key) VALUES(?,?,?,?,?,?,?,?,?,?)',
      id,
      host,
      title,
      clean(input.description, 1000),
      JSON.stringify(options(input)),
      password,
      at,
      scheduled,
      expires,
      requestKey,
    );
    audit(id, null, 'meeting.created');
    res.status(201).json({ id, invite: invite(req, id) });
  });
  api.get('/meetings', (req, res) => {
    if (!req.user) fail(401, 'login', 'Sign in to view your meetings.');
    const uid = req.user.id;
    res.json({
      meetings: all(
        'SELECT * FROM meet_rooms WHERE host=? ORDER BY created DESC LIMIT 100',
        uid,
      ).map((r) => ({ ...safeRoom(r), invite: invite(req, r.id) })),
      hosting: meetAllowance(db, uid),
      minutes: usage(uid),
      limits: {
        participants: cfg.maxPeople,
        hours: cfg.maxHours,
        activeMeetings: cfg.maxActive,
        monthlyMinutes: cfg.monthlyMinutes,
      },
    });
  });
  api.get('/meetings/:id', (req, res) => {
    const r = lookup(req.params.id),
      p = own(req, r),
      detail = safeRoom(r),
      owner = req.user?.id === r.host;
    if (detail.config.private && !owner && p?.status !== 'admitted') {
      detail.title = 'Private meeting';
      detail.description = '';
    }
    res.json({
      meeting: detail,
      member: p ? state(r, p).member : null,
      owner,
      ready: !!media,
    });
  });
  api.post('/meetings/:id/join', async (req, res) => {
    rate('join:' + req.ip, 40);
    const id = lookup(req.params.id).id;
    return sequential(id, async () => {
      const r = lookup(id),
        policy = JSON.parse(r.config),
        user = req.user,
        host = user?.id === r.host;
      const input = req.body || {};
      live(r);
      requireHostTime(r);
      if (quota(r))
        fail(
          403,
          'quota',
          'The host has reached the monthly meeting allowance.',
        );
      if (!user && !policy.guest)
        fail(401, 'login', 'Sign in to request entry to this meeting.');
      const old = own(req, r);
      if (['removed', 'rejected'].includes(old?.status))
        fail(
          403,
          old.status,
          'Entry was declined or removed for this session.',
        );
      if (['admitted', 'waiting'].includes(old?.status)) {
        run(
          'UPDATE meet_members SET activity=? WHERE room=? AND id=?',
          now(),
          id,
          old.id,
        );
        return res.json(state(r, person(id, old.id)));
      }
      if (!host) {
        if (r.locked) fail(423, 'locked', 'This meeting is locked.');
        if (!old && !(await passwordMatches(input.password, r.password)))
          fail(403, 'password', 'The meeting password is incorrect.');
        live(r);
      }
      const name = clean(input.name, 60) || user?.username,
        roster = people(id);
      if (!name) fail(400, 'name', 'Enter your display name.');
      if (
        !host &&
        roster.filter((item) => item.role !== 'host' && online(item)).length >=
          policy.maxParticipants - 1
      )
        fail(409, 'full', 'This meeting is full.');
      if (
        !host &&
        roster.filter((item) => item.status === 'waiting').length >=
          Math.min(125, policy.maxParticipants * 2)
      )
        fail(409, 'waiting_full', 'The waiting room is full.');
      if (
        !old &&
        get('SELECT COUNT(*) AS n FROM meet_members WHERE room=?', id).n >=
          Math.max(200, policy.maxParticipants * 8)
      )
        fail(409, 'capacity', 'This meeting reached its session capacity.');
      const status = !host && policy.waiting ? 'waiting' : 'admitted',
        memberId = old?.id || nonce();
      let browser = key(req);
      if (!browser) {
        browser = randomBytes(32).toString('hex');
        res.cookie('tb_meet', browser, {
          httpOnly: true,
          sameSite: 'lax',
          secure: cfg.production,
          path: '/api/meet',
          maxAge: 7 * DAY,
        });
      }
      if (old)
        run(
          'UPDATE meet_members SET status=?,name=?,activity=?,left_at=NULL WHERE room=? AND id=?',
          status,
          name,
          now(),
          id,
          memberId,
        );
      else
        run(
          'INSERT INTO meet_members(room,id,browser,uid,name,role,status,created,activity) VALUES(?,?,?,?,?,?,?,?,?)',
          id,
          memberId,
          user ? 'account-' + user.id : digest(browser),
          user?.id ?? null,
          name,
          host ? 'host' : user ? 'participant' : 'guest',
          status,
          now(),
          now(),
        );
      audit(
        id,
        memberId,
        status === 'waiting' ? 'admission.requested' : 'meeting.admitted',
      );
      broadcast(id);
      res.json(state(r, person(id, memberId)));
    });
  });
  api.get('/meetings/:id/events', (req, res) => {
    const r = lookup(req.params.id),
      p = own(req, r);
    live(r);
    if (!p || !['admitted', 'waiting'].includes(p.status))
      fail(403, 'entry', 'Join this meeting first.');
    const group = streams.get(r.id) || new Set();
    if ([...group].filter((item) => item.id === p.id).length >= 2)
      fail(429, 'connections', 'Close an existing meeting tab.');
    streams.set(r.id, group);
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const client = { id: p.id, req, res, timer: null };
    group.add(client);
    res.write('data: ' + JSON.stringify(state(r, p)) + '\n\n');
    const timer = setInterval(() => {
      const current = person(r.id, p.id);
      if (
        !current ||
        blocked(current.uid) ||
        (current.uid && account(req)?.id !== current.uid) ||
        !active(room(r.id)) ||
        !['admitted', 'waiting'].includes(current.status) ||
        !res.write(': alive\n\n')
      )
        res.end();
      else
        run(
          'UPDATE meet_members SET activity=? WHERE room=? AND id=?',
          now(),
          r.id,
          p.id,
        );
    }, 20000);
    client.timer = timer;
    res.on('close', () => {
      clearInterval(timer);
      group.delete(client);
      if (!group.size) streams.delete(r.id);
    });
  });
  api.post('/meetings/:id/token', (req, res) =>
    sequential(lookup(req.params.id).id, async () => {
      const r = lookup(req.params.id),
        p = member(req, r);
      if (!media)
        fail(503, 'media', 'The self-hosted media service is not configured.');
      requireHostTime(r);
      if (quota(r))
        fail(
          403,
          'quota',
          'The host has reached the monthly meeting allowance.',
        );
      rate('token:' + r.id + p.id, 10);
      const policy = JSON.parse(r.config);
      if (
        p.role !== 'host' &&
        people(r.id).filter(
          (item) => item.id !== p.id && item.role !== 'host' && online(item),
        ).length >=
          policy.maxParticipants - 1
      )
        fail(409, 'full', 'This meeting is full.');
      await media.prepare(r);
      live(lookup(r.id));
      requireHostTime(r);
      if (!r.started)
        run(
          'UPDATE meet_rooms SET started=? WHERE id=? AND started IS NULL',
          now(),
          r.id,
        );
      run(
        'UPDATE meet_members SET activity=? WHERE room=? AND id=?',
        now(),
        r.id,
        p.id,
      );
      res.json({
        serverUrl: cfg.media,
        token: await media.token(r, p),
        expiresIn: TOKEN_SECONDS,
      });
    }),
  );
  api.post('/meetings/:id/share', (req, res) =>
    sequential(lookup(req.params.id).id, async () => {
      const r = lookup(req.params.id),
        p = member(req, r);
      if (!media) fail(503, 'media', 'The media service is not configured.');
      if (req.body?.active === true) {
        rate('share:' + r.id + p.id, 12);
        if (!allowedToShare(r, p))
          fail(403, 'sharing', 'The host has restricted screen sharing.');
        if (r.presenter && r.presenter !== p.id)
          fail(409, 'presenter', 'Another participant is already presenting.');
        run(
          'UPDATE meet_rooms SET presenter=?,presenter_at=? WHERE id=?',
          p.id,
          now(),
          r.id,
        );
        try {
          await media.permissions({ ...r, presenter: p.id }, p);
        } catch (error) {
          run(
            'UPDATE meet_rooms SET presenter=NULL,presenter_at=NULL WHERE id=?',
            r.id,
          );
          throw error;
        }
        audit(r.id, p.id, 'presentation.started');
      } else if (r.presenter === p.id) {
        await release(r, p);
        audit(r.id, p.id, 'presentation.stopped');
      }
      broadcast(r.id);
      res.json(state(lookup(r.id), p));
    }),
  );
  api.post('/meetings/:id/leave', (req, res) =>
    sequential(lookup(req.params.id).id, async () => {
      const r = lookup(req.params.id),
        p = own(req, r);
      if (p && ['admitted', 'waiting'].includes(p.status)) {
        run(
          "UPDATE meet_members SET status='left',raised=0 WHERE room=? AND id=?",
          r.id,
          p.id,
        );
        close(r, p);
        broadcast(r.id);
        if (media) await absentOk(media.remove(r.id, p.id));
        await release(r, p, true);
        broadcast(r.id);
      }
      res.sendStatus(204);
    }),
  );
  api.post('/meetings/:id/chat', (req, res) =>
    sequential(lookup(req.params.id).id, () => {
      const r = lookup(req.params.id),
        p = member(req, r),
        settings = JSON.parse(r.config);
      if (!settings.chat)
        fail(403, 'chat', 'Chat is disabled for this meeting.');
      rate('chat:' + r.id + p.id, 20, 15000);
      const body = clean(req.body?.text, 1500);
      if (!body) fail(400, 'chat', 'Enter a message.');
      const data = {
        id: nonce(),
        author: p.id,
        name: p.name,
        body,
        created: now(),
      };
      if (settings.retainChat) {
        run(
          'INSERT INTO meet_chat(id,room,author,name,body,created) VALUES(?,?,?,?,?,?)',
          data.id,
          r.id,
          p.id,
          p.name,
          body,
          data.created,
        );
        run(
          'DELETE FROM meet_chat WHERE room=? AND id IN (SELECT id FROM meet_chat WHERE room=? ORDER BY created DESC,id DESC LIMIT -1 OFFSET 1000)',
          r.id,
          r.id,
        );
      } else chat.set(r.id, [...messages(r), data].slice(-80));
      broadcast(r.id);
      res.status(201).json(data);
    }),
  );
  api.post('/meetings/:id/actions', (req, res) =>
    sequential(lookup(req.params.id).id, async () => {
      const r = lookup(req.params.id),
        input = req.body || {},
        action = clean(input.action, 24);
      if (action === 'delete-history') {
        if (req.user?.id !== r.host)
          fail(403, 'role', 'Only the host can delete meeting history.');
        if (active(r))
          fail(409, 'active', 'End the meeting before deleting its history.');
        await end(r, null);
        run('DELETE FROM meet_rooms WHERE id=?', r.id);
        return res.sendStatus(204);
      }
      if (action === 'cancel-scheduled' || action === 'save-settings') {
        if (req.user?.id !== r.host || !active(r))
          fail(403, 'role', 'Only the host can manage this meeting.');
        if (action === 'cancel-scheduled') {
          await end(r, null);
          return res.sendStatus(204);
        }
        if (r.started || people(r.id).length)
          fail(409, 'active', 'Settings can be changed before anyone joins.');
        const previous = JSON.parse(r.config);
        const settings = options({
          ...previous,
          access: previous.private ? 'private' : 'link',
          ...input,
        });
        const password =
          input.password === undefined
            ? r.password
            : await passwordFor(input.password);
        const scheduled = input.scheduled
          ? Date.parse(input.scheduled)
          : r.scheduled;
        const expires = input.expires
          ? Date.parse(input.expires)
          : input.scheduled
            ? scheduled + cfg.maxHours * 3600000
            : r.expires;
        if (
          !Number.isFinite(scheduled) ||
          scheduled > now() + 365 * DAY ||
          !Number.isFinite(expires) ||
          expires <= Math.max(scheduled, now()) ||
          expires > scheduled + cfg.maxHours * 3600000 ||
          (input.scheduled && scheduled < now() - 60000)
        )
          fail(400, 'schedule', 'Choose a valid start and expiry.');
        run(
          'UPDATE meet_rooms SET title=?,description=?,config=?,password=?,scheduled=?,expires=? WHERE id=?',
          clean(input.title, 100) || r.title,
          input.description === undefined
            ? r.description
            : clean(input.description, 1000),
          JSON.stringify(settings),
          password,
          scheduled,
          expires,
          r.id,
        );
        audit(r.id, null, 'meeting.settings');
        return res.sendStatus(204);
      }
      const actor = member(req, r, action === 'hand' ? null : managers);
      rate('action:' + r.id + actor.id, 60);
      if (
        ['lock', 'transfer', 'promote', 'end', 'microphone'].includes(action) &&
        actor.role !== 'host'
      )
        fail(403, 'role', 'Only the host can do that.');
      const target = input.target
        ? person(r.id, clean(input.target, 24))
        : null;
      if (action === 'hand')
        run(
          'UPDATE meet_members SET raised=? WHERE room=? AND id=?',
          input.value === true ? 1 : 0,
          r.id,
          actor.id,
        );
      else if (action === 'end') await end(r, actor.id);
      else if (action === 'lock')
        run(
          'UPDATE meet_rooms SET locked=? WHERE id=?',
          input.value === true ? 1 : 0,
          r.id,
        );
      else if (action === 'delete-chat') {
        run(
          'DELETE FROM meet_chat WHERE room=? AND id=?',
          r.id,
          clean(input.target, 24),
        );
        if (chat.has(r.id))
          chat.set(
            r.id,
            chat.get(r.id).filter((item) => item.id !== input.target),
          );
      } else {
        if (
          !target ||
          target.role === 'host' ||
          (actor.role === 'moderator' && target.role === 'moderator')
        )
          fail(403, 'target', 'You cannot manage that participant.');
        if (['admit', 'reject'].includes(action)) {
          if (target.status !== 'waiting')
            fail(409, 'admission', 'This request is no longer pending.');
          if (
            action === 'admit' &&
            people(r.id).filter((p) => p.role !== 'host' && online(p)).length >=
              JSON.parse(r.config).maxParticipants - 1
          )
            fail(409, 'full', 'This meeting is full.');
          run(
            'UPDATE meet_members SET status=?,activity=? WHERE room=? AND id=?',
            action === 'admit' ? 'admitted' : 'rejected',
            now(),
            r.id,
            target.id,
          );
        } else if (action === 'remove') {
          run(
            "UPDATE meet_members SET status='removed',raised=0 WHERE room=? AND id=?",
            r.id,
            target.id,
          );
          close(r, target);
          broadcast(r.id);
          if (media) await absentOk(media.remove(r.id, target.id));
          await release(r, target, true);
        } else if (action === 'mute') {
          if (!media) fail(503, 'media', 'Media service unavailable.');
          await media.mute(r.id, target.id);
        } else if (action === 'unmute-request') {
          for (const client of streams.get(r.id) || [])
            if (client.id === target.id)
              client.res.write(
                'event: notice\ndata: "The host asked you to unmute your microphone."\n\n',
              );
        } else if (['sharing', 'microphone', 'promote'].includes(action)) {
          if (target.status !== 'admitted')
            fail(409, 'entry', 'This participant is no longer admitted.');
          if (action === 'sharing') {
            if (input.value !== true) await release(r, target);
            run(
              'UPDATE meet_members SET share=? WHERE room=? AND id=?',
              input.value === true ? 1 : 0,
              r.id,
              target.id,
            );
          }
          if (action === 'microphone')
            run(
              'UPDATE meet_members SET mic=? WHERE room=? AND id=?',
              input.value === true ? 1 : 0,
              r.id,
              target.id,
            );
          if (action === 'promote')
            run(
              'UPDATE meet_members SET role=? WHERE room=? AND id=?',
              input.value === true
                ? 'moderator'
                : target.uid
                  ? 'participant'
                  : 'guest',
              r.id,
              target.id,
            );
          const updated = person(r.id, target.id),
            meeting = lookup(r.id);
          if (
            meeting.presenter === target.id &&
            !allowedToShare(meeting, updated)
          )
            await release(meeting, updated);
          if (media) await absentOk(media.permissions(lookup(r.id), updated));
        } else if (action === 'transfer') {
          if (!target.uid || target.status !== 'admitted')
            fail(400, 'target', 'Transfer hosting to a signed-in participant.');
          if (!meetAllowance(db, target.uid).remainingMs)
            fail(
              409,
              'host_time',
              'This participant has used today’s hosting time.',
            );
          db.exec('BEGIN IMMEDIATE');
          try {
            run(
              "UPDATE meet_members SET role='moderator' WHERE room=? AND id=?",
              r.id,
              actor.id,
            );
            run(
              "UPDATE meet_members SET role='host' WHERE room=? AND id=?",
              r.id,
              target.id,
            );
            run(
              'UPDATE meet_rooms SET host=?,create_key=NULL WHERE id=?',
              target.uid,
              r.id,
            );
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
          const updated = lookup(r.id),
            old = person(r.id, actor.id);
          if (updated.presenter === actor.id && !allowedToShare(updated, old))
            await release(updated, old);
        } else fail(400, 'action', 'Unknown meeting action.');
      }
      if (!['hand', 'end'].includes(action))
        audit(r.id, actor.id, action, target?.id ?? null);
      broadcast(r.id);
      res.sendStatus(204);
    }),
  );
  function admin(req) {
    if (!cfg.admins.has(req.user?.id))
      fail(403, 'admin', 'Administrator access is required.');
  }
  api.get('/admin', (req, res) => {
    admin(req);
    res.json({
      active: get(
        'SELECT COUNT(*) AS n FROM meet_rooms WHERE started IS NOT NULL AND ended IS NULL AND expires>?',
        now(),
      ).n,
      participants: get(
        'SELECT COUNT(*) AS n FROM meet_members WHERE sid IS NOT NULL',
      ).n,
      history: get('SELECT COUNT(*) AS n FROM meet_rooms').n,
      minutes: Math.floor(
        get('SELECT COALESCE(SUM(seconds),0) AS n FROM meet_members').n / 60,
      ),
      media: healthy,
      apiErrors: errors,
      cpus: availableParallelism(),
      rss: process.memoryUsage().rss,
      memory: totalmem(),
      uptime: process.uptime(),
      rooms: all(
        'SELECT id,started,expires FROM meet_rooms WHERE started IS NOT NULL AND ended IS NULL AND expires>? ORDER BY started DESC LIMIT 50',
        now(),
      ),
      audit: all(
        'SELECT room,action,created FROM meet_events ORDER BY id DESC LIMIT 50',
      ),
    });
  });
  api.post('/admin', (req, res) => {
    admin(req);
    rate('admin:' + req.user.id, 30);
    if (['disable', 'enable'].includes(req.body?.action)) {
      const user = get(
        'SELECT id FROM users WHERE username=?',
        clean(req.body.username, 40).toLowerCase(),
      );
      if (!user || user.id === req.user.id)
        fail(400, 'account', 'Choose a different existing account.');
      if (req.body.action === 'disable')
        run('INSERT OR IGNORE INTO meet_disabled VALUES(?,?)', user.id, now());
      else run('DELETE FROM meet_disabled WHERE uid=?', user.id);
      console.info(
        JSON.stringify({
          event: 'meet.admin.account-status',
          actor: req.user.id,
          target: user.id,
          action: req.body.action,
        }),
      );
      return res.sendStatus(204);
    }
    if (req.body?.action !== 'end')
      fail(400, 'action', 'Unknown administrative action.');
    return sequential(lookup(req.body.id).id, async () => {
      const r = lookup(req.body.id);
      audit(r.id, 'admin:' + req.user.id, 'admin.termination');
      await end(r, 'admin:' + req.user.id);
      res.sendStatus(204);
    });
  });
  api.use((_req, res) =>
    res
      .status(404)
      .json({ code: 'missing', error: 'The Meet endpoint does not exist.' }),
  );
  api.use((error, req, res, _next) => {
    if (error.meet)
      return res
        .status(error.status)
        .json({ code: error.code, error: error.message });
    if ([400, 413].includes(error.status))
      return res.status(error.status).json({
        code: 'request',
        error: 'The request is invalid or too large.',
      });
    errors++;
    console.error(
      JSON.stringify({
        event: 'meet.request.failed',
        requestId: req.requestId,
        type: error.name,
        code: error.code,
        status: error.status,
      }),
    );
    res.status(503).json({
      code: 'unavailable',
      error:
        'Meet could not complete the request. Check the connection and try again.',
    });
  });
  app.use('/api/meet', api);
  // The public signaling ingress calls this before upgrading an RTC connection.
  app.get('/meet/hooks/signal', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!limits.hit('signal:' + req.ip, { limit: 120, windowMs: 60000 }))
      return res.sendStatus(429);
    if (!media) return res.sendStatus(503);
    let grants;
    try {
      const url = new URL(
        req.get('X-Forwarded-Uri') || '',
        'http://signaling.local',
      );
      if (!/^\/rtc(?:\/|$)/.test(url.pathname)) return res.sendStatus(404);
      const encoded =
        url.searchParams.get('access_token') ||
        req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
      if (!encoded || encoded.length > 8192) return res.sendStatus(401);
      grants = await media.grants(encoded);
    } catch {
      return res.sendStatus(401);
    }
    const id = grants.video?.room?.match(/^tb-meet-([\w-]{24})$/)?.[1];
    const r = id && room(id),
      p = r && typeof grants.sub === 'string' && person(id, grants.sub);
    if (
      !active(r) ||
      !p ||
      p.status !== 'admitted' ||
      blocked(p.uid) ||
      blocked(r.host) ||
      hostTimeUsed(r) ||
      grants.video?.roomJoin !== true
    )
      return res.sendStatus(403);
    const available = publication(r, p).canPublishSources;
    const byName = {
      camera: 1,
      microphone: 2,
      screen_share: 3,
      screen_share_audio: 4,
    };
    if (
      grants.video.canPublish &&
      (!grants.video.canPublishSources?.length ||
        grants.video.canPublishSources.some(
          (value) => !available.includes(byName[value] ?? value),
        ))
    )
      return res.sendStatus(403);
    res.sendStatus(204);
  });
  app.post(
    '/meet/hooks/livekit',
    express.text({
      type: ['application/webhook+json', 'application/json'],
      limit: '128kb',
    }),
    async (req, res) => {
      if (!media) return res.sendStatus(503);
      let event;
      try {
        event = await media.verify(req.body, req.get('Authorization'));
      } catch {
        return res.sendStatus(401);
      }
      const id = event.room?.name?.match(/^tb-meet-([\w-]{24})$/)?.[1];
      if (!id || !event.id) return res.sendStatus(204);
      await sequential(id, async () => {
        const r = room(id),
          info = event.participant,
          p = info && person(id, info.identity);
        if (get('SELECT 1 FROM meet_webhooks WHERE id=?', event.id)) return;
        if (info && event.event === 'participant_joined') {
          if (!active(r) || !p || p.status !== 'admitted' || blocked(p.uid))
            await absentOk(media.remove(id, info.identity));
        }
        if (r && p?.sid === info?.sid && info) {
          if (event.event === 'participant_left') {
            close(r, p);
            await release(r, p, true);
          }
          if (
            event.event === 'track_unpublished' &&
            Number(event.track?.source) === 3
          )
            await release(r, p);
        }
        run('INSERT OR IGNORE INTO meet_webhooks VALUES(?,?)', event.id, now());
        broadcast(id);
      });
      res.sendStatus(204);
    },
  );
  app.use(
    '/meet/assets',
    (req, res, next) => {
      if (/\.html$/.test(req.path)) return res.sendStatus(404);
      next();
    },
    express.static(path, { index: false, dotfiles: 'deny' }),
  );
  app.get([routePattern, '/tools/meet', '/tools/meet/'], (req, res) => {
    const privatePage = ![
      '/meet',
      '/meet/',
      '/tools/meet',
      '/tools/meet/',
    ].includes(req.path);
    const connect = cfg.media
      ? cfg.media + ' ' + cfg.media.replace(/^ws/, 'http')
      : '';
    res.set({
      'Content-Security-Policy':
        security + " connect-src 'self' " + connect + ';',
      'Permissions-Policy':
        'camera=(self), microphone=(self), display-capture=(self)',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': privatePage ? 'no-store' : 'no-cache',
    });
    if (privatePage) res.set('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path + (privatePage ? 'app.html' : 'landing.html'));
  });
  async function sweep() {
    if (sweeping) return;
    sweeping = true;
    const at = now();
    try {
      limits.purgeExpired(at);
      run(
        "UPDATE meet_members SET status='left' WHERE status='waiting' AND activity<?",
        at - 120000,
      );
      run('DELETE FROM meet_host_time WHERE expires<?', at - 2 * DAY);
      run('DELETE FROM meet_webhooks WHERE created<?', at - DAY);
      run('DELETE FROM meet_rooms WHERE expires<?', at - cfg.retention * DAY);
      for (const item of all(
        'SELECT id FROM meet_rooms WHERE ended IS NULL AND expires<=? LIMIT 20',
        at,
      )) {
        await sequential(item.id, () => end(lookup(item.id), null)).catch(
          () => {},
        );
      }
      if (!media) return;
      const rooms = await media.health();
      healthy = true;
      for (const live of rooms.filter((item) =>
        item.name.startsWith('tb-meet-'),
      )) {
        const id = live.name.slice(8);
        await sequential(id, async () => {
          const r = room(id);
          if (!active(r)) {
            if (r) await end(r, null);
            else await absentOk(media.end(id));
            return;
          }
          if (blocked(r.host) || quota(r) || hostTimeUsed(r)) {
            await end(r, null);
            return;
          }
          let actual;
          try {
            actual = await media.list(id);
          } catch (error) {
            if (missing(error)) return;
            throw error;
          }
          const present = new Set();
          for (const info of actual) {
            const p = person(id, info.identity);
            if (!p || p.status !== 'admitted' || blocked(p.uid)) {
              await absentOk(media.remove(id, info.identity));
              if (p) {
                close(r, p);
                await release(lookup(id), p, true);
              }
              continue;
            }
            present.add(p.id);
            if (p.sid !== info.sid) {
              if (p.sid) close(r, p);
              run(
                'UPDATE meet_members SET sid=?,joined=?,activity=? WHERE room=? AND id=?',
                info.sid,
                at,
                at,
                id,
                p.id,
              );
              await absentOk(media.permissions(lookup(id), p));
            }
          }
          for (const p of people(id)) {
            if (p.sid && !present.has(p.id)) {
              close(r, p);
              await release(lookup(id), p, true);
            } else if (
              r.presenter === p.id &&
              r.presenter_at &&
              at - r.presenter_at > 20000 &&
              !actual
                .find((info) => info.identity === p.id)
                ?.tracks.some((track) => Number(track.source) === 3)
            )
              await release(lookup(id), p, !present.has(p.id));
          }
          broadcast(id);
        }).catch(() => {});
      }
      const present = new Set(rooms.map((item) => item.name));
      for (const item of all(
        'SELECT id FROM meet_rooms WHERE ended IS NULL AND started<? LIMIT 2000',
        at - 120000,
      )) {
        if (!present.has(media.name(item.id))) {
          await sequential(item.id, async () => {
            const r = room(item.id);
            if (r && !r.ended && !(await media.exists(item.id)))
              await end(r, null);
          }).catch(() => {});
        }
      }
      for (const r of all(
        'SELECT * FROM meet_rooms WHERE ended IS NULL AND presenter IS NOT NULL LIMIT 2000',
      )) {
        if (present.has(media.name(r.id))) continue;
        const p = person(r.id, r.presenter);
        if (p) {
          close(r, p);
          await release(r, p, true);
        }
      }
    } catch {
      healthy = false;
    } finally {
      sweeping = false;
    }
  }
  const runSweep = () => {
    const task = sweep();
    sweepTasks.add(task);
    void task.then(
      () => sweepTasks.delete(task),
      () => sweepTasks.delete(task),
    );
    return task;
  };
  const timer = setInterval(runSweep, media ? 5000 : 60000);
  timer.unref();
  void runSweep();
  return {
    close: async () => {
      clearInterval(timer);
      for (const group of streams.values()) {
        for (const client of group) {
          clearInterval(client.timer);
          if (!client.res.writableEnded) client.res.end();
        }
      }
      streams.clear();
      await Promise.allSettled([...sweepTasks]);
    },
  };
}
