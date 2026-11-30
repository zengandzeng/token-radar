// Token Launch Radar dashboard: board, live tokens, and the model behind it.
// Reads window.RADAR from ../data.js (written by main.ts from the same board).
// No network, no fetch: the page renders from the data it ships with.

const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function money(n) {
  if (n === null || n === undefined) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n;
}

function ageText(days) {
  if (days === null || days === undefined) return '—';
  if (days >= 365) return (days / 365).toFixed(1) + 'y';
  return days + 'd';
}

function growthText(pct) {
  if (pct === null || pct === undefined) return '—';
  return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---- header stats ----
$('snapshot-line').textContent =
  `Sealed DefiLlama snapshot of ${D.as_of} · ${D.board_size} pre-token protocols ranked · ${D.watchlist_size} on the watchlist · model ${D.model_version}.`;
$('stats').innerHTML = [
  [D.board_size, 'ranked'],
  [D.watchlist_size, 'watchlist'],
  [D.live_size, 'live tokens'],
  [money(D.rows[0] ? D.rows[0].implied_value_usd : 0), 'top implied'],
].map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');

// ---- filter options ----
const cats = [...new Set(D.rows.map((r) => r.category).filter(Boolean))].sort();
const chains = [...new Set(D.rows.flatMap((r) => r.chains))].sort();
for (const c of cats) $('category').insertAdjacentHTML('beforeend', `<option>${esc(c)}</option>`);
for (const c of chains) $('chain').insertAdjacentHTML('beforeend', `<option>${esc(c)}</option>`);

// ---- tabs ----
const views = { board: 'view-board', live: 'view-live', model: 'view-model' };
function showTab(tab) {
  for (const [k, id] of Object.entries(views)) $(id).hidden = k !== tab;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

// ---- board ----
const watchSet = new Set(D.watchlist_slugs);
function currentRows() {
  const q = $('q').value.trim().toLowerCase();
  const cat = $('category').value;
  const chain = $('chain').value;
  const minTvl = Number($('min-tvl').value);
  const onlyWatch = $('watchlist').checked;
  const sort = $('sort').value;
  let rows = D.rows.filter((r) => {
    if (q && !(r.name.toLowerCase().includes(q) || r.slug.includes(q))) return false;
    if (cat && r.category !== cat) return false;
    if (chain && !r.chains.includes(chain)) return false;
    if (r.tvl_usd < minTvl) return false;
    if (onlyWatch && !isWatch(r)) return false;
    return true;
  });
  const by = {
    value: (a, b) => b.implied_value_usd - a.implied_value_usd,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    growth: (a, b) => (b.change_7d ?? -1e9) - (a.change_7d ?? -1e9),
    age: (a, b) => (b.age_days ?? -1) - (a.age_days ?? -1),
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  rows.sort(by);
  return rows;
}

function isWatch(r) {
  return watchSet.has(r.slug);
}

function renderBoard() {
  const rows = currentRows();
  $('count').textContent = `${rows.length} of ${D.rows.length} protocols shown. Click a row for its value breakdown and farm plan.`;
  $('rows').innerHTML = rows.map((r) => {
    const g = r.change_7d;
    const cls = g === null ? '' : g >= 0 ? 'up' : 'down';
    return `<tr data-slug="${esc(r.slug)}" class="${isWatch(r) ? 'watch' : ''}">
      <td class="rank">${r.rank}</td>
      <td><span class="name">${esc(r.name)}</span><br><span class="sub">${esc(r.slug)}${isWatch(r) ? ' · watchlist' : ''}</span></td>
      <td>${esc(r.category ?? '—')}</td>
      <td>${esc(r.chains.slice(0, 2).join(', '))}${r.chains.length > 2 ? ' +' + (r.chains.length - 2) : ''}</td>
      <td class="num">${money(r.tvl_usd)}</td>
      <td class="num ${cls}">${growthText(g)}</td>
      <td class="num">${ageText(r.age_days)}</td>
      <td class="num"><b>${money(r.implied_value_usd)}</b></td>
    </tr>`;
  }).join('');
  document.querySelectorAll('#rows tr').forEach((tr) => tr.addEventListener('click', () => openDrawer(tr.dataset.slug)));
}

['q', 'category', 'chain', 'min-tvl', 'watchlist', 'sort'].forEach((id) => {
  $(id).addEventListener('input', renderBoard);
  $(id).addEventListener('change', renderBoard);
});

// ---- detail drawer ----
function openDrawer(slug) {
  const r = D.rows.find((x) => x.slug === slug);
  if (!r) return;
  $('drawer-body').innerHTML = `
    <h2>${esc(r.name)}</h2>
    <p class="sub">${esc(r.slug)} · ${esc(r.category ?? 'no category')} · ${esc(r.chains.join(', ') || '—')} · rank #${r.rank}</p>
    <h3>Why this value</h3>
    <dl class="kv">
      <dt>TVL</dt><dd>${money(r.tvl_usd)}</dd>
      <dt>7-day TVL change</dt><dd>${growthText(r.change_7d)}</dd>
      <dt>Age with no token</dt><dd>${ageText(r.age_days)}</dd>
      <dt>Curve read (fitted mcap)</dt><dd>${money(r.curve_implied_usd)}</dd>
      <dt>Growth multiplier</dt><dd>×${r.growth_multiplier.toFixed(2)}</dd>
      <dt>Maturity multiplier</dt><dd>×${r.maturity_multiplier.toFixed(2)}</dd>
      <dt>Breadth multiplier</dt><dd>×${r.breadth_multiplier.toFixed(2)}</dd>
      <dt>Launch odds (age cohort)</dt><dd>${(r.launch_odds * 100).toFixed(0)}%</dd>
      <dt><b>Implied value</b></dt><dd><b>${money(r.implied_value_usd)}</b></dd>
    </dl>
    <p class="note">The curve is fitted on the protocols that already trade; the odds are the share of protocols of this age that already record a token. Both are counted from this snapshot, on every run.</p>
    <h3>Farm plan</h3>
    <ol class="steps">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  $('drawer').hidden = false;
}
$('drawer-close').addEventListener('click', () => { $('drawer').hidden = true; });

// ---- live tokens ----
$('live-rows').innerHTML = D.live.map((p) => `<tr>
  <td><span class="name">${esc(p.name)}</span><br><span class="sub">${esc(p.slug)}</span></td>
  <td>${esc(p.category ?? '—')}</td>
  <td>${esc(p.chains.slice(0, 2).join(', '))}</td>
  <td class="num">${money(p.tvl_usd)}</td>
  <td class="num">${money(p.mcap_usd)}</td>
  <td class="num ${p.change_7d !== null && p.change_7d >= 0 ? 'up' : 'down'}">${growthText(p.change_7d)}</td>
</tr>`).join('');

// ---- model view ----
const oddsRows = D.odds_table.map((b) => `<tr><td>${b.from_days}–${b.to_days === null ? '∞' : b.to_days} days</td><td>${b.with_token} of ${b.total}</td><td>${(b.odds * 100).toFixed(0)}%</td></tr>`).join('');
$('model-card').innerHTML = `
  <h2>How ${D.model_version} ranks a protocol</h2>
  <p>Every number is fitted or counted from the sealed snapshot on every run. No protocol name is ever special-cased.</p>
  <p><code>log(mcap) = ${D.curve.intercept} + ${D.curve.slope} · log(TVL)</code> — least squares on the ${D.curve.comps} token protocols that trade (R² ${D.curve.r_squared}). The curve reads what a token would be worth at this protocol's size.</p>
  <p><code>expected = curve × growth × maturity × breadth × odds</code></p>
  <ul>
    <li><b>Growth:</b> 1 + clamped 7-day TVL change × ${D.model.growth_weight} (clamped ${D.model.growth_floor}%…+${D.model.growth_cap}%).</li>
    <li><b>Maturity:</b> ${D.model.maturity_floor} + age/${D.model.maturity_days} days × ${D.model.maturity_range}, unknown age counts as ${D.model.unknown_age_days} days.</li>
    <li><b>Breadth:</b> 1 + ${D.model.breadth_per_chain} per extra chain, capped at ×${D.model.breadth_cap}.</li>
    <li><b>Odds:</b> the cohort's launch rate for the protocol's age bucket — the share of dated protocols of that age that already record a token.</li>
  </ul>
  <h3>Launch odds by age</h3>
  <table><tr><th>Age</th><th>With token</th><th>Odds</th></tr>${oddsRows}</table>
  <p class="note">Overall launch rate: ${(D.overall_odds * 100).toFixed(0)}%. Wrapped, staked and bridged products of tokens that already trade are left out of the board: they are not launches waiting to happen. A protocol is said to record no token, never to have none — its DefiLlama record may simply not carry one.</p>`;

// ---- deep links for screenshots and sharing ----
if (params.get('tab')) showTab(params.get('tab'));
if (params.get('category')) { $('category').value = params.get('category'); }
if (params.get('chain')) { $('chain').value = params.get('chain'); }
if (params.get('q')) { $('q').value = params.get('q'); }
if (params.get('min-tvl')) { $('min-tvl').value = params.get('min-tvl'); }
if (params.get('watchlist') === '1') { $('watchlist').checked = true; }
if (params.get('sort')) { $('sort').value = params.get('sort'); }
renderBoard();
if (params.get('slug')) openDrawer(params.get('slug'));
