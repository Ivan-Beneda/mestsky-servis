import { points } from './web/points.js';
const upstream =
  'https://opendata.trnava.sk/api/datasets/v1/city-dashboard/smart-bins/geojson/list';
const kinds = ['Plastic', 'Paper', 'Glass', 'Residual'];
const TTL = 5 * 60 * 1000;
const cooling = 30000;
export function parseLevels(data) {
  if (
    data?.type !== 'FeatureCollection' ||
    !Array.isArray(data.features) ||
    data.features.length > 1000
  )
    throw Error('format');
  const known = new Map(points.map(([name], i) => [name, i]));
  const result = points.map(() => null);
  for (const f of data.features) {
    const n = known.get(f?.properties?.name?.replace(/^Kontajnery /, '').trim());
    if (n === undefined) continue;
    if (
      f.geometry?.type !== 'Point' ||
      !Array.isArray(f.geometry.coordinates) ||
      !Array.isArray(f.properties.bins)
    )
      continue;
    const [lon, lat] = f.geometry.coordinates;
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat - points[n][1]) > 0.0001 ||
      Math.abs(lon - points[n][2]) > 0.0001
    )
      continue;
    if (result[n]) throw Error('duplicate station');
    const seq = [null, null, null, null];
    for (const item of f.properties.bins) {
      const i = kinds.indexOf(item.type);
      if (i < 0 || !points[n][3][i]) continue;
      if (
        !Number.isFinite(item.level) ||
        item.level < 0 ||
        item.level > 100 ||
        item.volume !== points[n][3][i][1]
      )
        continue;
      if (seq[i] !== null) throw Error('duplicate reading');
      seq[i] = item.level;
    }
    if (seq.some((v) => v !== null)) result[n] = seq;
  }
  if (!result.some(Boolean)) throw Error('no matching stations');
  return result;
}
async function loadJSON(response) {
  if (!response.ok || Number(response.headers.get('content-length')) > 600000) throw Error('feed');
  let bytes = 0,
    text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 600000) {
        await reader.cancel();
        throw RangeError('feed');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(text + decoder.decode());
}
// Anonymous, user-initiated read. The fixed empty query is the documented way
// to download all city points. Request headers, selections and reports stay out.
export function makeReadings(transport = fetch, now = Date.now) {
  let cached = null,
    pending = null,
    retryAfter = 0;
  async function read() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await transport(upstream, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        redirect: 'manual',
        signal: controller.signal,
      });
      const data = await loadJSON(response);
      const levels = parseLevels(data);
      cached = { at: now(), levels };
      return cached;
    } catch {
      retryAfter = now() + cooling;
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return async function readings() {
    let current = cached;
    if ((!current || now() - current.at >= TTL) && now() >= retryAfter) {
      if (!pending) pending = read().finally(() => (pending = null));
      current = (await pending) || cached;
    }
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (!current) return Response.json({ error: 'unavailable' }, { status: 503, headers });
    return Response.json({ ...current, stale: now() - current.at >= TTL }, { headers });
  };
}
export const readings = makeReadings();
