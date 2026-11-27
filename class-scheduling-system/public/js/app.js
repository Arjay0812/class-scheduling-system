const DAYS = ['Mon','Tue','Wed','Thu','Fri'], HOURS = [8,9,10,11,13,14,15,16];
const hh = h => String(h).padStart(2,'0') + ':00';
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const $ = id => document.getElementById(id);
let S = { token: null, user: null, tab: 'schedule', slots: [], rooms: [] };

// ---- REST client: every call is logged ----
async function api(method, url, body, raw) {
  const t0 = performance.now(); let res;
  try {
    res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) { log(method, url, 'no response', true); throw { error: 'Cannot reach the server. Is it running?' }; }
  log(method, url, res.status, !res.ok, Math.round(performance.now() - t0));
  if (raw && res.ok) return res.text();
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}
function log(m, u, st, bad, ms) {
  const d = document.createElement('div'); if (bad) d.className = 'e';
  d.textContent = `${m.padEnd(6)} ${u}  ${st}${ms != null ? '  ' + ms + ' ms' : ''}`; $('log').prepend(d);
}
const show = (el, kind, html) => el.innerHTML = html ? `<div class="msg ${kind}">${html}</div>` : '';
const errHtml = e => esc(e.error || 'Something went wrong.') + (e.details ? '<ul>' + e.details.map(d => `<li>${esc(d)}</li>`).join('') + '</ul>' : '');

// ---- Login ----
function loginView() {
  $('who').textContent = ''; $('out').hidden = true;
  $('app').innerHTML = `<div class="card" style="max-width:420px"><h2 style="margin-top:0">Sign in</h2>
    <form id="lf"><div class="row"><label>Email<input id="em" type="email" required></label><label>Password<input id="pw" type="password" required></label></div>
    <button class="primary">Sign in</button></form><div id="le"></div>
    <p class="hint">Demo accounts (click to fill):</p>
    <div class="row">${[['Admin','admin@css.edu','admin123'],['Dept head','head@css.edu','head123'],['Faculty','reyes@css.edu','faculty123']].map(a => `<button type="button" data-e="${a[1]}" data-p="${a[2]}">${a[0]}</button>`).join('')}</div></div>`;
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { $('em').value = b.dataset.e; $('pw').value = b.dataset.p; });
  $('lf').onsubmit = async ev => { ev.preventDefault();
    try { const r = await api('POST', '/api/login', { email: $('em').value, password: $('pw').value }); S.token = r.token; S.user = r.user; S.tab = 'schedule'; shell(); }
    catch (e) { show($('le'), 'err', errHtml(e)); } };
}
$('out').onclick = () => { S = { token: null, user: null, tab: 'schedule', slots: [], rooms: [] }; loginView(); };

// ---- Shell ----
const TABS = { schedule: 'Schedule', availability: 'My availability', rooms: 'Rooms', generate: 'Generate and conflicts' };
function shell() {
  const r = S.user.role; $('who').textContent = `${S.user.name} (${r.replace('_', ' ')})`; $('out').hidden = false;
  const tabs = ['schedule', ...(r === 'faculty' ? ['availability'] : []), 'rooms', ...(r !== 'faculty' ? ['generate'] : [])];
  $('app').innerHTML = `<nav>${tabs.map(t => `<button data-t="${t}" class="${t === S.tab ? 'on' : ''}">${TABS[t]}</button>`).join('')}</nav><div id="view"></div>`;
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; shell(); });
  ({ schedule: scheduleView, availability: availView, rooms: roomsView, generate: genView })[S.tab]();
}

