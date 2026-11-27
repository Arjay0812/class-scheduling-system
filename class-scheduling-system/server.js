// CSS (Class Scheduling System) - REST back end. Zero dependencies: run with `node server.js` (Node 18+).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], STARTS = [8, 9, 10, 11, 13, 14, 15, 16];
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const hh = h => String(h).padStart(2, '0') + ':00', toH = t => parseInt(t, 10);
let seq = 100; const nid = () => ++seq;

// ---- In-memory data store (same entities as the Deliverable 7 ERD; swap for MySQL later) ----
const db = {
  users: [
    { id: 1, email: 'admin@css.edu', password_hash: hash('admin123'), role: 'admin', name: 'Registrar Admin' },
    { id: 2, email: 'head@css.edu', password_hash: hash('head123'), role: 'dept_head', name: 'Department Head' },
    ...['Reyes', 'Santos', 'Cruz', 'Lim'].map((n, i) => ({ id: 3 + i, email: n.toLowerCase() + '@css.edu', password_hash: hash('faculty123'), role: 'faculty', name: 'Prof. ' + n }))],
  faculty: [1, 2, 3, 4].map(i => ({ id: i, user_id: i + 2, max_units: 12 })),
  rooms: [[1, 'Room 101', 40, 'lecture'], [2, 'Room 102', 40, 'lecture'], [3, 'Comp Lab A', 30, 'computer_lab'], [4, 'Comp Lab B', 30, 'computer_lab']]
    .map(([id, name, capacity, room_type]) => ({ id, name, capacity, room_type })),
  subjects: [[1, 'IT101', 'Intro to Computing', 3, 'computer_lab'], [2, 'IT102', 'Programming 1', 3, 'computer_lab'], [3, 'GE101', 'Understanding the Self', 3, 'lecture'],
    [4, 'MATH101', 'College Algebra', 3, 'lecture'], [5, 'IT201', 'Data Structures', 3, 'computer_lab'], [6, 'GE102', 'Purposive Communication', 3, 'lecture']]
    .map(([id, code, title, units, required_room_type]) => ({ id, code, title, units, required_room_type })),
  sections: [[1, 1, 1, 'BSIT-1A', 30], [2, 2, 1, 'BSIT-1A', 30], [3, 3, 2, 'BSIT-1A', 35], [4, 4, 2, 'BSIT-1B', 35],
    [5, 5, 3, 'BSIT-2A', 28], [6, 2, 3, 'BSIT-1B', 28], [7, 6, 4, 'BSIT-2A', 28], [8, 1, 4, 'BSIT-1B', 30]]
    .map(([id, subject_id, faculty_id, section_name, enrollment]) => ({ id, subject_id, faculty_id, section_name, enrollment })),
  availability: [], slots: [], audit: []
};
for (const f of db.faculty) DAYS.forEach((day, i) => db.availability.push({ faculty_id: f.id, day, start: 8, end: 17, rank: i % 2 === 0 ? 1 : 2 }));
const by = (arr, id) => arr.find(x => x.id === id);
for (const f of db.faculty) by(db.users, f.user_id).faculty_id = f.id;
const audit = (user, action, slot) => db.audit.push({ id: nid(), user_id: user.id, slot_id: slot ? slot.id : null, action, changed_at: new Date().toISOString() });

