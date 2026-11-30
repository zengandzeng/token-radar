/* Token Launch Radar — dashboard logic. Reads window.RADAR from ../data.js
   (written by main.ts from the same board) and renders the board, the live
   token view, the model page and the per-protocol detail drawer. No network. */

const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const watchSet = new Set(D.watchlist_slugs);

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(v) {
  if (v === null || v === undefined) return '—';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(v);
}
function pct(v) {
  if (v === null || v === undefined) return '—';
  return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
}
function ageText(days) {
  if (days === null || days === undefined) return '—';
  return (days / 365).toFixed(1) + 'y';
}
function chainText(chains) {
  const list = chains || [];
  if (list.length === 0) return '—';
  if (list.length <= 2) return list.join(', ');
  return list.slice(0, 2).join(', ') + ' +' + (list.length - 2);
}
function mult(v) {
  return '×' + Number(v).toFixed(2);
}
function isWatch(r) {
  return watchSet.has(r.slug);
}

/* Header: subtitle and the four stat cards. */
$('subtitle').textContent =
  `Sealed DefiLlama snapshot of ${D.as_of} · ${D.board_size} pre-token protocols ranked · ${D.watchlist_size} on the watchlist · model ${D.model_version}.`;
const topImplied = D.rows.length ? Math.max(...D.rows.map((r) => r.implied_value_usd)) : 0;
$('stats').innerHTML = [
  [String(D.board_size), 'ranked'],
  [String(D.watchlist_size), 'watchlist'],
  [String(D.live_size), 'live tokens'],
  [money(topImplied), 'top implied'],
].map(([num, label]) => `<div class="stat"><b>${esc(num)}</b><span>${esc(label)}</span></div>`).join('');

