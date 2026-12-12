import { points, retrieved } from './points.js';
export { points, retrieved };
export const materials = [
  ['Plasty', 'Plastic', '#dca627'],
  ['Papier', 'Paper', '#286ace'],
  ['Sklo', 'Glass', '#188457'],
  ['Zmesový odpad', 'Residual', '#535a68'],
];
export const teams = [
  ['Zvoz A', 'Collection A'],
  ['Zvoz B', 'Collection B'],
  ['Čistota', 'Street care'],
  ['Údržba', 'Repairs'],
  ['Zeleň', 'Green spaces'],
  ['Osvetlenie', 'Lighting'],
];
export const topics = [
  {
    title: ['Plná nádoba', 'Full bin'],
    detail: ['Potrebný mimoriadny odvoz', 'Additional pickup requested'],
    hours: 8,
    crews: [0, 1],
    bin: true,
    result: ['Nádoba vyprázdnená', 'Container emptied'],
  },
  {
    title: ['Poškodená nádoba', 'Damaged bin'],
    detail: ['Nefunguje otváranie nádoby', 'Lid mechanism is stuck'],
    hours: 16,
    crews: [3],
    bin: true,
    result: ['Nádoba opravená', 'Bin repaired'],
  },
  {
    title: ['Odpad vedľa stojiska', 'Litter near the station'],
    detail: ['Upratanie okolia', 'Street cleaning requested'],
    hours: 8,
    crews: [2],
    bin: false,
    result: ['Okolie upratané', 'Area cleared'],
  },
  {
    title: ['Chodník', 'Footpath'],
    detail: ['Nerovný povrch pri stojisku', 'Uneven paving near the station'],
    hours: 24,
    crews: [3],
    bin: false,
    result: ['Povrch zarovnaný', 'Surface repaired'],
  },
  {
    title: ['Zeleň', 'Green spaces'],
    detail: ['Prerastené kríky pri stojisku', 'Overgrown shrubs nearby'],
    hours: 24,
    crews: [4],
    bin: false,
    result: ['Kríky upravené', 'Shrubs trimmed'],
  },
  {
    title: ['Osvetlenie', 'Street lighting'],
    detail: ['Svetlo pri stojisku nesvieti', 'A nearby lamp is out'],
    hours: 16,
    crews: [5],
    bin: false,
    result: ['Svetlo obnovené', 'Lamp restored'],
  },
];
export const impacts = [
  ['Na jednom mieste', 'One spot affected'],
  ['Obmedzený prístup', 'Restricted access'],
];
export const phases = [
  ['Prijatý', 'Received'],
  ['Naplánovaný', 'Scheduled'],
  ['V riešení', 'In progress'],
  ['Na kontrolu', 'For review'],
  ['Vyriešený', 'Resolved'],
];
export const historyLabels = [
  ['Prijatý podnet', 'Report created'],
  ['Pridelený výjazd', 'Visit scheduled'],
  ['Začiatok práce', 'Work started'],
  ['Dokončenie práce', 'Work completed'],
  ['Potvrdenie riešenia', 'Resolution verified'],
  ['Vrátené na opravu', 'Reopened'],
];
export const badge = (id) => 'MS-' + String(id).padStart(4, '0');
export const MAX_HOUR = 240;
export function slot(n, sk) {
  return (
    (sk ? 'Deň ' : 'Day ') +
    (Math.floor(n / 8) + 1) +
    ' · ' +
    String(8 + (n % 8)).padStart(2, '0') +
    ':00'
  );
}
export function distance(a, b) {
  const radians = Math.PI / 180;
  const [, p, l] = points[a],
    [, q, m] = points[b];
  const h =
    Math.sin(((p - q) * radians) / 2) ** 2 +
    Math.cos(p * radians) * Math.cos(q * radians) * Math.sin(((l - m) * radians) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(h)));
}
export const deadline = (ticket) =>
  ticket.created + topics[ticket.topic].hours / (1 + ticket.impact);
export const open = (ticket) => ticket.status < 4;
// The target hour is the first hour overdue. Review can happen later.
const due = (ticket, hour) => hour >= deadline(ticket);
export const late = (s, ticket) => ticket.status < 3 && due(ticket, s.hour);
export const finishedInTime = (ticket) => ticket.finished !== null && !due(ticket, ticket.finished);
export function nearby(s, point, topic, material) {
  return s.cases.filter(
    (ticket) =>
      open(ticket) &&
      ticket.topic === topic &&
      ticket.material === material &&
      distance(ticket.point, point) <= 125
  );
}
export function free(s, team, hour) {
  return (
    hour >= s.hour &&
    hour < s.hour + 16 &&
    hour < MAX_HOUR &&
    !s.cases.some(
      (x) =>
        x.log.some((e) => e[1] === 1 && e[2] === team && e[3] === hour) ||
        (x.team === team && x.status === 2 && hour === s.hour)
    )
  );
}
export function firstSlot(s, team) {
  for (let n = s.hour; n < s.hour + 16; n++) if (free(s, team, n)) return n;
  return null;
}
export function queue(s) {
  return s.cases
    .filter((c) => c.status === 0)
    .sort((a, b) => deadline(a) - deadline(b) || a.id - b.id);
}
export function propose(s) {
  for (const ticket of queue(s)) {
    const options = topics[ticket.topic].crews
      .map((team) => [team, firstSlot(s, team)])
      .filter((x) => x[1] !== null)
      .sort((a, b) => a[1] - b[1]);
    if (options.length) return [ticket.id, ...options[0]];
  }
  return null;
}
export const cityUrl = 'https://opendata.trnava.sk/sk/dataset/kontajnerove-hniezda';
export const formUrl =
  'https://www.trnava.sk/zivotne-situacie/806/vybavovanie-staznosti-a-podnetov';
