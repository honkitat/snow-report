/* Snow Report — Slopes data viewer */
const state = {
  athletes: [], athlete: null, data: null,
  seasonIdx: 0, dayKey: 'all', colorMode: 'vertical', showLifts: true,
  map: null, runLayers: [], casing: [], liftLayer: null, charts: [],
  sortKey: 'vert_m', sortDir: -1, query: '', selectedRun: null,
  photos: [], _cache: {}
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = n => Math.round(n).toLocaleString('en-US');
const fmt1 = n => Number(n).toFixed(1);
const fmtTime = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${m}m` : `${m}m`; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function colorFor(v, min, max) {
  const t = Math.max(0, Math.min(1, (v - min) / (max - min || 1)));
  // cyan -> lime -> amber -> magenta
  const stops = [[34, 211, 238], [163, 230, 53], [251, 191, 36], [244, 114, 182]];
  const p = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), f = p - i;
  const c = stops[i].map((x, k) => Math.round(x + (stops[i + 1][k] - x) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/* ---------------- boot ---------------- */
async function boot() {
  try {
    state.athletes = await (await fetch('data/athletes.json')).json();
    state.photos = await (await fetch('photos.json')).json();
    renderAthleteNav();
    renderGallery();
    await loadAthlete(state.athletes[0].id);
  } catch (e) {
    console.error(e);
    $('#heroName').textContent = 'Could not load data';
    $('#heroSub').textContent = String(e);
  }
}

function renderAthleteNav() {
  const nav = $('#athleteNav');
  nav.innerHTML = '';
  state.athletes.forEach(a => {
    const b = document.createElement('button');
    b.className = 'ath-chip' + (state.athlete && state.athlete.id === a.id ? ' active' : '');
    b.style.background = state.athlete && state.athlete.id === a.id ? a.color : '';
    b.innerHTML = `<span class="dot" style="background:${a.color}"></span>${esc(a.name)}`;
    b.onclick = () => loadAthlete(a.id);
    nav.appendChild(b);
  });
}

async function loadAthlete(id) {
  const a = state.athletes.find(x => x.id === id);
  state.athlete = a;
  state.data = await (await fetch(`data/${id}.json`)).json();
  state.seasonIdx = Math.max(0, (state.data.seasons || []).length - 1);
  state.dayKey = 'all';
  state.selectedRun = null;
  renderAthleteNav();
  hideSections(!a.full);
  if (!a.full) { renderSummaryOnly(); return; }
  buildSeasonSelect();
  renderAll();
  renderSeasons();
}

function hideSections(hide) {
  $$('main > .panel').forEach((p, i) => {
    if (hide && i < 6) p.style.display = 'none';
    else p.style.display = '';
  });
}

function renderSummaryOnly() {
  const a = state.athlete;
  const s = Object.values(state.data.summary)[0];
  $('#heroName').textContent = a.name;
  $('#heroSub').textContent = 'Comparison-only snapshot — ' + a.sub;
  $('#seasonSel').innerHTML = '';
  $('#statCards').innerHTML = [
    ['Days', s.days, ''], ['Runs', s.runs, ''], ['Vertical', fmt(s.vertical_m), 'm'],
    ['Distance', fmt1(s.distance_km), 'km'], ['Time', fmtTime(s.time_min), ''], ['Top speed', fmt1(s.top_speed_kmh), 'km/h']
  ].map(([l, v, u]) => `<div class="stat"><div class="v">${v}<span class="u">${u}</span></div><div class="l">${l}</div></div>`).join('');
  const seasonsTbl = $('#seasonsTable');
  if (seasonsTbl) seasonsTbl.closest('.panel').style.display = '';
  renderCompare();
}

/* ---------------- data helpers ---------------- */
const season = () => state.data.seasons[state.seasonIdx];
const allDays = () => season().days;
function visibleDays() {
  if (state.dayKey === 'all') return allDays();
  return allDays().filter(d => d.date === state.dayKey);
}
function flatRuns() {
  const out = [];
  allDays().forEach(d => (d.runs || []).forEach(r => out.push({ ...r, date: d.date, resort: d.resort })));
  out.forEach((r, i) => { r.g = i + 1; r.grade = r.vert_m / (r.dist_km * 1000 + 1) * 100; });
  return out;
}

function buildSeasonSelect() {
  const sel = $('#seasonSel');
  sel.innerHTML = state.data.seasons.map((s, i) => `<option value="${i}">${s.label}</option>`).join('');
  sel.value = state.seasonIdx;
  sel.onchange = () => { state.seasonIdx = +sel.value; state.dayKey = 'all'; state.selectedRun = null; renderAll(); };
}

/* ---------------- hero + chips ---------------- */
function renderHero() {
  const s = season(), t = s.totals, a = state.athlete;
  $('#heroEyebrow').textContent = s.label + ' SEASON';
  $('#heroName').textContent = a.name;
  const latest = state.seasonIdx === state.data.seasons.length - 1;
  const res = [...new Set(s.days.map(d => (d.resort || '').split(',')[0]))].filter(Boolean);
  $('#heroSub').textContent = latest && state.data.tagline ? state.data.tagline
    : `${s.label} · ${res.slice(0, 2).join(' / ')} · ${t.days} days · ${t.runs} runs`;
  const cards = [
    ['Days', t.days, '', '#22d3ee'],
    ['Runs', t.runs, '', '#a3e635'],
    ['Vertical', fmt(t.vertical_m), 'm', '#fbbf24'],
    ['Distance', fmt1(t.distance_km), 'km', '#f472b6'],
    ['Time on snow', fmtTime(t.time_min), '', '#8b5cf6'],
    ['Top speed', fmt1(t.top_speed_kmh), 'km/h', '#22d3ee']
  ];
  $('#statCards').innerHTML = cards.map(([l, v, u, c]) =>
    `<div class="stat" style="--accent:${c}"><div class="v">${v}<span class="u">${u}</span></div><div class="l">${l}</div></div>`).join('');
}

function renderDayChips() {
  const days = allDays();
  const wrap = $('#dayChips');
  const tot = season().totals;
  const all = `<button class="day-chip ${state.dayKey === 'all' ? 'active' : ''}" data-k="all">
      <b>All days</b><span>${tot.runs} runs · ${fmt(tot.vertical_m)} m</span></button>`;
  wrap.innerHTML = all + days.map(d => {
    const dt = new Date(d.date + 'T12:00:00');
    const lbl = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `<button class="day-chip ${state.dayKey === d.date ? 'active' : ''}" data-k="${d.date}">
      <b>${lbl}</b><span>${d.runs.length} runs · ${fmt(d.vertical_m)} m</span></button>`;
  }).join('');
  $$('.day-chip', wrap).forEach(b => b.onclick = () => {
    state.dayKey = b.dataset.k; state.selectedRun = null;
    renderDayChips(); drawMap(); renderRunPanel();
  });
}

/* ---------------- map ---------------- */
function initMap() {
  if (state.map) return;
  state.map = L.map('map', { zoomControl: true, attributionControl: true, preferCanvas: true })
    .setView([42.86, 140.7], 11);
  L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    attribution: 'Map data &copy; OpenStreetMap contributors, SRTM · style &copy; OpenTopoMap (CC-BY-SA)',
    subdomains: 'abc', maxZoom: 17
  }).addTo(state.map);
}

function drawMap() {
  initMap();
  const m = state.map;
  state.runLayers.forEach(l => m.removeLayer(l));
  state.runLayers = [];
  (state.casing || []).forEach(l => m.removeLayer(l));
  state.casing = [];
  if (state.liftLayer) { m.removeLayer(state.liftLayer); state.liftLayer = null; }

  const days = visibleDays();
  const allFlat = flatRuns();
  const runs = days.flatMap(d => d.runs.map(r => ({ ...r, date: d.date, resort: d.resort, g: (allFlat.find(x => x.date === d.date && x.n === r.n) || {}).g })));
  if (!runs.length) return;

  // lift layer
  if (state.showLifts) {
    const g = L.layerGroup();
    days.forEach(d => (d.lifts || []).forEach(l => {
      if (l.line && l.line.length > 1)
        L.polyline(l.line, { color: '#94a3b8', weight: 1.2, opacity: .35, dashArray: '4 5' }).addTo(g);
    }));
    g.addTo(m); state.liftLayer = g;
  }

  runs.forEach(r => { r.grade = r.vert_m / (r.dist_km * 1000 + 1) * 100; });
  const key = state.colorMode === 'speed' ? 'top_kmh' : state.colorMode === 'grade' ? 'grade' : 'vert_m';
  const vals = runs.map(r => r[key]);
  const min = Math.min(...vals), max = Math.max(...vals);

  runs.forEach(r => {
    if (!r.line || r.line.length < 2) return;
    const col = colorFor(r[key], min, max);
    state.casing.push(L.polyline(r.line, { color: '#050b18', weight: 7, opacity: .55, lineCap: 'round' }).addTo(m));
    const pl = L.polyline(r.line, { color: col, weight: 3.6, opacity: .95, lineCap: 'round' })
      .on('click', () => selectRun(r, pl));
    pl.runData = r;
    pl.addTo(m);
    state.runLayers.push(pl);
  });

  const bounds = m.getBounds();
  const allPts = runs.flatMap(r => r.line || []);
  if (allPts.length) m.fitBounds(L.latLngBounds(allPts), { padding: [20, 20] });

  $('#mapLegend').innerHTML = `
    <span>${runs.length} runs</span>
    <div class="grad"></div>
    <span>${fmt(min)} → ${fmt(max)} ${state.colorMode === 'speed' ? 'km/h' : state.colorMode === 'grade' ? 'm/km (avg %)' : 'm vertical'}</span>
    <span><span class="line"></span>lifts</span>`;
}

function selectRun(r, layer) {
  state.selectedRun = r;
  state.runLayers.forEach(l => l.setStyle({ weight: 3.6, opacity: .95 }));
  if (layer) { layer.setStyle({ weight: 6.5, opacity: 1 }); layer.bringToFront(); }
  state.map.fitBounds(L.latLngBounds(r.line), { padding: [40, 40], maxZoom: 15 });
  // highlight matching row
  $$('#runsTable tbody tr').forEach(tr => tr.classList.toggle('sel', tr.dataset.id === (r.id || (r.date + '-' + r.n))));
  renderRunPanel(r);
}

function renderRunPanel(r) {
  const el = $('#runPanel');
  if (!r) { el.innerHTML = `<h3>Runs</h3><p class="empty">Tap a line on the map, or a row in “Every run”.</p>`; return; }
  el.innerHTML = `
    <h3>${esc(r.resort)} · ${new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</h3>
    <div class="rp-big">${fmt(r.vert_m)} m</div>
    <div class="rp-row"><span>Run</span><span>#${r.g != null ? r.g : r.n}</span></div>
    <div class="rp-row"><span>Distance</span><span>${fmt1(r.dist_km)} km</span></div>
    <div class="rp-row"><span>Duration</span><span>${fmtTime(r.sec / 60)}</span></div>
    <div class="rp-row"><span>Top speed</span><span>${fmt1(r.top_kmh)} km/h</span></div>
    <div class="rp-row"><span>Avg gradient</span><span>${fmt1(r.vert_m / (r.dist_km * 1000 + 1) * 100)} %</span></div>
    <div class="rp-row"><span>Altitude</span><span>${fmt(r.alt_min)} → ${fmt(r.alt_max)} m</span></div>
    <div class="rp-row"><span>Started</span><span>${new Date(r.start * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' })} JST</span></div>`;
}

/* ---------------- charts ---------------- */
function renderCharts() {
  state.charts.forEach(c => c.destroy());
  state.charts = [];
  const days = allDays();
  const labels = days.map(d => new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));

  const base = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0c1528', borderColor: 'rgba(255,255,255,.12)', borderWidth: 1 } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#8ea2c4' }, border: { display: false } },
      y: { grid: { color: 'rgba(255,255,255,.06)' }, ticks: { color: '#8ea2c4' }, border: { display: false } }
    }
  };

  const cv = document.createElement('canvas');
  state.charts.push(new Chart($('#chartVert'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: days.map(d => Math.round(d.vertical_m)),
        backgroundColor: days.map((d, i) => i === days.length - 1 ? '#f472b6' : 'rgba(34,211,238,.75)'),
        borderRadius: 8, barThickness: 34
      }]
    },
    options: { ...base }
  }));

  state.charts.push(new Chart($('#chartSpeed'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: days.map(d => d.top_speed_kmh), borderColor: '#a3e635', backgroundColor: 'rgba(163,230,53,.18)',
        fill: true, tension: .35, pointRadius: 5, pointBackgroundColor: '#a3e635', borderWidth: 2.5
      }]
    },
    options: { ...base }
  }));
}

