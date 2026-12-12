import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeDesk } from '../server.mjs';
import { makeReadings, parseLevels } from '../readings.js';
import { points } from '../web/points.js';
const fixture = () => ({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [points[0][2], points[0][1]] },
      properties: {
        id: 'hidden',
        name: 'Kontajnery ' + points[0][0],
        bins: [{ type: 'Plastic', volume: points[0][3][0][1], level: 71 }],
      },
    },
  ],
});
test('Unknown values, moving coordinates and duplicates never overwrite known points', () => {
  const f = fixture();
  assert.equal(parseLevels(f)[0][0], 71);
  assert.ok(!JSON.stringify(parseLevels(f)).includes('hidden'));
  f.features[0].properties.bins[0].level = 105;
  assert.throws(() => parseLevels(f));
  f.features[0].properties.bins[0].level = 70;
  f.features[0].geometry.coordinates[0] += 0.01;
  assert.throws(() => parseLevels(f));
  const x = fixture();
  x.features.push(x.features[0]);
  assert.throws(() => parseLevels(x), /duplicate/);
});
test('The feed shares requests, sends an empty body object and dates stale results', async () => {
  let time = 1000,
    calls = 0;
  const read = makeReadings(
    async (url, init) => {
      calls++;
      assert.equal(init.body, '{}');
      assert.equal(init.redirect, 'manual');
      assert.deepEqual(Object.keys(init.headers), ['Content-Type']);
      assert.equal(new URL(url).hostname, 'opendata.trnava.sk');
      if (calls > 1) throw Error('offline');
      return Response.json(fixture());
    },
    () => time
  );
  const results = await Promise.all([read(), read(), read()]);
  assert.equal(calls, 1);
  assert.equal((await results[0].json()).at, time);
  time += 280000;
  assert.equal((await (await read()).json()).stale, false);
  time += 25000;
  assert.equal((await (await read()).json()).stale, true);
  assert.equal(calls, 2);
  await read();
  assert.equal(calls, 2);
  assert.equal((await makeReadings(async () => Response.json({}))()).status, 503);
});
test('Only one of sixteen simultaneous reports commits in the shared SQL snapshot', async (t) => {
  const server = await makeDesk();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const home = 'http://127.0.0.1:' + server.address().port;
  const send = async (data = {}, key = 'ab'.repeat(16), headers = {}) => {
    const r = await fetch(home + '/api/civic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sandbox-key': key, ...headers },
      body: JSON.stringify(data),
    });
    return { status: r.status, ...(await r.json()) };
  };
  assert.equal((await send()).revision, 0);
  assert.equal((await send({}, 'abc')).status, 403);
  assert.equal((await send({}, undefined, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await send({ action: ['tick'], revision: 0, extra: 1 })).status, 400);
  const file = ['file', 73, 2, 4, 0];
  const tries = await Promise.all(
    Array.from({ length: 16 }, () => send({ revision: 0, action: file }))
  );
  assert.equal(tries.filter((v) => v.status === 200).length, 1);
  assert.equal(tries.filter((v) => v.status === 409).length, 15);
  assert.equal((await send()).state.cases.length, 8);
  assert.equal((await send({ revision: 1, action: file })).status, 422);
  assert.equal((await send({}, 'bb'.repeat(16))).state.cases.length, 7);
  const pair = await Promise.all([
    send({ revision: 1, action: ['assign', 8, 2, 8] }),
    send({ revision: 1, action: ['assign', 4, 2, 8] }),
  ]);
  assert.equal(pair.filter((v) => v.status === 200).length, 1);
  assert.equal((await send()).revision, 2);
  assert.equal((await fetch(home + '/api/civic')).status, 405);
  assert.equal((await fetch(home + '/api/zber', { method: 'POST' })).status, 405);
  assert.equal((await fetch(home + '/map.svg')).status, 200);
  assert.equal((await fetch(home + '/schema.sql')).status, 404);
});
