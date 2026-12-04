import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { readFileSync } from 'node:fs';
import { installPartnerLikes } from './partner-likes.mjs';

test('partner articles tally distinct browser votes and remove a like on unlike', async t => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./migrations/010-partner-article-votes.sql', import.meta.url), 'utf8'));
  const app = express();
  app.use(express.json());
  installPartnerLikes(app, db);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/partners/likes';
  const pizza = base + '/peter-v-pizzeria';
  const buddy = base + '/brandbuddy-promotions';
  const vote = (url, cookie, liked) => fetch(url, {
    method:'PUT',
    headers:{ 'Content-Type':'application/json', cookie },
    body:JSON.stringify({ liked }),
  });
  const cookie = async url => {
    const response = await fetch(url + '?prepare=1');
    const { ready } = await response.json();
    assert.equal(ready, true);
    const value = response.headers.get('set-cookie');
    assert.match(value, /HttpOnly/);
    assert.match(value, /SameSite=Strict/);
    return value.split(';')[0];
  };
  const count = async () => Object.fromEntries((await (await fetch(base)).json()).partners
    .map(({slug, likes}) => [slug, likes]));
  assert.deepEqual(await count(), { 'peter-v-pizzeria':0, 'brandbuddy-promotions':0 });
  assert.equal((await fetch(pizza)).headers.get('set-cookie'), null);
  assert.equal((await vote(pizza, '', true)).status, 409);
  const first = await cookie(pizza);
  const second = await cookie(buddy);
  assert.notEqual(first, second);
  const invalidCookie = first.slice(0, -1) + (first.endsWith('a') ? 'b' : 'a');
  assert.equal((await vote(pizza, invalidCookie, true)).status, 409);
  assert.equal((await vote(pizza, first, 'true')).status, 400);
  assert.equal((await vote(base + '/unlisted', first, true)).status, 404);

  const repeated = await Promise.all([vote(buddy, first, true), vote(buddy, first, true)]);
  for (const response of repeated) assert.deepEqual(await response.json(), {likes:1, liked:true});
  assert.deepEqual(await (await vote(buddy, second, true)).json(), {likes:2, liked:true});
  assert.deepEqual(await (await vote(pizza, first, true)).json(), {likes:1, liked:true});
  assert.deepEqual(await count(), { 'peter-v-pizzeria':1, 'brandbuddy-promotions':2 });
  assert.deepEqual(await (await fetch(buddy, {headers:{cookie:first}})).json(), {likes:2, liked:true, ready:true});
  assert.deepEqual(await (await vote(buddy, first, false)).json(), {likes:1, liked:false});
  assert.deepEqual(await (await vote(buddy, first, false)).json(), {likes:1, liked:false});
  assert.deepEqual(await (await fetch(buddy, {headers:{cookie:second}})).json(), {likes:1, liked:true, ready:true});
});
