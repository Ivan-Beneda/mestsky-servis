import { points } from './points.js';
const paths = {
  place: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  stack: 'M4 3h16v6H4zM4 14h16v6H4zm4-8h.1M8 17h.1',
  tools: 'M2 5h20v15H2zM8 5V2h8v3M2 11h20M10 10v3h4v-3',
  check: 'M4 12l5 5L20 6',
  cross: 'M5 5l14 14m0-14L5 19',
  search: 'M18 10A8 8 0 1 0 2 10a8 8 0 1 0 16 0m-2.4 5.6 6 6',
  link: 'M8 10l8-5m-8 9 8 5m5-15a3 3 0 1 1-6 0 3 3 0 1 1 6 0zm0 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0zM9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  refresh: 'M21 5v6h-6M3 19v-6h6M3.3 8a9 9 0 0 1 17.4 2M21 16a9 9 0 0 1-17.5-2',
  home: 'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  watch: 'M6 3h12v18l-6-4-6 4z',
  flag: 'M5 22V2m0 2c5-5 9 5 15 0v10c-6 5-11-5-15 0',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  forward: 'M9 5l7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  info: 'M12 12v5m0-10v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  clock: 'M12 5v7l4 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  plus: 'M4 12h16m-8-8v16',
  minus: 'M4 12h16',
  file: 'M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5',
  bin: 'M3 6h18M9 6V3h6v3m-10 0 2 15h10l2-15m-9 4v7m4-7v7',
  road: 'M7 3 2 21M17 3l5 18m-10-2v2m0-10v3m0-10v3',
  leaf: 'M21 3C4 3 3 12 7 17s15 3 14-14zM3 21l12-12',
  bulb: 'M9 20h6m-5 2h4M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9z',
  external: 'M13 3h8v8m0-8L10 14m0-9H4v15h15v-6',
};
export const icon = (k) =>
  '<svg width="19" height="19" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
// An original line drawing of the Town Tower doubled as a location pin.
export const brand =
  '<svg viewBox="0 0 44 54" width="44" height="54" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round"><path d="M22 51V32M9 33V17H7v-4h5l4-7 4 7h5v4h-2v5M16 6V2M9 17h14M4 39h13M3 44h16M9 33H5v6M13 33v6M12 30h9"/><circle cx="16" cy="23.5" r="3.3"/></g><path fill="#c6a171" fill-rule="evenodd" d="M31 51c-4-4-11-11-11-17a11 11 0 1 1 22 0c0 6-7 13-11 17zm0-12a5 5 0 1 0 0-10 5 5 0 1 0 0 10Z"/></svg>';
export const projected = points.map(([, lat, lon]) => [
  ((lon - 17.549) / 0.076) * 1000,
  ((48.397 - lat) / 0.047) * 930,
]);
const clamp = (v, l, h) => Math.max(l, Math.min(v, h));
export const initialCamera = () => ({ x: 500, y: 465, z: 1 });
export function frame(view, width, height) {
  const z = clamp(view.z, 1, 16),
    scale = Math.max(width / 1000, height / 930) * z;
  const dx = width / (scale * 2),
    dy = height / (scale * 2);
  const x = clamp(view.x, dx, 1000 - dx),
    y = clamp(view.y, dy, 930 - dy);
  const left = width / 2 - x * scale,
    top = height / 2 - y * scale;
  return { x, y, z, scale, left, top, width, height };
}
// Cluster in visible pixels so density remains usable as the container resizes.
export function clusters(camera, ids, selected) {
  const { width, height, left, top, scale } = camera;
  const marks = [];
  const ordered =
    selected !== null && ids.includes(selected)
      ? [selected, ...ids.filter((v) => v !== selected)]
      : ids;
  for (const id of ordered) {
    const [u, v] = projected[id],
      x = left + u * scale,
      y = top + v * scale;
    if (x < -10 || y < -10 || x > width + 10 || y > height + 10) continue;
    const mark = marks.find((m) => Math.hypot(m.x - x, m.y - y) < (m.id === selected ? 37 : 30));
    if (mark) {
      mark.ids.push(id);
      continue;
    }
    marks.push({ id, x, y, ids: [id] });
  }
  return marks;
}
export function attachMap(element, actions) {
  let moving = null;
  element.addEventListener('keydown', (e) => {
    if (e.target !== element) return;
    const moves = {
      ArrowLeft: [-80, 0],
      ArrowRight: [80, 0],
      ArrowUp: [0, -80],
      ArrowDown: [0, 80],
    };
    if (Object.hasOwn(moves, e.key)) {
      e.preventDefault();
      actions.pan(...moves[e.key]);
      return;
    }
    if (['+', '=', '-', 'Home'].includes(e.key)) {
      e.preventDefault();
      actions.zoom(e.key === 'Home' ? 0 : e.key === '-' ? -1 : 1);
    }
  });
  element.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,a') || e.button !== 0 || !e.isPrimary) return;
    element.setPointerCapture(e.pointerId);
    moving = [e.clientX, e.clientY];
    element.classList.add('moving');
  });
  element.addEventListener('pointermove', (e) => {
    if (!moving || !element.hasPointerCapture(e.pointerId)) return;
    const [x, y] = moving;
    moving = [e.clientX, e.clientY];
    actions.pan(x - e.clientX, y - e.clientY);
  });
  element.addEventListener('lostpointercapture', () => {
    moving = null;
    element.classList.remove('moving');
  });
}