/* Tabs. */
const views = { board: $('view-board'), live: $('view-live'), model: $('view-model') };
function showTab(name) {
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  if (name === 'live') renderLive();
  if (name === 'model') renderModel();
  syncUrl();
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

/* Filter controls, filled from the board itself. */
function fillSelect(el, values, allLabel) {
  const keep = el.value;
  el.innerHTML = `<option value="">${esc(allLabel)}</option>` + values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if (values.includes(keep)) el.value = keep;
}
fillSelect($('category'), [...new Set(D.rows.map((r) => r.category).filter(Boolean))].sort(), 'All categories');
fillSelect($('chain'), [...new Set(D.rows.flatMap((r) => r.chains || []))].sort(), 'All chains');

function readFilters() {
  return {
    q: $('q').value.trim().toLowerCase(),
    category: $('category').value,
    chain: $('chain').value,
    minTvl: Number($('min-tvl').value || 0),
    onlyWatch: $('watchlist').checked,
    sort: $('sort').value,
  };
}
function applyFilters(f) {
  let list = D.rows.filter((r) => {
    if (f.q && !(r.name.toLowerCase().includes(f.q) || r.slug.includes(f.q))) return false;
    if (f.category && r.category !== f.category) return false;
    if (f.chain && !(r.chains || []).includes(f.chain)) return false;
    if (f.minTvl && r.tvl_usd < f.minTvl) return false;
    if (f.onlyWatch && !isWatch(r)) return false;
    return true;
  });
  const by = {
    implied: (a, b) => b.implied_value_usd - a.implied_value_usd,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    change: (a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity),
    age: (a, b) => (b.age_days ?? -1) - (a.age_days ?? -1),
  };
  list = list.slice().sort(by[f.sort] || by.implied);
  return list;
}
function renderBoard() {
  const f = readFilters();
  const list = applyFilters(f);
  $('count').textContent = `${list.length} of ${D.rows.length} protocols shown. Click a row for its value breakdown and farm plan.`;
  $('rows').innerHTML = list.map((r) => {
    const change = r.change_7d;
    const cls = change === null || change === undefined ? '' : change >= 0 ? 'up' : 'down';
    return `<tr data-slug="${esc(r.slug)}" class="${isWatch(r) ? 'is-watch' : ''}">` +
      `<td class="num rank">${r.rank}</td>` +
      `<td><span class="name">${esc(r.name)}</span><br><span class="sub">${esc(r.slug)}${isWatch(r) ? ' · watchlist' : ''}</span></td>` +
      `<td>${esc(r.category ?? '—')}</td>` +
      `<td>${esc(chainText(r.chains))}</td>` +
      `<td class="num">${money(r.tvl_usd)}</td>` +
      `<td class="num ${cls}">${pct(change)}</td>` +
      `<td class="num">${ageText(r.age_days)}</td>` +
      `<td class="num implied">${money(r.implied_value_usd)}</td></tr>`;
  }).join('');
  document.querySelectorAll('#rows tr').forEach((tr) => tr.addEventListener('click', () => openDrawer(tr.dataset.slug)));
  syncUrl();
}
['q', 'category', 'chain', 'min-tvl', 'watchlist', 'sort'].forEach((id) => {
  $(id).addEventListener(id === 'q' ? 'input' : 'change', renderBoard);
});

/* Detail drawer: the value breakdown and the farm plan for one protocol. */
function openDrawer(slug) {
  const r = D.rows.find((x) => x.slug === slug);
  if (!r) return;
  const drawer = $('drawer');
  drawer.innerHTML =
    `<button class="close" id="drawer-close" aria-label="Close">×</button>` +
    `<h2>${esc(r.name)}</h2>` +
    `<p class="sub">${esc(r.slug)} · ${esc(r.category ?? 'no category')} · ${esc(chainText(r.chains))} · rank #${r.rank}</p>` +
    `<h3>Why this value</h3><dl>` +
    `<div class="kv"><dt>TVL</dt><dd>${money(r.tvl_usd)}</dd></div>` +
    `<div class="kv"><dt>7-day TVL change</dt><dd>${pct(r.change_7d)}</dd></div>` +
    `<div class="kv"><dt>Age with no token</dt><dd>${ageText(r.age_days)}</dd></div>` +
    `<div class="kv"><dt>Curve read (fitted mcap)</dt><dd>${money(r.curve_implied_usd)}</dd></div>` +
    `<div class="kv"><dt>Growth multiplier</dt><dd>${mult(r.growth_multiplier)}</dd></div>` +
    `<div class="kv"><dt>Maturity multiplier</dt><dd>${mult(r.maturity_multiplier)}</dd></div>` +
    `<div class="kv"><dt>Breadth multiplier</dt><dd>${mult(r.breadth_multiplier)}</dd></div>` +
    `<div class="kv"><dt>Launch odds (age cohort)</dt><dd>${Math.round(r.launch_odds * 100)}%</dd></div>` +
    `<div class="kv total"><dt>Implied value</dt><dd>${money(r.implied_value_usd)}</dd></div>` +
    `</dl>` +
    `<p class="note">The curve is fitted on the protocols that already trade; the odds are the share of protocols of this age that already record a token. Both are counted from this snapshot, on every run.</p>` +
    `<h3>Farm plan</h3><ol class="farm">` +
    (r.farm_steps || []).map((s) => `<li>${esc(s)}</li>`).join('') +
    `</ol>`;
  drawer.hidden = false;
  $('backdrop').hidden = false;
  $('drawer-close').addEventListener('click', closeDrawer);
  syncUrl(slug);
}
function closeDrawer() {
  $('drawer').hidden = true;
  $('backdrop').hidden = true;
  syncUrl(null);
}
$('backdrop').addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

/* Live tokens: the ones that already trade, shown for scale. */
let liveDone = false;
function renderLive() {
  if (liveDone) return;
  liveDone = true;
  const live = (D.live || []).slice().sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0));
  $('live-count').textContent = `${live.length} tokens that already trade, for scale — the board only ranks protocols that record no token.`;
  $('live-rows').innerHTML = live.map((p) => {
    const change = p.change_7d;
    const cls = change === null || change === undefined ? '' : change >= 0 ? 'up' : 'down';
    return `<tr>` +
      `<td><span class="name">${esc(p.name)}</span><br><span class="sub">${esc(p.slug)}</span></td>` +
      `<td>${esc(p.category ?? '—')}</td>` +
      `<td>${esc(chainText(p.chains))}</td>` +
      `<td class="num">${money(p.tvl_usd)}</td>` +
      `<td class="num">${money(p.mcap_usd)}</td>` +
      `<td class="num ${cls}">${pct(change)}</td></tr>`;
  }).join('');
}