// ---- Schedule (view, edit, lock) ----
async function scheduleView() {
  const v = $('view'), canEdit = S.user.role !== 'faculty';
  try { [S.slots, S.rooms] = await Promise.all([api('GET', '/api/schedule'), api('GET', '/api/rooms')]); } catch (e) { return show(v, 'err', errHtml(e)); }
  const cell = (d, h) => S.slots.filter(s => s.day === d && s.start === h).map(s =>
    `<button class="chip ${s.is_locked ? 'lock' : ''}" data-id="${s.id}" ${canEdit ? '' : 'disabled'}><b>${esc(s.subject)}</b> ${esc(s.section_name)}<br>${esc(s.teacher)}<br>${esc(s.room)}${s.is_locked ? ' (locked)' : ''}</button>`).join('');
  v.innerHTML = `<div class="card"><div class="row"><div style="flex:1"><h2 style="margin:0">Weekly schedule</h2>
    <p class="sub" style="margin:2px 0 0">${S.slots.length ? S.slots.length + ' classes' : 'No classes yet.'} ${canEdit ? 'Click a class to move, lock, or unlock it.' : 'Showing your classes only.'}</p></div>
    <button id="exp">Export CSV</button></div><div id="sm"></div>
    <div class="wrap"><table><tr><th>Time</th>${DAYS.map(d => `<th>${d}</th>`).join('')}</tr>
    ${HOURS.map(h => `<tr><th>${hh(h)}</th>${DAYS.map(d => `<td>${cell(d, h)}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
  $('exp').onclick = async () => { try { const csv = await api('GET', '/api/schedule/export', null, true);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'schedule.csv'; a.click(); } catch (e) { show($('sm'), 'err', errHtml(e)); } };
  v.querySelectorAll('.chip').forEach(b => b.onclick = () => editDialog(S.slots.find(s => s.id == b.dataset.id)));
}
function editDialog(s) {
  const f = $('dform'), opt = (arr, cur, fn) => arr.map(x => `<option value="${fn(x)[0]}" ${fn(x)[0] == cur ? 'selected' : ''}>${esc(fn(x)[1])}</option>`).join('');
  f.innerHTML = `<h3 style="margin-top:0">${esc(s.subject)} ${esc(s.section_name)}</h3><p class="sub">${esc(s.teacher)}</p>
    <div class="row"><label>Day<select id="dd">${opt(DAYS, s.day, x => [x, x])}</select></label>
    <label>Start<select id="dt">${opt(HOURS, s.start, x => [x, hh(x)])}</select></label>
    <label>Room<select id="dr">${opt(S.rooms, s.room_id, x => [x.id, x.name])}</select></label></div>
    <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="dl" ${s.is_locked ? 'checked' : ''}> Lock this slot</label>
    <div id="de"></div><div class="row" style="margin-top:12px"><button class="primary" id="ds" type="button">Save</button><button value="cancel">Cancel</button></div>`;
  $('ds').onclick = async () => {
    const want = $('dl').checked, patch = b => api('PATCH', '/api/schedule/' + s.id, b);
    const move = { day: $('dd').value, start_time: hh(+$('dt').value), room_id: +$('dr').value };
    const moved = move.day !== s.day || +$('dt').value !== s.start || move.room_id !== s.room_id;
    try {
      if (s.is_locked && !want) await patch({ is_locked: false });
      if (moved) await patch(move);
      if (!s.is_locked && want) await patch({ is_locked: true });
      $('dlg').close(); scheduleView();
    } catch (e) { show($('de'), 'err', errHtml(e)); }
  };
  $('dlg').showModal();
}

// ---- Faculty availability ----
async function availView() {
  const v = $('view'); let blocks;
  try { blocks = await api('GET', '/api/availability'); } catch (e) { return show(v, 'err', errHtml(e)); }
  v.innerHTML = `<div class="card"><h2 style="margin-top:0">My availability</h2><p class="sub">Tick the days you can teach. Rank 1 is your most preferred day; the scheduler tries those first.</p>
    <table><tr><th>Available</th><th>Day</th><th>From</th><th>To</th><th>Preference rank</th></tr>
    ${DAYS.map(d => { const b = blocks.find(x => x.day === d);
      return `<tr data-d="${d}"><td><input type="checkbox" class="on" ${b ? 'checked' : ''}></td><td>${d}</td>
      <td><input type="time" class="st" value="${b ? b.start : '08:00'}"></td><td><input type="time" class="en" value="${b ? b.end : '17:00'}"></td>
      <td><input type="number" class="rk" min="1" max="5" value="${b ? b.rank : 1}" style="width:70px"></td></tr>`; }).join('')}</table>
    <div class="row" style="margin-top:12px"><button class="primary" id="sv">Save availability</button></div><div id="am"></div></div>`;
  $('sv').onclick = async () => {
    const out = [...v.querySelectorAll('tr[data-d]')].filter(r => r.querySelector('.on').checked)
      .map(r => ({ day: r.dataset.d, start: r.querySelector('.st').value, end: r.querySelector('.en').value, rank: r.querySelector('.rk').value }));
    try { const r = await api('PUT', '/api/availability', { blocks: out }); show($('am'), 'ok', `Saved ${r.saved} available day(s).`); }
    catch (e) { show($('am'), 'err', errHtml(e)); } };
}

// ---- Rooms ----
async function roomsView() {
  const v = $('view'), admin = S.user.role === 'admin'; let rooms;
  try { rooms = await api('GET', '/api/rooms'); } catch (e) { return show(v, 'err', errHtml(e)); }
  v.innerHTML = `<div class="card"><h2 style="margin-top:0">Rooms and labs</h2><div id="rm"></div>
    <table><tr><th>Name</th><th>Capacity</th><th>Type</th>${admin ? '<th></th>' : ''}</tr>
    ${rooms.map(r => `<tr><td>${esc(r.name)}</td><td>${r.capacity}</td><td>${esc(r.room_type.replace('_', ' '))}</td>${admin ? `<td><button class="danger" data-del="${r.id}">Delete</button></td>` : ''}</tr>`).join('')}</table>
    ${admin ? `<h3>Add a room</h3><div class="row"><label>Name<input id="rn"></label><label>Capacity<input id="rc" type="number" min="1" style="width:90px"></label>
    <label>Type<select id="rt"><option value="lecture">Lecture</option><option value="computer_lab">Computer lab</option><option value="science_lab">Science lab</option></select></label>
    <button class="primary" id="ra">Add room</button></div>` : ''}</div>`;
  if (!admin) return;
  $('ra').onclick = async () => { try { await api('POST', '/api/rooms', { name: $('rn').value.trim(), capacity: +$('rc').value, room_type: $('rt').value }); roomsView(); } catch (e) { show($('rm'), 'err', errHtml(e)); } };
  v.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { try { await api('DELETE', '/api/rooms/' + b.dataset.del); roomsView(); } catch (e) { show($('rm'), 'err', errHtml(e)); } });
}

// ---- Generate and conflicts ----
function genView() {
  $('view').innerHTML = `<div class="card"><h2 style="margin-top:0">Generate schedule</h2>
    <p class="sub">Builds a conflict-free draft from faculty availability, rooms, and subject loads. Locked slots are kept.</p>
    <div class="row"><button class="primary" id="gn">Generate schedule</button><button id="cf">Check for conflicts</button></div><div id="gm"></div></div>`;
  $('gn').onclick = async () => { try { const r = await api('POST', '/api/schedule/generate');
    show($('gm'), r.unplaced.length ? 'err' : 'ok', `${r.placed} classes scheduled (${r.locked_kept} locked kept).` + (r.unplaced.length ? '<ul>' + r.unplaced.map(u => `<li>${esc(u)}</li>`).join('') + '</ul>' : ' No problems found.')); }
    catch (e) { show($('gm'), 'err', errHtml(e)); } };
  $('cf').onclick = async () => { try { const c = await api('GET', '/api/conflicts');
    show($('gm'), c.length ? 'err' : 'ok', c.length ? `${c.length} conflict(s):<ul>${c.map(x => `<li>${esc(x.message)}</li>`).join('')}</ul>` : 'No conflicts in the current schedule.'); }
    catch (e) { show($('gm'), 'err', errHtml(e)); } };
}
loginView();