/* ---------------- highlights ---------------- */
function renderHighlights() {
  const runs = flatRuns();
  if (!runs.length) { $('#hlGrid').innerHTML = ''; return; }
  const bestDay = [...allDays()].sort((a, b) => b.vertical_m - a.vertical_m)[0];
  const longest = [...runs].sort((a, b) => b.dist_km - a.dist_km)[0];
  const fastest = [...runs].sort((a, b) => b.top_kmh - a.top_kmh)[0];
  const mostRuns = [...allDays()].sort((a, b) => b.runs.length - a.runs.length)[0];
  const peak = Math.max(...runs.map(r => r.alt_max || 0));
  const steep = [...runs].sort((a, b) => (b.vert_m / (b.dist_km * 1000 + 1)) - (a.vert_m / (a.dist_km * 1000 + 1)))[0];
  const avgPerDay = season().totals.runs / season().totals.days;
  const dstr = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const cards = [
    ['Days on snow', season().totals.days, 'season total'],
    ['Season vertical', fmt(season().totals.vertical_m) + ' m', fmt(season().totals.distance_km) + ' km ridden'],
    ['Highest point', fmt(peak) + ' m', 'altitude reached'],
    ['The day you didn’t stop', fmt(bestDay.vertical_m) + ' m', `${dstr(bestDay.date)} · ${bestDay.runs.length} runs · ${fmt1(bestDay.distance_km)} km`],
    ['Longest run', fmt1(longest.dist_km) + ' km', `${dstr(longest.date)} · ${fmt(longest.vert_m)} m drop`],
    ['Top speed', fmt1(fastest.top_kmh) + ' km/h', `${dstr(fastest.date)} · ${fmt1(fastest.dist_km)} km`],
    ['Most runs in a day', mostRuns.runs.length, `${dstr(mostRuns.date)} · ${fmt(mostRuns.vertical_m)} m`],
    ['Steepest run (avg)', fmt1(steep.vert_m / (steep.dist_km * 1000 + 1) * 100) + '%', `${dstr(steep.date)} · ${fmt1(steep.dist_km)} km`]
  ];
  $('#hlGrid').innerHTML = cards.map(([k, v, s]) =>
    `<div class="hl"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
}

/* ---------------- runs table ---------------- */
function renderTable() {
  const runs = flatRuns().map((r) => ({ ...r, id: `${r.date}-${r.n}` }));
  let rows = runs;
  if (state.query) {
    const q = state.query.toLowerCase();
    rows = rows.filter(r => (r.date + ' ' + r.resort).toLowerCase().includes(q));
  }
  const k = state.sortKey, dir = state.sortDir;
  rows.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * dir);

  const tb = $('#runsTable tbody');
  tb.innerHTML = rows.map(r => `<tr data-id="${r.id}">
      <td class="num">${r.g}</td>
      <td>${new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
      <td>${esc(r.resort || '—')}</td>
      <td class="num">${fmt(r.vert_m)}</td>
      <td class="num">${fmt1(r.dist_km)}</td>
      <td class="num">${fmtTime(r.sec / 60)}</td>
      <td class="num">${fmt1(r.top_kmh)}</td>
      <td class="num">${fmt1(r.vert_m / (r.dist_km * 1000 + 1) * 100)}%</td>
    </tr>`).join('');

  tb.querySelectorAll('tr').forEach(tr => tr.onclick = () => {
    const r = runs.find(x => x.id === tr.dataset.id);
    state.dayKey = r.date; renderDayChips(); drawMap();
    const layer = state.runLayers.find(l => l.runData && l.runData.n === r.n && l.runData.date === r.date);
    if (layer) selectRun(layer.runData, layer);
    $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

/* ---------------- gallery ---------------- */
function renderGallery() {
  const g = $('#gallery');
  if (!state.photos.length) { g.innerHTML = '<p class="hint">No photos yet.</p>'; return; }
  g.innerHTML = state.photos.map((p, i) => `
    <div class="g-item" data-i="${i}">
      <img loading="lazy" src="${esc(p.file)}" alt="${esc(p.title)}">
      <div class="cap">${esc(p.title)} · ${esc(p.license)}</div>
    </div>`).join('');
  g.querySelectorAll('.g-item').forEach(el => el.onclick = () => openLightbox(+el.dataset.i));
  $('#lightbox').onclick = () => $('#lightbox').classList.remove('open');
}

function openLightbox(i) {
  const p = state.photos[i];
  const lb = $('#lightbox');
  lb.querySelector('img').src = p.file;
  lb.querySelector('.lb-cap').innerHTML = `${esc(p.title)} — ${esc(p.artist)} · ${esc(p.license)} · <a href="${esc(p.page)}" target="_blank" rel="noopener">source</a>`;
  lb.classList.add('open');
}

/* ---------------- seasons table + compare ---------------- */
function renderSeasons() {
  const tbl = $('#seasonsTable');
  const rows = state.data.seasons.map(s => {
    const t = s.totals;
    return `<tr><td><b>${s.label}</b></td><td class="num">${t.days}</td><td class="num">${t.runs}</td>
      <td class="num">${fmt(t.vertical_m)}</td><td class="num">${fmt1(t.distance_km)}</td>
      <td class="num">${fmtTime(t.time_min)}</td><td class="num">${fmt1(t.top_speed_kmh)}</td></tr>`;
  }).join('');
  tbl.innerHTML = `<thead><tr><th>Season</th><th class="num">Days</th><th class="num">Runs</th>
    <th class="num">Vertical m</th><th class="num">Distance km</th><th class="num">Time</th><th class="num">Top km/h</th></tr></thead>
    <tbody>${rows}</tbody>`;
}

function renderCompare() {
  const el = $('#compare');
  if (!el) return;
  const other = state.athletes.find(a => !a.full);
  if (!other) { el.innerHTML = ''; return; }
  const s = season().totals;
  const o = state.data && state.data.seasons ? null : null;
  const cmp = { days: ['days', ''], runs: ['runs', ''], vertical_m: ['m', 'm'], distance_km: ['km', 'km'], time_min: ['time', ''], top_speed_kmh: ['', 'km/h'] };
  // load other's summary synchronously from cached fetch
  el.innerHTML = `<div class="cmp"><div class="k">Compare</div><div class="who">Loading…</div></div>`;
  fetch(`data/${other.id}.json`).then(r => r.json()).then(d => {
    const os = Object.values(d.summary)[0];
    const items = [
      ['Days', s.days, os.days], ['Runs', s.runs, os.runs],
      ['Vertical m', fmt(s.vertical_m), fmt(os.vertical_m)],
      ['Distance km', fmt1(s.distance_km), fmt1(os.distance_km)],
      ['Time', fmtTime(s.time_min), fmtTime(os.time_min)],
      ['Top speed', fmt1(s.top_speed_kmh), fmt1(os.top_speed_kmh)]
    ];
    el.innerHTML = items.map(([k, a, b]) => `
      <div class="cmp"><div class="k">${k}</div>
        <div class="row"><span class="a">${a}</span><span class="b">${b}</span></div>
        <div class="who"><span style="color:var(--cyan)">Joe</span> · <span style="color:var(--magenta)">${esc(other.name)}</span></div>
      </div>`).join('');
  });
}

/* ---------------- day timeline ---------------- */
function renderTimeline() {
  const el = $('#timeline');
  const days = visibleDays();
  if (!days.length) { el.innerHTML = ''; return; }
  const JST = 9 * 3600;                       // seconds offset for display only
  const dayStart = ts => Math.floor((ts + JST) / 86400) * 86400 - JST;   // JST midnight (epoch seconds)
  const secOfDay = ts => ts - dayStart(ts);
  const hhmm = t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' });

  const lanes = days.map(d => {
    const acts = [
      ...d.runs.map(r => ({ ...r, type: 'run' })),
      ...(d.lifts || []).map(l => ({ ...l, type: 'lift' }))
    ].filter(a => a.start && a.sec).sort((a, b) => a.start - b.start);
    return { d, acts };
  }).filter(x => x.acts.length);
  if (!lanes.length) { el.innerHTML = '<p class="hint">No timed runs.</p>'; return; }

  const lo = Math.floor(Math.min(...lanes.flatMap(x => x.acts.map(a => secOfDay(a.start)))) / 3600) * 3600;
  const hi = Math.ceil(Math.max(...lanes.flatMap(x => x.acts.map(a => secOfDay(a.start + a.sec)))) / 3600) * 3600;
  const span = Math.max(3600, hi - lo);
  const pct = v => ((v - lo) / span * 100);

  // hour ticks
  let ticks = '', grid = '';
  for (let t = lo; t <= hi; t += 3600) {
    ticks += `<span class="tl-tick" style="left:${pct(t).toFixed(2)}%">${String(t / 3600).padStart(2, '0')}:00</span>`;
    grid += `<span class="tl-grid" style="left:${pct(t).toFixed(2)}%"></span>`;
  }

  const rows = lanes.map(({ d, acts }) => {
    const blocks = acts.map(a => {
      const s0 = secOfDay(a.start);
      const left = pct(s0), width = Math.max(0.5, a.sec / span * 100);
      const label = `${hhmm(a.start)}–${hhmm(a.start + a.sec)} · ${a.type} · ${fmt(a.vert_m)} m`;
      return `<div class="tl-block ${a.type}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${label}"></div>`;
    }).join('');
    const first = acts[0].start, last = Math.max(...acts.map(a => a.start + a.sec));
    return `<div class="tl-row">
        <div class="tl-day">${new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}<span>${hhmm(first)} → ${hhmm(last)}</span></div>
        <div class="tl-track">${grid}${blocks}</div>
      </div>`;
  }).join('');

  el.innerHTML = `<div class="tl-axis">${ticks}</div>` + rows;
}

/* ---------------- head to head ---------------- */
async function renderHeadToHead() {
  const el = $('#headToHead');
  const full = state.athletes.filter(a => a.full);
  if (full.length < 2) { el.innerHTML = '<p class="hint">Add a second athlete to compare.</p>'; return; }
  const datas = await Promise.all(full.map(async a => {
    if (a.id === state.athlete.id) return { a, d: state.data };
    if (!state._cache[a.id]) state._cache[a.id] = await (await fetch(`data/${a.id}.json`)).json();
    return { a, d: state._cache[a.id] };
  }));
  const idx = state.seasonIdx;
  const rows = datas.map(({ a, d }) => {
    const s = d.seasons[Math.min(idx, d.seasons.length - 1)];
    return { a, label: s.label, t: s.totals };
  });
  const metrics = [['days', 'Days', ''], ['runs', 'Runs', ''], ['vertical_m', 'Vertical', 'm'],
    ['distance_km', 'Distance', 'km'], ['time_min', 'Time', ''], ['top_speed_kmh', 'Top speed', 'km/h']];
  el.innerHTML = metrics.map(([k, name, unit]) => {
    const vals = rows.map(r => r.t[k]);
    const max = Math.max(...vals) || 1;
    return `<div class="h-card"><div class="h-k">${name}</div>` +
      rows.map(r => {
        const v = r.t[k];
        const txt = k === 'time_min' ? fmtTime(v) : (k === 'vertical_m' ? fmt(v) : (Number.isInteger(v) ? v : fmt1(v)));
        const win = v === Math.max(...vals);
        return `<div class="h-row ${win ? 'win' : ''}">
          <div class="h-name"><span class="dot" style="background:${r.a.color}"></span>${esc(r.a.name.split(' ')[0])}</div>
          <div class="h-bar"><span style="width:${(v / max * 100).toFixed(1)}%;background:${r.a.color}"></span></div>
          <div class="h-val">${txt}${unit ? ' ' + unit : ''}</div>
        </div>`;
      }).join('') + '</div>';
  }).join('') + `<div class="h-note">${rows.map(r => `<span><span class="dot" style="background:${r.a.color}"></span>${esc(r.a.name)} — ${r.label}</span>`).join('')}</div>`;
}

/* ---------------- render all ---------------- */
function renderAll() {
  renderHero();
  renderDayChips();
  renderRunPanel(state.selectedRun);
  drawMap();
  renderCharts();
  renderHighlights();
  renderTimeline();
  renderHeadToHead();
  renderTable();
  renderSeasons();
}

/* ---------------- events ---------------- */
$('#tglLifts').addEventListener('change', e => { state.showLifts = e.target.checked; drawMap(); });
$('#colorMode').addEventListener('change', e => { state.colorMode = e.target.value; drawMap(); });
$('#runSearch').addEventListener('input', e => { state.query = e.target.value; renderTable(); });
$$('.runs-table thead th').forEach(th => th.addEventListener('click', () => {
  const k = th.dataset.k;
  if (!k) return;
  if (state.sortKey === k) state.sortDir *= -1; else { state.sortKey = k; state.sortDir = -1; }
  renderTable();
}));

boot();
