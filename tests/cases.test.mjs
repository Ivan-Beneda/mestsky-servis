import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, initial, transition as act } from '../rules.js';
import {
  points,
  nearby,
  free,
  late,
  finishedInTime,
  propose,
  slot,
  distance,
  firstSlot,
  deadline,
} from '../web/data.js';
const file = (point = 0, topic = 0, bin = 0, impact = 0) => ['file', point, topic, bin, impact];
const play = (s, ...actions) => actions.reduce(act, s);
test('The snapshot covers known public amenities, with no identity fields', () => {
  assert.equal(points.length, 123);
  assert.equal(points.flatMap((p) => p[3]).filter(Boolean).length, 490);
  assert.equal(points.length, new Set(points.map((p) => p[0])).size);
  assert.equal(distance(0, 0), 0);
  assert.equal(distance(1, 2), distance(2, 1));
  assert.ok(distance(1, 2) > 0);
  assert.equal(slot(8, true), 'Deň 2 · 08:00');
});
test('Prevent open duplicates and suggest nearby records, but separate materials', () => {
  const s = act(blank(), file());
  assert.throws(() => act(s, file(0, 0, 0, 1)), /duplicate/);
  assert.equal(nearby(s, 1, 0, 0).length, 1);
  assert.equal(nearby(s, 1, 0, 1).length, 0);
  assert.equal(act(s, file(0, 0, 1)).cases.length, 2);
  const other = act(s, ['follow', 1]);
  assert.equal(other.cases[0].following, true);
  assert.equal(s.cases[0].following, false);
});
test('Reject unavailable materials and arbitrary fields', () => {
  const spot = points.findIndex((p) => p[3].includes(null));
  assert.throws(() => act(blank(), file(spot, 0, points[spot][3].indexOf(null))), /material/);
  for (const command of [
    file(500),
    file(0, 0, 4),
    file(0, 3, 2),
    file(0, 6, 0),
    file(1, 1, 1, 2),
    ['file', '0', 0, 0, 0],
    ['file', -1, 0, 0, 0],
    ['assign', 0, 1, 1],
    ['__proto__'],
    ['set', 'address'],
    [],
    null,
  ]) {
    assert.throws(() => act(blank(), command));
  }
});
test('Restricted access halves the illustrative target and has scheduling priority', () => {
  let s = play(blank(), file(), file(1, 0, 1, 1));
  assert.equal(deadline(s.cases[1]), 4);
  assert.deepEqual(propose(s), [2, 0, 0]);
  s = act(s, ['suggest']);
  assert.deepEqual(propose(s), [1, 1, 0]);
  for (let n = 0; n < 4; n++) s = act(s, ['tick']);
  assert.equal(late(s, s.cases[1]), true);
  assert.equal(late(s, s.cases[0]), false);
});
test('Dispatch uses the same exclusive target hour before and after verification', () => {
  const state = initial();
  const ticket = state.cases[3];
  assert.equal(state.hour, deadline(ticket));
  assert.equal(late(state, ticket), true);
  assert.equal(finishedInTime(ticket), false);
  const closed = play(state, ['suggest'], ['start', 4], ['finish', 4], ['check', 4]);
  const reviewed = closed.cases.filter((c) => c.status === 4);
  assert.equal(reviewed.length, 2);
  assert.deepEqual(reviewed.filter(finishedInTime).map((c) => c.id), [1]);

  const assigned = play(blank(), file(0, 0, 0, 1), ['suggest'], ['start', 1]);
  const before = play(assigned, ['tick'], ['tick'], ['tick']);
  const early = play(before, ['finish', 1], ['tick'], ['tick'], ['check', 1]);
  assert.equal(early.cases[0].finished, deadline(early.cases[0]) - 1);
  assert.equal(finishedInTime(early.cases[0]), true);
  const lateFinish = play(before, ['tick'], ['tick'], ['finish', 1], ['check', 1]);
  assert.equal(finishedInTime(lateFinish.cases[0]), false);
});
test('A qualified crew owns its slot, including after completing work', () => {
  const s = play(blank(), file(), file(1));
  assert.throws(() => act(s, ['assign', 1, 5, 0]), /crew/);
  assert.throws(() => act(s, ['assign', 1, 0, 16]), /occupied/);
  const plan = act(s, ['assign', 1, 0, 1]);
  assert.throws(() => act(plan, ['start', 1]), /early/);
  assert.throws(() => act(plan, ['assign', 2, 0, 1]), /occupied/);
  const x = play(plan, ['tick'], ['start', 1], ['finish', 1]);
  assert.equal(free(x, 0, 1), false);
  assert.equal(firstSlot(x, 0), 2);
  assert.equal(free(x, 1, 1), true);
});
test('An active crew cannot start another visit even if its slot has arrived', () => {
  const x = play(
    blank(),
    file(),
    file(1),
    ['assign', 1, 0, 0],
    ['assign', 2, 0, 1],
    ['start', 1],
    ['tick']
  );
  assert.throws(() => act(x, ['start', 2]), /crewBusy/);
  assert.equal(play(x, ['finish', 1], ['start', 2]).cases[1].status, 2);
});
test('Review is mandatory and one rework is retained in history', () => {
  let s = act(blank(), file());
  assert.throws(() => act(s, ['check', 1]), /changed/);
  s = play(s, ['assign', 1, 0, 0], ['start', 1], ['finish', 1], ['reopen', 1]);
  assert.equal(s.cases[0].finished, null);
  assert.equal(s.cases[0].team, null);
  s = play(s, ['assign', 1, 1, 0], ['start', 1], ['finish', 1]);
  assert.throws(() => act(s, ['reopen', 1]), /changed/);
  s = play(s, ['check', 1], file());
  assert.deepEqual(
    s.cases[0].log.map((x) => x[1]),
    [0, 1, 2, 3, 5, 1, 2, 3, 4]
  );
  assert.equal(s.cases[1].id, 2);
  assert.throws(() => act(s, ['check', 1]), /changed/);
});
test('Seed cases are deterministic and bounded', () => {
  const s = initial();
  assert.equal(s.cases.length, 7);
  assert.deepEqual(initial(), s);
  let a = blank();
  for (let p = 0; p < 60; p++) a = act(a, file(p, 3, 4));
  assert.throws(() => act(a, file(61, 3, 4)), /full/);
});