/* Model page: the formula, the fitted curve and the odds table. */
let modelDone = false;
function renderModel() {
  if (modelDone) return;
  modelDone = true;
  const c = D.curve;
  const m = D.model;
  $('model').innerHTML =
    `<h2>How it ranks</h2>` +
    `<p>Every implied value follows only from the snapshot's own figures. Nothing is hardcoded by name: the same code ranks any protocol the snapshot holds.</p>` +
    `<h3>The value</h3>` +
    `<p><code>log(mcap) = ${c.intercept} + ${c.slope} · log(TVL)</code></p>` +
    `<p>The curve is fitted on the ${c.comps} protocols that already trade (R² ${c.r_squared}). ` +
    `A protocol's implied value is the curve read at its TVL, then adjusted: ` +
    `<code>expected = implied × growth × maturity × breadth × odds</code>.</p>` +
    `<p>Growth is the seven-day TVL change, clamped to ${m.growth_floor}%…+${m.growth_cap}% and weighted at ${m.growth_weight}. ` +
    `Maturity rises from ${m.maturity_floor}× to 1.00× over ${m.maturity_days} days with no token; an unknown age counts as ${m.unknown_age_days} days. ` +
    `Breadth adds ${Math.round(m.breadth_per_chain * 100)}% per extra chain, capped at ${m.breadth_cap}×.</p>` +
    `<h3>Launch odds by age</h3>` +
    `<p>For each age bucket, the share of dated protocols in it that already record a token:</p>` +
    `<table><thead><tr><th>Age</th><th class="num">With token</th><th class="num">Total</th><th class="num">Odds</th></tr></thead><tbody>` +
    D.odds_table.map((o) => `<tr><td>${o.from_days}–${o.to_days === null ? '+' : o.to_days} days</td><td class="num">${o.with_token}</td><td class="num">${o.total}</td><td class="num">${Math.round(o.odds * 100)}%</td></tr>`).join('') +
    `</tbody></table>` +
    `<p>Overall, ${Math.round(D.overall_odds * 100)}% of dated protocols record a token.</p>` +
    `<h3>What is left out</h3>` +
    `<p>Wrapped, staked and bridged products of tokens that already trade are left out of the board: they are not launches waiting to happen. ` +
    `A protocol is said to record no token, never to have none. The board holds all ${D.watchlist_size} watchlist protocols plus every other rankable pre-token protocol — ${D.board_size} rows in all.</p>`;
}

/* Deep links: ?tab= & ?category= & ?chain= & ?q= & ?min-tvl= & ?watchlist=1 & ?sort= & ?slug=. */
function syncUrl(slug) {
  const u = new URLSearchParams();
  const tab = document.querySelector('#tabs button.active')?.dataset.tab;
  if (tab && tab !== 'board') u.set('tab', tab);
  const f = readFilters();
  if (f.q) u.set('q', f.q);
  if (f.category) u.set('category', f.category);
  if (f.chain) u.set('chain', f.chain);
  if (f.minTvl) u.set('min-tvl', String(f.minTvl));
  if (f.onlyWatch) u.set('watchlist', '1');
  if (f.sort && f.sort !== 'implied') u.set('sort', f.sort);
  if (slug) u.set('slug', slug);
  const next = u.toString();
  history.replaceState(null, '', next ? '?' + next : location.pathname);
}

if (params.get('q')) $('q').value = params.get('q');
if (params.get('category')) $('category').value = params.get('category');
if (params.get('chain')) $('chain').value = params.get('chain');
if (params.get('min-tvl')) $('min-tvl').value = params.get('min-tvl');
if (params.get('watchlist') === '1') $('watchlist').checked = true;
if (params.get('sort')) $('sort').value = params.get('sort');
renderBoard();
showTab(params.get('tab') || 'board');
if (params.get('slug')) openDrawer(params.get('slug'));
