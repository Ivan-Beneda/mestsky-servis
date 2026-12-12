import { points, topics, MAX_HOUR, open, free, propose } from './web/data.js';
class RuleError extends Error {
  name = 'RuleError';
}
const allow = (value, msg = 'invalid') => {
  if (!value) throw new RuleError(msg);
};
export const blank = () => ({ hour: 0, cases: [] });
const lengths = {
  file: 5,
  follow: 2,
  assign: 4,
  start: 2,
  finish: 2,
  check: 2,
  reopen: 2,
  tick: 1,
  suggest: 1,
};
function assign(s, ticket, team, hour) {
  allow(ticket.status === 0, 'changed');
  allow(topics[ticket.topic].crews.includes(team), 'crew');
  allow(free(s, team, hour), 'occupied');
  ticket.status = 1;
  ticket.team = team;
  ticket.visit = hour;
  ticket.log.push([s.hour, 1, team, hour]);
}
export function transition(input, action) {
  allow(
    Array.isArray(action) && typeof action[0] === 'string' && Object.hasOwn(lengths, action[0])
  );
  const [op, n, k, m, impact] = action;
  allow(
    action.length === lengths[op] && action.slice(1).every((v) => Number.isSafeInteger(v) && v >= 0)
  );
  const s = structuredClone(input);
  if (op === 'tick') {
    allow(s.hour < MAX_HOUR, 'closed');
    s.hour++;
  } else if (op === 'file') {
    allow(s.cases.length < 60 && s.hour < MAX_HOUR - 16, 'full');
    allow(n < points.length && k < topics.length && impact < 2);
    allow(topics[k].bin ? m < 4 && !!points[n][3][m] : m === 4, 'material');
    allow(
      !s.cases.some((c) => open(c) && c.topic === k && c.point === n && c.material === m),
      'duplicate'
    );
    s.cases.push({
      id: s.cases.length + 1,
      point: n,
      topic: k,
      material: m,
      impact,
      status: 0,
      team: null,
      visit: null,
      created: s.hour,
      finished: null,
      following: false,
      reopened: false,
      log: [[s.hour, 0]],
    });
  } else if (op === 'suggest') {
    const option = propose(s);
    allow(option, 'occupied');
    const [id, team, hour] = option;
    assign(s, s.cases[id - 1], team, hour);
  } else {
    const c = s.cases[n - 1];
    allow(!!c);
    switch (op) {
      case 'follow':
        c.following = !c.following;
        break;
      case 'assign':
        assign(s, c, k, m);
        break;
      case 'start':
        allow(c.status === 1, 'changed');
        allow(c.visit <= s.hour, 'early');
        allow(!s.cases.some((x) => x.team === c.team && x.status === 2), 'crewBusy');
        c.status = 2;
        c.log.push([s.hour, 2]);
        break;
      case 'finish':
        allow(c.status === 2, 'changed');
        c.status = 3;
        c.finished = s.hour;
        c.log.push([s.hour, 3]);
        break;
      case 'check':
        allow(c.status === 3, 'changed');
        c.status = 4;
        c.log.push([s.hour, 4]);
        break;
      case 'reopen':
        allow(c.status === 3 && !c.reopened && s.hour < MAX_HOUR, 'changed');
        c.status = 0;
        c.team = null;
        c.visit = null;
        c.finished = null;
        c.reopened = true;
        c.log.push([s.hour, 5]);
        break;
    }
  }
  return s;
}
// Each incident is fictional. None is inferred from real fill levels.
export function initial() {
  let s = blank();
  const play = (...a) => (s = transition(s, a));
  play('file', 34, 3, 4, 0);
  play('assign', 1, 3, 0);
  play('start', 1);
  play('tick');
  play('finish', 1);
  play('check', 1);
  play('file', 61, 0, 1, 0);
  play('assign', 2, 1, 2);
  play('tick');
  play('start', 2);
  play('tick');
  play('finish', 2);
  play('file', 11, 4, 4, 0);
  play('assign', 3, 4, 6);
  play('file', 41, 2, 4, 1);
  play('file', 81, 5, 4, 0);
  for (let n = 0; n < 4; n++) play('tick');
  play('start', 3);
  play('file', 48, 0, 0, 0);
  play('file', 0, 1, 2, 0);
  play('assign', 7, 3, 8);
  play('follow', 2);
  play('follow', 4);
  return s;
}
