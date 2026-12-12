import { t, sk, fmt, one, all, desk, notify, csv, ready } from './client.js';
import {
  points,
  retrieved,
  materials,
  teams,
  topics,
  impacts,
  phases,
  historyLabels,
  badge,
  MAX_HOUR,
  slot,
  distance,
  deadline,
  open,
  late,
  finishedInTime,
  nearby,
  free,
  firstSlot,
  queue,
  propose,
  cityUrl,
  formUrl,
} from './data.js';
import { brand, icon, initialCamera, projected, frame, clusters, attachMap } from './art.js';
const root = one('#app');
const tr = (arr) => t(...arr);
const idTitle = (i) => points[i][0];
const tagName = (n) => (n === 4 ? t('Všetky druhy', 'All materials') : tr(materials[n]));
const when = (h) => slot(h, sk);
const short = (iso) =>
  new Date(iso).toLocaleString(sk ? 'sk-SK' : 'en-GB', {
    timeZone: 'Europe/Bratislava',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const btn = (a, html, cls = '', off = false, attrs = '') =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  a +
  '" ' +
  (off ? 'disabled' : '') +
  ' ' +
  attrs +
  '>' +
  html +
  '</button>';
const square = (a, k, tip, off = false) =>
  btn(a, icon(k), 'square', off, 'aria-label="' + tip + '" title="' + tip + '"');
const action = (a, body, off = false) => btn(a, body + icon('arrow'), 'primary', off);
const ref = (url, body) =>
  '<a target="_blank" rel="noopener noreferrer" href="' +
  url +
  '">' +
  body +
  icon('external') +
  '</a>';
const norm = (v) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
const tabs = [
  ['Mapa zberu', 'Recycling map', 'place'],
  ['Podnety', 'Reports', 'stack'],
  ['Dispečing', 'Dispatch', 'tools'],
];
const topicIcons = ['bin', 'tools', 'bin', 'road', 'leaf', 'bulb'];
const dot = (i) => '<i class="swatch" style="--c:' + materials[i][2] + '"></i>';
const opt = (n, active, s, off = false) =>
  '<option value="' +
  n +
  '" ' +
  (n === active ? 'selected' : '') +
  (off ? ' disabled' : '') +
  '>' +
  s +
  '</option>';
const url = new URL(location.href);
const fromUrl = url.searchParams.has('point') ? Number(url.searchParams.get('point')) : -1;
let point = Number.isInteger(fromUrl) && fromUrl >= 0 && fromUrl < points.length ? fromUrl : 34;
let mat = 4,
  threshold = false,
  search = '',
  city,
  tab = 0,
  selected = 4,
  phase = 9,
  issueQuery = '',
  team = null;
let camera = initialCamera(),
  lastFrame,
  watchMap = null,
  latest = null,
  busy = false,
  wizard = null;

const initialLevels = points.map((p) => p[3].map((b) => b?.[0] ?? null));
function values(i) {
  return latest ? latest.levels[i] || [null, null, null, null] : initialLevels[i];
}
const level = (i, k) => values(i)[k];
const maxLevel = (i) =>
  mat === 4 ? Math.max(-1, ...values(i).filter(Number.isFinite)) : (level(i, mat) ?? -1);
const reading = (n) => (Number.isFinite(n) && n >= 0 ? fmt(n, 1) + ' %' : '—');
const current = () => city.cases.find((x) => x.id === selected);
function header() {
  return `<header><div class="brand">${brand}<div><b>Mestský servis</b><span>Trnava · ${t('nezávislá ukážka', 'independent demo')}</span></div></div>
 <nav aria-label="${t('Časti aplikácie', 'Sections')}">${tabs.map((a, i) => btn('tab:' + i, icon(a[2]) + tr(a), '', false, 'aria-pressed="' + (i === tab) + '"')).join('')}</nav>
 ${square('info', 'info', t('Údaje a súkromie', 'Sources & privacy'))}</header>`;
}
function timestamp() {
  return `<div class="timestamp">
 <span>${latest?.stale ? t('Staršia odpoveď', 'Cached response') : latest ? t('Stiahnuté', 'Retrieved') : t('Snímka', 'Snapshot')} · <b>${short(latest?.at || retrieved)}</b></span>
 ${btn('live', icon('refresh') + (busy ? t('Načítavam', 'Loading') : t('Obnoviť údaje', 'Update readings')), 'quiet', busy)}</div>`;
}
function findIds() {
  const q = norm(search);
  return points
    .map((p, id) => id)
    .filter(
      (i) =>
        (mat === 4 || points[i][3][mat]) &&
        (!q || norm(idTitle(i)).includes(q)) &&
        (!threshold || (maxLevel(i) >= 0 && maxLevel(i) < 80))
    );
}
function locator() {
  return `<div class="pageTitle"><div><h1>${t('Zberné miesta', 'Collection points')}</h1><p>${t('Vyhľadaj ulicu alebo vyber miesto na mape.', 'Search by street or choose a point on the map.')}</p></div>${timestamp()}</div>
 <div class="mapLayout">
 <div class="searchArea"><label class="query">${icon('search')}<input id="locate" type="search" maxlength="60" autocomplete="off" aria-label="${t('Ulica', 'Street')}" placeholder="${t('Hľadať ulicu alebo číslo', 'Find a street or number')}"></label>
 <div class="mapFilters"><select id="material" aria-label="${t('Druh odpadu', 'Material')}">${[4, 0, 1, 2, 3].map((k) => opt(k, mat, tagName(k))).join('')}</select>
 <label title="${t('Pri všetkých druhoch musí byť každá známa hodnota pod 80 %.', 'For all materials, each known reading must be below 80%.')}"><input type="checkbox" id="space" ${threshold ? 'checked' : ''}>${t('Pod 80 %', 'Below 80%')}</label></div></div>
 <section class="canvas" aria-label="${t('Interaktívna mapa', 'Interactive map')}">
  <div id="geo" tabindex="0" role="group" aria-label="${t('Posuň šípkami, priblíž plusom, oddiaľ mínusom. Zoznam miest je pod mapou.', 'Pan with arrows. Zoom with plus and minus. A list follows the map.')}"><img aria-hidden="true" alt="" src="./map.svg" draggable="false"><div id="markers"></div></div>
  <div class="found" id="found" role="status"></div><div class="zoom">${square('in', 'plus', t('Priblížiť', 'Zoom in'))}${square('out', 'minus', t('Oddialiť', 'Zoom out'))}${square('center', 'home', t('Celá mapa', 'Reset map'))}</div>
  <div class="scale" aria-hidden="true"></div>
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" class="osm">© OpenStreetMap contributors</a>
 </section>
 <div id="placeCard"></div><div id="results"></div>
 </div>
 <div class="source"><span>${t('Údaj vyjadruje naplnenosť pri poslednom dostupnom meraní. Čas stiahnutia sa môže líšiť od času merania.', 'Fill levels come from the latest available reading. Retrieval time may differ from measurement time.')}</span>
 ${ref(cityUrl, 'Mesto Trnava · CC BY 4.0')}</div>`;
}
function pointCard() {
  const name = idTitle(point),
    item = points[point];
  return `<section class="spot"><div class="line"><div><span class="over">${t('Vybrané miesto', 'Selected point')}</span>
 <h2>${name}</h2></div>${square('share', 'link', t('Zdieľať miesto', 'Share location'))}</div>
 <div class="levels">${item[3]
   .map((bin, k) => {
     if (!bin) return '';
     const n = level(point, k),
       fill = Number.isFinite(n) ? n : 0;
     return `<div class="reading" style="--c:${materials[k][2]};--fill:${fill}%"><div>${dot(k)}<b>${tagName(k)}</b><small>${fmt(bin[1])} l</small><strong>${reading(n)}</strong></div><div class="gauge"></div></div>`;
   })
   .join('')}</div>
 <div class="actions">${btn('file', icon('flag') + t('Skúsiť podnet', 'Try a report'), 'primary', !city)}
 ${btn('nearest', t('Alternatívy', 'Nearby') + icon('forward'), 'ghost')}</div></section>`;
}
function results(ids) {
  const list = ids
    .slice()
    .sort(
      (a, b) =>
        distance(point, a) - distance(point, b) || idTitle(a).localeCompare(idTitle(b), 'sk')
    );
  return `<div class="resultHead"><b>${search ? t('Výsledky', 'Search results') : t('Ďalšie miesta v okolí', 'Nearby points')}</b>
 ${btn('exportPoints', icon('file') + ' CSV', 'quiet', !ids.length, 'aria-label="' + t('CSV · Exportovať zberné miesta', 'CSV · Export collection points') + '"')}</div>
 <div class="resultList" tabindex="0" aria-label="${t('Výber miesta', 'Point list')}">${
   list
     .filter((i) => i !== point || search)
     .map((i) => {
       const n = distance(point, i);
       return btn(
         'point:' + i,
         icon('place') +
           '<span>' +
           idTitle(i) +
           '<small>' +
           (n === 0
             ? t('Vybrané', 'Selected')
             : fmt(n) + ' m · ' + t('vzdušnou čiarou', 'straight line')) +
           '</small></span>' +
           (mat === 4 ? '' : '<b>' + reading(level(i, mat)) + '</b>') +
           icon('forward'),
         'result'
       );
     })
     .join('') ||
   '<p class="empty">' +
     t(
       'Žiadne ďalšie zhody. Skús inú ulicu alebo zruš filter.',
       'No more matches. Try another street or clear the filter.'
     ) +
     '</p>'
 }</div>`;
}
function mapPaint() {
  const box = one('#geo');
  if (!box) return;
  const f = (lastFrame = frame(camera, box.offsetWidth, box.offsetHeight));
  camera = { x: f.x, y: f.y, z: f.z };
  const pic = box.querySelector('img');
  pic.style.cssText =
    'width:' +
    1000 * f.scale +
    'px;height:' +
    930 * f.scale +
    'px;left:' +
    f.left +
    'px;top:' +
    f.top +
    'px;';
  const valid = findIds();
  const marks = clusters(f, valid, point);
  one('#markers').innerHTML = marks
    .map((m) => {
      const active = m.id === point,
        many = m.ids.length > 1;
      const title = active
        ? idTitle(m.id)
        : many
          ? t('Miesta v skupine', 'Cluster size') + ' · ' + m.ids.length
          : idTitle(m.id);
      return btn(
        many ? 'cluster:' + m.id : 'point:' + m.id,
        active ? icon('place') : many ? m.ids.length : '<i></i>',
        'marker ' + (active ? 'active' : many ? 'group' : ''),
        false,
        'title="' +
          title +
          '" aria-label="' +
          title +
          '" style="left:' +
          m.x +
          'px;top:' +
          m.y +
          'px"'
      );
    })
    .join('');
  one('#found').textContent = t('Miesta', 'Points') + ' · ' + valid.length + '/' + points.length;
  const dist = [25, 50, 100, 200, 500, 1000, 2000].find((v) => (v * f.scale) / 5.62 >= 39) ?? 2000;
  const scale = one('.scale');
  scale.textContent = dist >= 1000 ? dist / 1000 + ' km' : dist + ' m';
  scale.style.width = (dist * f.scale) / 5.62 + 'px';
  one('[data-do=in]').disabled = camera.z >= 16;
  one('[data-do=out]').disabled = camera.z <= 1;
}
function refreshResults(fit = false) {
  const ids = findIds();
  if (fit && ids.length && ids.length !== points.length) {
    const xx = ids.map((i) => projected[i][0]),
      yy = ids.map((i) => projected[i][1]);
    const x = Math.min(...xx),
      y = Math.min(...yy),
      w = Math.max(...xx) - x,
      h = Math.max(...yy) - y;
    camera = {
      x: x + w / 2,
      y: y + h / 2,
      z: Math.min(5, 790 / Math.max(1, w), 700 / Math.max(1, h)),
    };
  } else if (fit) camera = initialCamera();
  one('#results').innerHTML = results(ids);
  one('#placeCard').innerHTML = ids.length ? pointCard() : '';
  if (!ids.includes(point) && ids.length)
    one('#placeCard').innerHTML =
      '<div class="preview">' +
      t('Vyber výsledok zo zoznamu alebo z mapy.', 'Select a result from the list or the map.') +
      '</div>';
  mapPaint();
}
function adjustZoom(dir) {
  camera =
    dir === 0
      ? initialCamera()
      : { ...camera, z: Math.max(1, Math.min(16, camera.z * (dir > 0 ? 1.65 : 1 / 1.65))) };
  mapPaint();
}
function showPoint(i, center = true) {
  point = i;
  if (!findIds().includes(point)) {
    search = '';
    mat = 4;
    threshold = false;
  }
  if (center) camera = { x: projected[i][0], y: projected[i][1], z: Math.max(2.2, camera.z) };
  if (tab !== 0) {
    tab = 0;
    render();
  } else refreshResults();
  if (innerWidth < 775) one('#placeCard').scrollIntoView({ block: 'nearest' });
}

const status = (c) => '<span class="phase p' + c.status + '">' + tr(phases[c.status]) + '</span>';
const issue = (c) =>
  tr(topics[c.topic].title) + (c.material < 4 ? ' · ' + tagName(c.material) : '');
const tickLabel = () =>
  btn(
    'tick',
    icon('clock') + when(city.hour) + ' <b>+1 h</b>',
    'tick',
    city.hour >= MAX_HOUR,
    'title="' + t('Posuň modelový čas o 1 pracovnú hodinu', 'Advance by one model work hour') + '"'
  );
const note = () =>
  '<div class="demo">' +
  icon('info') +
  '<span>' +
  t(
    'Všetky podnety a výjazdy sú vymyslené. Nič sa neposiela mestu.',
    'All cases and visits are fictional. Nothing is submitted to the city.'
  ) +
  '</span></div>';
function deskSummary() {
  const openCount = city.cases.filter(open).length;
  const tasks = queue(city),
    over = city.cases.filter((c) => late(city, c)).length;
  const reviewed = city.cases.filter((c) => c.status === 4);
  const met = reviewed.filter(finishedInTime).length;
  const next = propose(city);
  return `<div class="metrics">${[
    [t('Na pridelenie', 'To assign'), tasks.length],
    [t('Otvorené', 'Open'), openCount],
    [t('Po termíne', 'Overdue'), over],
    [t('Vyriešené včas', 'Closed on time'), met + ' / ' + reviewed.length],
  ]
    .map(([k, n]) => '<div><span>' + k + '</span><b>' + n + '</b></div>')
    .join('')}</div>
 ${next ? '<div class="suggestion"><div><b>' + t('Najbližší výjazd', 'Next dispatch') + ' · ' + badge(next[0]) + '</b><p>' + tr(teams[next[1]]) + ' · ' + when(next[2]) + ' · ' + idTitle(city.cases[next[0] - 1].point) + '</p></div>' + btn('suggest', t('Prideliť', 'Assign') + icon('arrow'), 'primary') + '</div>' : ''}`;
}
function issues() {
  const manager = tab === 2;
  return `<div class="pageTitle"><div><h1>${manager ? t('Dispečing', 'Dispatch') : t('Podnety', 'Reports')}</h1>
 <p>${manager ? t('Plánovanie v pracovných hodinách od 08:00 do 16:00.', 'Model workdays run from 08:00 to 16:00.') : t('Sleduj stav od prijatia až po kontrolu opravy.', 'Track a case from the first report to review.')}</p></div>
 <div class="actions">${manager ? tickLabel() + btn('exportCases', icon('file') + ' CSV', 'ghost') : btn('file', icon('plus') + t('Nový podnet', 'New report'), 'primary')}</div></div>
 ${note()}${manager ? deskSummary() : ''}
 <div class="caseLayout"><section><div class="caseFilters"><label class="query">${icon('search')}<input type="search" id="caseSearch" maxlength="60" aria-label="${t('Hľadať podnet', 'Find a report')}" placeholder="${t('Číslo, ulica alebo problém', 'ID, street or issue')}"></label>
 <select id="phase" aria-label="${t('Stav', 'Status')}">${opt(9, phase, t('Všetky stavy', 'All statuses'))}${opt(8, phase, t('Sledované', 'Following'))}${opt(7, phase, t('Po termíne', 'Overdue'))}${phases.map((p, i) => opt(i, phase, tr(p))).join('')}</select></div>
 <div id="caseList"></div></section><aside id="record">${record(current())}</aside></div>`;
}
function filteredCases() {
  const q = norm(issueQuery);
  return city.cases
    .slice()
    .reverse()
    .filter((c) => {
      const found = norm([badge(c.id), issue(c), idTitle(c.point)].join(' ')).includes(q);
      return (
        found &&
        (phase === 9 ||
          (phase === 8 && c.following) ||
          (phase === 7 && late(city, c)) ||
          c.status === phase)
      );
    });
}
function drawCases() {
  const list = filteredCases();
  one('#caseList').innerHTML =
    '<div class="resultHead"><b>' +
    t('Nájdené', 'Matches') +
    ' · ' +
    list.length +
    '</b>' +
    btn('refresh', icon('refresh') + t('Obnoviť', 'Refresh'), 'quiet') +
    '</div><div class="cases">' +
    list
      .map((c) =>
        btn(
          'select:' + c.id,
          `<div class="caseIcon">${icon(topicIcons[c.topic])}</div><div class="caseCore">
 <span>${badge(c.id)}${c.following ? ' · ' + t('Sledujem', 'Following') : ''}${late(city, c) ? ' · ' + t('Po termíne', 'Overdue') : ''}</span>
 <b>${issue(c)}</b><small>${idTitle(c.point)}</small></div>${status(c)}`,
          'case',
          false,
          'aria-pressed="' + (c.id === selected) + '"'
        )
      )
      .join('') +
    (list.length
      ? ''
      : '<p class="empty">' +
        t('Žiadne podnety pre tento filter.', 'No cases for this filter.') +
        '</p>') +
    '</div>';
}
function nextAction(c) {
  if (c.status === 4)
    return (
      '<div class="done">' +
      icon('check') +
      t('Výsledok potvrdený', 'Resolution verified') +
      '</div>'
    );
  if (c.status === 3)
    return (
      '<div class="actions">' +
      btn('check:' + c.id, icon('check') + t('Potvrdiť opravu', 'Verify work'), 'primary') +
      (!c.reopened
        ? btn('reopen:' + c.id, t('Vrátiť', 'Reopen'), 'ghost', city.hour >= MAX_HOUR)
        : '') +
      '</div>'
    );
  if (tab === 1)
    return btn(
      'dispatch:' + c.id,
      t('Otvoriť v dispečingu', 'Open in dispatch') + icon('arrow'),
      'ghost'
    );
  if (c.status === 0) {
    const available = topics[c.topic].crews;
    if (!available.includes(team)) team = available[0];
    const n = firstSlot(city, team);
    return `<section class="assign">
 <label for="crew">${t('Posádka', 'Crew')}<select id="crew">${available.map((k) => opt(k, team, tr(teams[k]))).join('')}</select></label>
 <label for="visit">${t('Čas výjazdu', 'Visit slot')}<select id="visit">${Array.from(
   { length: 16 },
   (_, i) => city.hour + i
 )
   .filter((h) => h < MAX_HOUR)
   .map((h) =>
     opt(
       h,
       n,
       when(h) + (free(city, team, h) ? '' : ' · ' + t('obsadené', 'busy')),
       !free(city, team, h)
     )
   )
   .join('')}</select></label>
 ${action('assign:' + c.id, t('Prideliť výjazd', 'Schedule visit'), n === null)}</section>`;
  }
  if (c.status === 1) {
    const wait = c.visit > city.hour;
    const busy = city.cases.find((x) => x.team === c.team && x.status === 2);
    return busy
      ? btn(
          'select:' + busy.id,
          t('Najprv dokonči', 'Complete first') + ' ' + badge(busy.id),
          'ghost'
        )
      : wait
        ? btn('tick', icon('clock') + t('Posunúť čas o hodinu', 'Advance one hour'), 'primary')
        : action('start:' + c.id, t('Začať prácu', 'Start work'));
  }
  return action('finish:' + c.id, tr(topics[c.topic].result));
}
function record(c) {
  if (!c) return '';
  const topic = topics[c.topic];
  return `<div class="dossier">
 <div class="line"><span class="over">${t('Modelový podnet', 'Sample case')} · ${badge(c.id)}</span>${status(c)}</div>
 <h2>${issue(c)}</h2><p>${tr(topic.detail)} · ${tr(impacts[c.impact])}</p>
 ${btn('locate:' + c.point, icon('place') + idTitle(c.point), 'quiet')}
 <dl class="facts">
 <div><dt>${t('Cieľový termín', 'Target')}</dt><dd>${when(deadline(c))}</dd></div>
 ${c.team !== null ? '<div><dt>' + t('Posádka', 'Crew') + '</dt><dd>' + tr(teams[c.team]) + '</dd></div><div><dt>' + t('Výjazd', 'Visit') + '</dt><dd>' + when(c.visit) + '</dd></div>' : ''}
 </dl><div id="next">${nextAction(c)}</div>
 <h3>${t('História podnetu', 'Case history')}</h3>
 <ol class="timeline">${c.log
   .slice()
   .reverse()
   .map(
     ([h, k, w, at]) =>
       '<li><time>' +
       when(h) +
       '</time><span>' +
       (k === 3 ? tr(topic.result) : tr(historyLabels[k])) +
       (k === 1 ? '<small>' + tr(teams[w]) + ' · ' + when(at) + '</small>' : '') +
       '</span></li>'
   )
   .join('')}</ol>
 <div class="actions">${btn('follow:' + c.id, icon('watch') + (c.following ? t('Prestať sledovať', 'Unfollow') : t('Sledovať', 'Follow')), 'ghost', false, 'aria-pressed="' + c.following + '"')}${btn('print', t('Tlačiť', 'Print'), 'quiet')}</div></div>`;
}
// The portfolio expands an embedded document to content height. Centre a
// native modal in the *visible* slice, including when its frame is taller
// than the window. An opaque cross-origin frame simply uses native layout.
function fitDialog(d) {
  const frame = window.frameElement;
  if (!frame || !frame.isConnected) return;
  const sync = () => {
    const height = parent.innerHeight;
    const frameY = frame.getBoundingClientRect().top;
    const start = Math.max(0, -frameY),
      end = Math.min(innerHeight, height - frameY);
    const visible = end - start;
    if (visible < 210) return;
    d.style.maxHeight = Math.min(740, visible - 24) + 'px';
    d.style.margin = '0 auto';
    d.style.bottom = 'auto';
    d.style.top = start + Math.max(12, (visible - d.getBoundingClientRect().height) / 2) + 'px';
  };
  sync();
  const observer = new ResizeObserver(sync);
  observer.observe(d);
  parent.addEventListener('scroll', sync, { passive: true });
  parent.addEventListener('resize', sync);
  d.addEventListener(
    'close',
    () => {
      observer.disconnect();
      parent.removeEventListener('scroll', sync);
      parent.removeEventListener('resize', sync);
    },
    { once: true }
  );
}
function modal(body) {
  const d = document.createElement('dialog');
  d.setAttribute('aria-labelledby', 'title');
  d.innerHTML = square('close', 'cross', t('Zavrieť', 'Close')) + body;
  document.body.appendChild(d);
  d.showModal();
  fitDialog(d);
  d.addEventListener('close', () => {
    wizard = null;
    d.remove();
  });
}
function info() {
  modal(`<h2 id="title">${t('Údaje a súkromie', 'Data & privacy')}</h2>
 <p>${t('Mapa používa 123 verejných zberných miest a údaje o 490 nádobách. Snímka pochádza z 12. decembra 2026. Údaje z mesta sú skrátené, zoradené a preložené. Vek merania jednotlivých senzorov zdroj neuvádza.', 'The map uses 123 public points and 490 bins, retrieved on 12 December 2026. We shortened, grouped and translated the records. The feed does not date each sensor reading.')}</p>
 <p>${ref(cityUrl, 'Mesto Trnava')} · ${ref('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}<br>${ref('https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors · ODbL')}</p>
 <p>${t('Pri obnovení načíta server celý verejný súbor. Výber ani vyhľadávanie neposiela. Výsledok si uchová najviac päť minút pred ďalším pokusom o obnovu. Nové hodnoty sa spárujú podľa názvu, polohy, druhu a objemu. Pomlčka znamená chýbajúce meranie.', 'On refresh the server fetches the complete public dataset. Your searches and selection stay local. Data is cached for five minutes and matched by label, position, type and volume. A dash means no matching reading.')}</p>
 <h3>${t('Čo je ukážka', 'Simulation')}</h3><p>${t('Podnety, posádky a termíny sú vymyslené. Vyššia naliehavosť skráti modelový termín na polovicu. Za včasné sa počíta dokončenie práce pred cieľovou hodinou. Kontrolu možno potvrdiť aj neskôr. Sledovanie je záložka v tejto ukážke. Prehliadač uchová náhodný kľúč, stav na serveri vyprší 24 hodín po zmene.', 'Cases, crews and targets are fictional. Restricted access halves the target time. Work must finish before the target hour to count as on time. Review can happen later. Following is a local demo bookmark. Your browser stores a random key. The server state expires 24 hours after the last write.')}</p>
 <p>${ref(formUrl, t('Oficiálne informácie mesta o podnetoch', 'Official municipal information'))}</p>`);
}

function wizardStep() {
  const d = one('dialog');
  if (!d || !wizard) return;
  const w = wizard,
    step = w.step;
  const available = topics[w.topic].bin
    ? points[w.point][3].map((x, i) => (x ? i : null)).filter((n) => n !== null)
    : [4];
  if (!available.includes(w.material)) w.material = available[0];
  const options = nearby(city, w.point, w.topic, w.material);
  const match = options.find((c) => c.point === w.point);
  const choice = topics[w.topic];
  let body = '';
  if (step === 0) {
    const ids = points.map((_, i) => i).sort((a, b) => idTitle(a).localeCompare(idTitle(b), 'sk'));
    body = `<label class="field">${t('Verejné miesto', 'Public location')}<select id="where">${ids.map((i) => opt(i, w.point, idTitle(i))).join('')}</select></label>
 <h3>${t('Čo chceš nahlásiť?', 'What needs attention?')}</h3>
 <div class="topicGrid">${topics.map((item, k) => btn('topic:' + k, icon(topicIcons[k]) + tr(item.title), '', false, 'aria-pressed="' + (k === w.topic) + '"')).join('')}</div>
 ${choice.bin ? '<label class="field">' + t('Druh nádoby', 'Bin type') + '<select id="type">' + available.map((i) => opt(i, w.material, tagName(i))).join('') + '</select></label>' : ''}`;
  } else if (step === 1) {
    body = `<h3>${issue(w)} · ${idTitle(w.point)}</h3><p>${tr(choice.detail)}</p>
 ${options.length ? '<div class="similar"><b>' + t('Podobné otvorené podnety', 'Similar open cases') + '</b>' + options.map((c) => btn('existing:' + c.id, badge(c.id) + ' · ' + idTitle(c.point) + ' · ' + distance(c.point, w.point) + ' m ' + icon('forward'), 'quiet')).join('') + '</div>' : '<p class="success">' + t('V okruhu 125 m nie je podobný otvorený podnet.', 'No similar open report within 125 m.') + '</p>'}
 ${match ? '<p>' + t('Na tomto mieste už takýto podnet existuje. Môžeš sledovať jeho priebeh.', 'The same report is already open for this location. You can follow its progress.') + '</p>' : '<label class="field">' + t('Rozsah problému', 'Impact') + '<select id="impact">' + impacts.map((v, i) => opt(i, w.impact, tr(v))).join('') + '</select></label>'}`;
  } else {
    body = `<dl class="facts">${[
      [t('Miesto', 'Location'), idTitle(w.point)],
      [t('Podnet', 'Issue'), issue(w)],
      [t('Rozsah', 'Impact'), tr(impacts[w.impact])],
      [t('Modelový termín', 'Model target'), when(deadline({ ...w, created: city.hour }))],
    ]
      .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>')
      .join('')}</dl>
 <p>${t('Vznikne záznam v tejto simulácii. Na skutočné podanie použi oficiálny postup mesta.', 'This adds a record to the simulation. Use municipal channels for real submissions.')}</p>`;
  }
  one('#wizard').innerHTML = `<span class="over">${t('Ukážka', 'Demo')} · ${step + 1}/3</span>
 <h2 tabindex="-1" id="title">${[t('Nový podnet', 'New report'), t('Kontrola podnetov', 'Check similar cases'), t('Overenie údajov', 'Review details')][step]}</h2>${note()}${body}
 <div class="actions">${step ? btn('prev', icon('back') + t('Späť', 'Back'), 'ghost') : ''}
 ${step === 1 && match ? action('existing:' + match.id, t('Zobraziť podnet', 'View case')) : step === 2 ? action('submit', t('Vytvoriť v ukážke', 'Create sample case')) : action('next', t('Pokračovať', 'Continue'))}</div>`;
}
function render() {
  watchMap?.disconnect();
  const focus = document.activeElement,
    key = focus?.getAttribute('data-do');
  const active =
    tab === 0
      ? locator()
      : city
        ? issues()
        : '<div class="empty">' +
          t(
            'Databáza je dočasne nedostupná. Mapa je stále k dispozícii.',
            'Cases are temporarily unavailable. The map is still available.'
          ) +
          ' ' +
          btn('refresh', t('Skúsiť znova', 'Try again'), 'ghost') +
          '</div>';
  root.innerHTML =
    header() +
    active +
    `<footer><span>${t('Neoficiálna ukážka.', 'Independent demonstration.')} ${ref(formUrl, t('Oficiálny postup mesta', 'Official municipal procedure'))}</span>
 <div>${btn('info', t('Zdroje a súkromie', 'Sources & privacy'), 'quiet')}${tab !== 0 && city ? btn('reset', t('Nová ukážka', 'New demo'), 'quiet') : ''}</div></footer>`;
  if (tab === 0) {
    one('#locate').value = search;
    refreshResults();
    attachMap(one('#geo'), {
      pan: (dx, dy) => {
        if (!lastFrame) return;
        camera.x += dx / lastFrame.scale;
        camera.y += dy / lastFrame.scale;
        mapPaint();
      },
      zoom: adjustZoom,
    });
    watchMap = new ResizeObserver(mapPaint);
    watchMap.observe(one('#geo'));
  } else if (city) {
    one('#caseSearch').value = issueQuery;
    drawCases();
  }
  if (key && !one('dialog'))
    all('[data-do]')
      .find((el) => el.dataset.do === key)
      ?.focus({ preventScroll: true });
  if (focus?.id && !one('dialog'))
    document.getElementById(focus.id)?.focus({ preventScroll: true });
}
function choose(id, role = tab || 1) {
  tab = role;
  selected = id;
  phase = 9;
  team = null;
  issueQuery = '';
  render();
  if (innerWidth < 775) one('#record')?.scrollIntoView({ block: 'start' });
}
function locatePoint(i) {
  search = '';
  threshold = false;
  mat = 4;
  showPoint(i);
}
function exportPoints() {
  csv('trnava-zber.csv', [
    [
      t('Miesto', 'Location'),
      t('Šírka', 'Latitude'),
      t('Dĺžka', 'Longitude'),
      t('Odpad', 'Material'),
      t('Objem (l)', 'Volume (l)'),
      t('Naplnenosť (%)', 'Fill (%)'),
      t('Stiahnuté UTC', 'Retrieved UTC'),
      t('Zdroj', 'Source'),
    ],
    ...findIds().flatMap((i) =>
      points[i][3]
        .map((b, k) =>
          b && (mat === 4 || mat === k)
            ? [
                idTitle(i),
                points[i][1],
                points[i][2],
                tagName(k),
                b[1],
                level(i, k),
                new Date(latest?.at || retrieved).toISOString(),
                'Mesto Trnava CC BY 4.0 · ' + cityUrl,
              ]
            : null
        )
        .filter(Boolean)
    ),
  ]);
}
function exportCases() {
  csv('model-podnety.csv', [
    [
      t('Ukážka', 'Sample'),
      t('Miesto', 'Location'),
      t('Podnet', 'Case'),
      t('Stav', 'Status'),
      t('Posádka', 'Crew'),
      t('Prijatý', 'Created'),
      t('Cieľ', 'Target'),
      t('Výjazd', 'Visit'),
      t('Dokončenie', 'Finished'),
    ],
    ...filteredCases().map((c) => [
      badge(c.id),
      idTitle(c.point),
      issue(c),
      tr(phases[c.status]),
      c.team === null ? '' : tr(teams[c.team]),
      when(c.created),
      when(deadline(c)),
      c.visit === null ? '' : when(c.visit),
      c.finished === null ? '' : when(c.finished),
    ]),
  ]);
}
async function live() {
  if (busy) return;
  busy = true;
  one('.timestamp').outerHTML = timestamp();
  try {
    const res = await fetch('/api/zber', {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(13000),
    });
    if (!res.ok) throw Error('offline');
    const d = await res.json();
    if (
      !Number.isSafeInteger(d.at) ||
      !Array.isArray(d.levels) ||
      d.levels.length !== points.length
    )
      throw Error('feed');
    latest = d;
    notify(
      d.stale
        ? t(
            'Zdroj neodpovedá. Používam posledné načítané údaje.',
            'Source unavailable. Showing cached readings.'
          )
        : t('Údaje sú obnovené.', 'Readings updated.')
    );
  } catch {
    notify(
      t(
        'Obnova sa nepodarila. Zostávajú zobrazené pôvodné údaje.',
        'Update failed. Keeping the last available readings.'
      )
    );
  } finally {
    busy = false;
    if (tab === 0) {
      one('.timestamp').outerHTML = timestamp();
      refreshResults();
    }
  }
}
const messages = {
  invalid: ['Skontroluj zvolenú možnosť.', 'Check your selection.'],
  duplicate: ['Na mieste už taký podnet existuje.', 'This case is already open.'],
  occupied: ['Termín je obsadený. Zvoľ iný.', 'That slot is occupied. Choose another.'],
  conflict: [
    'Údaje sa zmenili v inom okne. Skontroluj aktuálny stav.',
    'Data has changed in another tab. Review the current state.',
  ],
  full: [
    'Začni novú ukážku. Kapacita tejto je vyčerpaná.',
    'Start a new demo. This one has reached capacity.',
  ],
  offline: [
    'Zmena sa nepotvrdila. Skontroluj pripojenie a obnov stav.',
    'Change unconfirmed. Check your connection and refresh.',
  ],
  crewBusy: ['Posádka ešte pracuje na inom mieste.', 'The crew is still on another job.'],
  closed: ['Ukážka dosiahla koniec. Spusť novú.', 'End of simulation. Start a new demo.'],
};
const api = desk(
  (s) => {
    city = s;
    if (!city.cases.some((c) => c.id === selected)) selected = city.cases.at(-1)?.id ?? 0;
    render();
    if (wizard && one('#wizard')) wizardStep();
  },
  (key, initial) => {
    if (initial && !city) render();
    if (wizard && ['duplicate', 'conflict'].includes(key)) {
      wizard.step = 1;
      wizardStep();
    }
    notify(tr(messages[key] || messages.invalid));
  }
);

document.addEventListener('input', (e) => {
  if (e.target.id === 'locate') {
    search = e.target.value;
    refreshResults(true);
  }
  if (e.target.id === 'caseSearch') {
    issueQuery = e.target.value;
    drawCases();
  }
});
document.addEventListener('change', (e) => {
  const n = Number(e.target.value);
  switch (e.target.id) {
    case 'material':
      mat = n;
      refreshResults(true);
      break;
    case 'space':
      threshold = e.target.checked;
      refreshResults(true);
      break;
    case 'phase':
      phase = n;
      drawCases();
      break;
    case 'crew':
      team = n;
      one('#next').innerHTML = nextAction(current());
      one('#crew').focus({ preventScroll: true });
      break;
    case 'where':
      wizard.point = n;
      wizardStep();
      one('#where').focus({ preventScroll: true });
      break;
    case 'type':
      wizard.material = n;
      break;
    case 'impact':
      wizard.impact = n;
      break;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'locate') {
    const hits = findIds();
    if (hits.length) showPoint(hits[0]);
  }
});
document.addEventListener('click', async (e) => {
  const target = e.target.closest('button[data-do]');
  if (!target || target.disabled) return;
  const [op, n] = target.dataset.do.split(':'),
    k = Number(n);
  switch (op) {
    case 'info':
      info();
      return;
    case 'close':
      one('dialog[open]')?.close();
      return;
    case 'tab':
      tab = k;
      render();
      return;
    case 'refresh':
      if (await api.request()) notify(t('Údaje sú aktuálne.', 'Up to date.'));
      return;
    case 'live':
      await live();
      return;
    case 'in':
      adjustZoom(1);
      return;
    case 'out':
      adjustZoom(-1);
      return;
    case 'center':
      camera = initialCamera();
      mapPaint();
      return;
    case 'point':
      showPoint(k);
      return;
    case 'cluster': {
      if (camera.z >= 15) {
        showPoint(k);
        return;
      }
      camera = { x: projected[k][0], y: projected[k][1], z: Math.min(16, camera.z * 2) };
      mapPaint();
      return;
    }
    case 'nearest':
      search = '';
      threshold = false;
      one('#locate').value = '';
      one('#space').checked = false;
      refreshResults();
      one('#results').scrollIntoView({ block: 'nearest' });
      one('.result')?.focus({ preventScroll: true });
      return;
    case 'share': {
      const path =
        location.origin + location.pathname + '?lang=' + t('sk', 'en') + '&point=' + point;
      let copied = false;
      try {
        await navigator.clipboard.writeText(path);
        copied = true;
      } catch {}
      modal(
        '<h2 id="title">' +
          (copied ? t('Odkaz skopírovaný', 'Link copied') : t('Odkaz na miesto', 'Point link')) +
          '</h2><p>' +
          idTitle(point) +
          '</p><input class="copy" aria-label="URL" readonly>'
      );
      one('.copy').value = path;
      one('.copy').select();
      return;
    }
    case 'exportPoints':
      exportPoints();
      return;
    case 'exportCases':
      exportCases();
      return;
    case 'locate':
      locatePoint(k);
      return;
    case 'file':
      if (!city) return;
      wizard = { step: 0, point, topic: 0, material: mat === 4 ? 0 : mat, impact: 0 };
      modal('<div id="wizard"></div>');
      wizardStep();
      one('#title').focus();
      return;
    case 'next':
    case 'prev':
      wizard.step += op === 'next' ? 1 : -1;
      wizardStep();
      one('#title').focus();
      return;
    case 'topic':
      wizard.topic = k;
      wizardStep();
      one('[data-do="topic:' + k + '"]').focus({ preventScroll: true });
      return;
    case 'existing':
      one('dialog').close();
      choose(k, 1);
      return;
    case 'submit': {
      const w = wizard;
      if (!w || w.step !== 2) return;
      if (await api.send('file', w.point, w.topic, w.material, w.impact)) {
        one('dialog[open]')?.close();
        choose(city.cases.at(-1).id, 1);
        notify(t('Modelový podnet vytvorený.', 'Sample case created.'));
      }
      return;
    }
    case 'select':
      selected = k;
      team = null;
      one('#record').innerHTML = record(current());
      drawCases();
      if (innerWidth < 775) one('#record').scrollIntoView({ block: 'start' });
      return;
    case 'dispatch':
      choose(k, 2);
      return;
    case 'assign':
      await api.send('assign', k, team, Number(one('#visit').value));
      return;
    case 'tick':
      await api.send('tick');
      return;
    case 'suggest': {
      const next = propose(city);
      if (next && (await api.send('suggest'))) choose(next[0], 2);
      return;
    }
    case 'start':
    case 'finish':
    case 'check':
    case 'reopen':
    case 'follow':
      await api.send(op, k);
      return;
    case 'print':
      window.print();
      return;
    case 'reset':
      modal(
        '<h2 id="title">' +
          t('Nová ukážka', 'New demo') +
          '</h2><p>' +
          t(
            'Táto karta otvorí novú sadu modelových podnetov. K predchádzajúcim sa tu už nevrátiš.',
            'A fresh simulation will replace the active set in this tab. The previous set will no longer be accessible here.'
          ) +
          '</p>' +
          action('fresh', t('Začať odznova', 'Start fresh'))
      );
      return;
    case 'fresh':
      one('dialog[open]').close();
      if (await api.fresh()) choose(4, 1);
      return;
  }
});
if (fromUrl === point) camera = { x: projected[point][0], y: projected[point][1], z: 2.5 };
render();
ready();
await api.request();