// ---- Business rules: conflict detection (subsystem 3.6) ----
function check(s, ignoreId) {
  const e = [], sec = by(db.sections, s.section_id), subj = by(db.subjects, sec.subject_id), room = by(db.rooms, s.room_id);
  const fac = by(db.users, by(db.faculty, s.faculty_id).user_id), when = `${s.day} at ${hh(s.start)}`;
  const others = db.slots.filter(x => x.id !== ignoreId && x.day === s.day && x.start === s.start);
  if (!room) return ['That room does not exist.'];
  if (others.some(x => x.room_id === s.room_id)) e.push(`${room.name} is already booked on ${when}. Pick another room or time.`);
  if (others.some(x => x.faculty_id === s.faculty_id)) e.push(`${fac.name} already teaches another class on ${when}.`);
  if (others.some(x => by(db.sections, x.section_id).section_name === sec.section_name)) e.push(`Section ${sec.section_name} already has a class on ${when}.`);
  if (room.room_type !== subj.required_room_type) e.push(`${subj.code} needs a ${subj.required_room_type.replace('_', ' ')}, but ${room.name} is a ${room.room_type.replace('_', ' ')}.`);
  if (sec.enrollment > room.capacity) e.push(`${room.name} seats ${room.capacity}, but ${sec.section_name} has ${sec.enrollment} students.`);
  if (!db.availability.some(b => b.faculty_id === s.faculty_id && b.day === s.day && b.start <= s.start && b.end >= s.start + 1)) e.push(`${fac.name} is not available on ${when}.`);
  return e;
}
// ---- Scheduling engine (3.5): greedy, honours preference rank, keeps locked slots ----
function generate(user) {
  db.slots = db.slots.filter(s => s.is_locked); const unplaced = [];
  for (const sec of db.sections) {
    const subj = by(db.subjects, sec.subject_id), mine = () => db.slots.filter(s => s.section_id === sec.id);
    const used = new Set(mine().map(s => s.day));
    for (let n = mine().length; n < subj.units; n++) {
      const cands = [];
      for (const b of db.availability.filter(b => b.faculty_id === sec.faculty_id)) for (const h of STARTS) if (h >= b.start && h + 1 <= b.end) cands.push({ day: b.day, start: h, rank: b.rank });
      cands.sort((a, b) => a.rank - b.rank || used.has(a.day) - used.has(b.day) || DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start - b.start);
      let ok = false;
      for (const c of cands) { for (const r of db.rooms) {
        const s = { section_id: sec.id, faculty_id: sec.faculty_id, room_id: r.id, day: c.day, start: c.start };
        if (!check(s).length) { const slot = { id: nid(), ...s, is_locked: false, status: 'draft' }; db.slots.push(slot); audit(user, 'insert', slot); used.add(c.day); ok = true; break; }
      } if (ok) break; }
      if (!ok) unplaced.push(`${subj.code} ${sec.section_name}: no free room and time for meeting ${n + 1}.`);
    }
  }
  return unplaced;
}
const view = s => { const sec = by(db.sections, s.section_id), sub = by(db.subjects, sec.subject_id);
  return { ...s, start_time: hh(s.start), end_time: hh(s.start + 1), subject: sub.code, title: sub.title, section_name: sec.section_name,
    teacher: by(db.users, by(db.faculty, s.faculty_id).user_id).name, room: by(db.rooms, s.room_id).name }; };

// ---- REST API ----
const tokens = new Map();
const fail = (code, msg, details) => { throw { code, msg, details }; };
const need = (u, ...roles) => { if (!u) fail(401, 'Please sign in.'); if (!roles.includes(u.role)) fail(403, 'Your role is not allowed to do this.'); };
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };

async function api(req, p, m, body, user) {
  let r;
  if (m === 'POST' && p === '/api/login') {
    const u = db.users.find(x => x.email === body.email && x.password_hash === hash(body.password || ''));
    if (!u) fail(401, 'Email or password is incorrect.');
    const token = crypto.randomUUID(); tokens.set(token, u); const f = db.faculty.find(x => x.user_id === u.id);
    return [200, { token, user: { id: u.id, name: u.name, email: u.email, role: u.role, faculty_id: f ? f.id : null } }];
  }
  need(user, 'admin', 'dept_head', 'faculty');
  if (m === 'GET' && p === '/api/rooms') return [200, db.rooms];
  if (m === 'POST' && p === '/api/rooms') { need(user, 'admin');
    const { name, capacity, room_type } = body; if (!name || !(capacity > 0) || !['lecture', 'computer_lab', 'science_lab'].includes(room_type)) fail(400, 'Room needs a name, a capacity above 0, and a valid type.');
    const room = { id: nid(), name, capacity: +capacity, room_type }; db.rooms.push(room); return [201, room]; }
  if (m === 'DELETE' && (r = p.match(/^\/api\/rooms\/(\d+)$/))) { need(user, 'admin'); const id = +r[1];
    if (db.slots.some(s => s.room_id === id)) fail(409, 'This room has scheduled classes. Move them first.');
    db.rooms = db.rooms.filter(x => x.id !== id); return [200, { deleted: id }]; }
  if (m === 'GET' && p === '/api/sections') return [200, db.sections.map(s => ({ ...s, ...by(db.subjects, s.subject_id), id: s.id, teacher: by(db.users, by(db.faculty, s.faculty_id).user_id).name }))];
  if (m === 'GET' && p === '/api/availability') { need(user, 'faculty'); return [200, db.availability.filter(b => b.faculty_id === user.faculty_id).map(b => ({ ...b, start: hh(b.start), end: hh(b.end) }))]; }
  if (m === 'PUT' && p === '/api/availability') { need(user, 'faculty');
    const blocks = (body.blocks || []).map(b => ({ faculty_id: user.faculty_id, day: b.day, start: toH(b.start), end: toH(b.end), rank: +b.rank || 1 }));
    if (blocks.some(b => !DAYS.includes(b.day) || !(b.start < b.end))) fail(400, 'Each block needs a weekday and an end time after the start time.');
    db.availability = db.availability.filter(b => b.faculty_id !== user.faculty_id).concat(blocks); return [200, { saved: blocks.length }]; }
  if (m === 'GET' && p === '/api/schedule') return [200, db.slots.filter(s => user.role !== 'faculty' || s.faculty_id === user.faculty_id).map(view)];
  if (m === 'POST' && p === '/api/schedule/generate') { need(user, 'admin', 'dept_head'); const unplaced = generate(user);
    return [200, { placed: db.slots.length, locked_kept: db.slots.filter(s => s.is_locked).length, unplaced }]; }
  if (m === 'PATCH' && (r = p.match(/^\/api\/schedule\/(\d+)$/))) { need(user, 'admin', 'dept_head');
    const slot = by(db.slots, +r[1]); if (!slot) fail(404, 'Slot not found.');
    const next = { ...slot, day: body.day ?? slot.day, start: body.start_time ? toH(body.start_time) : slot.start, room_id: body.room_id ? +body.room_id : slot.room_id };
    const moved = next.day !== slot.day || next.start !== slot.start || next.room_id !== slot.room_id;
    if (slot.is_locked && moved) fail(409, 'This slot is locked. Unlock it before moving it.');
    if (moved) { const errs = check(next, slot.id); if (errs.length) fail(409, 'Change not saved.', errs); Object.assign(slot, next); }
    if (typeof body.is_locked === 'boolean') slot.is_locked = body.is_locked;
    audit(user, 'update', slot); return [200, view(slot)]; }
  if (m === 'GET' && p === '/api/conflicts') { need(user, 'admin', 'dept_head');
    return [200, db.slots.flatMap(s => check(s, s.id).map(msg => ({ slot_id: s.id, message: msg })))]; }
  if (m === 'GET' && p === '/api/audit') { need(user, 'admin'); return [200, db.audit.slice(-50)]; }
  if (m === 'GET' && p === '/api/schedule/export') { const rows = db.slots.filter(s => user.role !== 'faculty' || s.faculty_id === user.faculty_id).map(view);
    return [200, 'Day,Start,End,Subject,Section,Teacher,Room\n' + rows.map(v => [v.day, v.start_time, v.end_time, v.subject, v.section_name, v.teacher, v.room].join(',')).join('\n'), 'text/csv'];
  }
  fail(404, 'No such endpoint.');
}

// ---- Static files: HTML, CSS and JS are served from /public (and the dashboard prototype from /prototypes) ----
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
function serveStatic(p, res) {
  let rel;
  try { rel = decodeURIComponent(p); } catch { return send(res, 400, 'Bad request', 'text/plain'); }
  if (rel === '/') rel = '/index.html';
  const root = rel.startsWith('/prototypes/') ? __dirname : path.join(__dirname, 'public');
  const file = path.normalize(path.join(root, rel));
  const allowed = root === __dirname ? path.join(__dirname, 'prototypes') + path.sep : root + path.sep;
  if (!file.startsWith(allowed)) return send(res, 403, 'Forbidden', 'text/plain'); // blocks ../ path traversal
  fs.readFile(file, (e, d) => e ? send(res, 404, 'Not found', 'text/plain') : send(res, 200, d, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'));
}

http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (!p.startsWith('/api/')) return serveStatic(p, res);
  let raw = ''; req.on('data', c => raw += c);
  req.on('end', async () => {
    try {
      const user = tokens.get((req.headers.authorization || '').replace('Bearer ', ''));
      const [code, out, type] = await api(req, p, req.method, raw ? JSON.parse(raw) : {}, user);
      send(res, code, out, type);
    } catch (e) { send(res, e.code || 500, { error: e.msg || 'Server error.', details: e.details }); if (!e.code) console.error(e); }
  });
}).listen(PORT, () => console.log(`CSS running at http://localhost:${PORT}`));
