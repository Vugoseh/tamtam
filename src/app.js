/* TAMTAM: a calm routine companion. Everything is stored on this device (localStorage + IndexedDB for photos). */
(() => {
'use strict';

/* ---------- helpers ---------- */
const KEY = 'tamtam-v1';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const longDay = (k) => parseKey(k).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = (k) => parseKey(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const dayDiff = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const usd = (n) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: (n % 1) ? 2 : 0, maximumFractionDigits: 2 });
const num = (v) => { const n = parseFloat(String(v).replace(/[^0-9.]/g, '')); return isFinite(n) ? n : 0; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const today = () => dkey();
// Reads a form's fields. Older phones' browsers have FormData without .get(), so read the fields ourselves.
const formData = (form) => ({ get: (name) => { const el = form.elements[name]; return el == null ? null : (el.type === 'checkbox' ? (el.checked ? 'on' : null) : el.value); } });

const I = {
  plus: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  tick: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7.5l2.5 2.5L11 4.5"/></svg>',
  gear: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  moon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  edit: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16Z"/></svg>',
  arrow: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  x: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

/* ---------- state ---------- */
const fresh = () => ({
  v: 1, name: '', started: false, lastBackup: '',
  verse: { ref: 'Psalm 139:16', text: 'In your book were written… the days that were formed for me.' },
  morning: [
    { id: 'm1', label: 'Morning prayer', sub: 'About 10 minutes' },
    { id: 'm2', label: 'Bible reading', sub: '' },
    { id: 'm3', label: 'Worship', sub: 'One song' },
    { id: 'm4', label: 'Journal', sub: 'A line or two' }
  ],
  eveningTime: '20:30',
  checks: {}, tasks: [], reflections: {},
  plan: null, journal: [],
  people: [], requests: [],
  lessons: [], groups: [],
  goals: [], log: [],
  money: { tx: [], funds: [], tithePct: 10, cats: ['Rent', 'Food', 'Transport', 'Art supplies', 'Church', 'Other'] },
  ideas: [], art: []
});
let S = load();
const ui = { prayerTab: 'People', mOff: 0, weekAll: false };

function load() {
  const base = fresh();
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object') return { ...base, ...d, money: { ...base.money, ...(d.money || {}) } };
  } catch (e) { /* first run or storage unavailable */ }
  return base;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save on this phone. Is storage full?'); }
}
function logAdd(src, text, date = today()) {
  if (S.log.some((l) => l.src === src)) return;
  S.log.push({ id: uid(), src, text, date });
}
function logDel(src) { S.log = S.log.filter((l) => l.src !== src); }

/* ---------- photo storage (IndexedDB) ---------- */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('tamtam', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = (mode, fn) => open().then((db) => new Promise((res, rej) => {
    const t = db.transaction('photos', mode);
    const req = fn(t.objectStore('photos'));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  }));
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    put: (k, v) => run('readwrite', (s) => s.put(v, k)),
    del: (k) => run('readwrite', (s) => s.delete(k)),
    clear: () => run('readwrite', (s) => s.clear())
  };
})();
const urls = {};
async function photoURL(id) {
  if (urls[id]) return urls[id];
  try { const b = await idb.get(id); if (b) return (urls[id] = URL.createObjectURL(b)); } catch (e) { /* ignore */ }
  return '';
}
async function resizeImage(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(src); }
}
const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

/* ---------- small UI pieces ---------- */
const view = $('#view'), tabs = $('#tabs'), sheet = $('#sheet'), sheetBg = $('#sheetBg');
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
const check = (on, label, sub, act, id, round) =>
  `<button type="button" class="check${on ? ' on' : ''}" data-act="${act}" data-id="${esc(id)}" aria-pressed="${on}"><span class="box${round ? ' round' : ''}">${I.tick}</span><span><span class="label">${esc(label)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span></button>`;
const bar = (pct) => `<div class="bar"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>`;
const meNav = (sel) => `<div class="head"><h1>Me</h1><a class="icon-btn" href="#settings" aria-label="Settings">${I.gear}</a></div>
  <nav class="seg" aria-label="Me sections">${[['goals', 'Goals'], ['money', 'Money'], ['art', 'Art']].map(([h, l]) => `<a href="#${h}"${h === sel ? ' class="sel" aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;

function openSheet(html) {
  sheet.innerHTML = '<div class="grab"></div>' + html;
  sheet.hidden = false; sheetBg.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  sheet.hidden = true; sheetBg.hidden = true; sheet.innerHTML = '';
  document.body.style.overflow = '';
}
sheetBg.addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

function field(x, i) {
  const n = 'f' + i, v = x.value == null ? '' : x.value;
  if (x.type === 'textarea') return `<label class="field"><span>${esc(x.label)}</span><textarea name="${n}" placeholder="${esc(x.placeholder || '')}">${esc(v)}</textarea></label>`;
  if (x.type === 'select') return `<label class="field"><span>${esc(x.label)}</span><select name="${n}">${x.options.map(([ov, ol]) => `<option value="${esc(ov)}"${String(ov) === String(v) ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</select></label>`;
  if (x.type === 'checkbox') return `<label class="field inline"><input type="checkbox" name="${n}"${v ? ' checked' : ''} style="width:24px;height:24px"><span>${esc(x.label)}</span></label>`;
  const extra = x.type === 'number' ? ' inputmode="decimal" step="any" min="0"' : '';
  return `<label class="field"><span>${esc(x.label)}</span><input name="${n}" type="${x.type || 'text'}" value="${esc(v)}" placeholder="${esc(x.placeholder || '')}"${extra}></label>`;
}
function openForm(o) {
  openSheet(`<h2 id="sheetTitle">${esc(o.title)}</h2>${o.intro ? `<p class="muted">${esc(o.intro)}</p>` : ''}
    <form id="sheetForm" class="list" novalidate>${o.fields.map(field).join('')}
    <div class="actions">${o.onDelete ? '<button type="button" class="btn danger" id="sfDel">Delete</button>' : ''}<button type="button" class="btn ghost" id="sfCancel">Cancel</button><button class="btn">${esc(o.submit || 'Save')}</button></div></form>`);
  const form = $('#sheetForm');
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = {};
    o.fields.forEach((x, i) => { const el = form.elements['f' + i]; v[x.k] = x.type === 'checkbox' ? el.checked : el.value.trim(); });
    const miss = o.fields.find((x) => x.required && !v[x.k]);
    if (miss) { toast(`Please fill in “${miss.label}”`); return; }
    closeSheet(); o.onSave(v); save(); render();
    if (o.done) toast(o.done);
  };
  $('#sfCancel').onclick = closeSheet;
  if (o.onDelete) {
    const d = $('#sfDel');
    d.onclick = () => {
      if (d.dataset.sure) { closeSheet(); o.onDelete(); save(); render(); toast('Deleted'); }
      else { d.dataset.sure = '1'; d.textContent = 'Tap again to delete'; }
    };
  }
}
function confirmSheet(title, text, yes, fn) {
  openSheet(`<h2 id="sheetTitle">${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn ghost" id="cNo">Cancel</button><button class="btn" id="cYes">${esc(yes)}</button></div>`);
  $('#cNo').onclick = closeSheet;
  $('#cYes').onclick = () => { closeSheet(); fn(); };
}

/* ---------- derived data ---------- */
function upcomingBirthdays(within) {
  const t = today(), y = new Date().getFullYear();
  return S.people.filter((p) => /^\d\d-\d\d$/.test(p.bday || '')).map((p) => {
    let k = `${y}-${p.bday}`; if (k < t) k = `${y + 1}-${p.bday}`;
    return { p, k, d: dayDiff(t, k) };
  }).filter((x) => x.d <= within).sort((a, b) => a.d - b.d);
}
const whenLabel = (d) => d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`;
function planInfo() {
  const p = S.plan; if (!p) return null;
  const doneN = p.items.filter((_, i) => p.done[i]).length;
  const next = p.items.findIndex((_, i) => !p.done[i]);
  const readToday = Object.values(p.done).includes(today());
  return { p, doneN, next, readToday, total: p.items.length };
}
function weekKeys() {
  const d = new Date(); const off = (d.getDay() + 6) % 7;
  const mon = dkey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - off));
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}
const monthKey = (off) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (mk) => parseKey(mk + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
function monthSums(mk) {
  const s = { in: 0, out: 0, give: 0, save: 0 };
  S.money.tx.filter((t) => t.date.startsWith(mk)).forEach((t) => { s[t.kind] = (s[t.kind] || 0) + Number(t.amount); });
  return s;
}
const fundSaved = (id) => S.money.tx.filter((t) => t.kind === 'save' && t.fund === id).reduce((a, t) => a + Number(t.amount), 0);
const lessonWhen = (l) => l.when ? new Date(l.when).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No date yet';

/* ---------- pages ---------- */
const P = {};

P.welcome = () => {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return `<div class="welcome">
    <svg class="cup" viewBox="0 0 200 250" aria-hidden="true"><path d="M38 22L162 22L150 222Q149 234 136 234L64 234Q51 234 50 222Z" fill="#fff" stroke="#b2346f" stroke-opacity=".5" stroke-width="4"/><path d="M44 110q28-12 56 0t56 0L150 222Q149 234 136 234L64 234Q51 234 50 222Z" fill="#f4a6c4"/><path d="M47 160q26-10 53 0t53 0L150 222Q149 234 136 234L64 234Q51 234 50 222Z" fill="#c3a6ec" opacity=".7"/><path d="M58 40L63 200" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".8"/><circle cx="125" cy="70" r="7" fill="#f7b8d2"/><circle cx="110" cy="85" r="4" fill="#c3a6ec"/></svg>
    <h1>Welcome to TAMTAM</h1>
    <p class="muted" style="max-width:340px">A calm place for your routine, your time with God, your ministry, your goals, your money and your art. Everything stays on your phone.</p>
    <form data-form="welcome" class="list" style="width:100%;max-width:340px">
      <label class="field"><span>What should TAMTAM call you? (optional)</span><input name="name" autocomplete="given-name" placeholder="Your first name"></label>
      <button class="btn wide">Let’s begin</button>
    </form>
    ${ios && !standalone ? '<p class="hint" style="max-width:340px">Tip: tap the Share button in Safari, then <b>Add to Home Screen</b>. TAMTAM will open like a normal app and work offline.</p>' : ''}
  </div>`;
};

P.today = () => {
  const t = today(), h = new Date().getHours();
  const hello = (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + (S.name ? `, ${esc(S.name)}` : '');
  const ch = S.checks[t] || {};
  const doneN = S.morning.filter((m) => ch[m.id]).length;
  const pi = planInfo();
  const tasks = S.tasks.filter((x) => (x.date <= t && !x.done) || x.doneOn === t).sort((a, b) => (a.done - b.done) || a.date.localeCompare(b.date));
  const bdays = upcomingBirthdays(7);
  const nextLesson = S.lessons.filter((l) => l.when && l.when.slice(0, 10) >= t && dayDiff(t, l.when.slice(0, 10)) <= 7).sort((a, b) => a.when.localeCompare(b.when))[0];
  const refl = S.reflections[t];
  const hasData = S.journal.length + S.tasks.length + S.people.length + S.money.tx.length > 5;
  const backupOld = hasData && (!S.lastBackup || dayDiff(S.lastBackup, t) > 30);
  return `
  <div class="head"><div><div class="kicker">${esc(longDay(t))}</div><h1>${hello}</h1></div>
    <a class="icon-btn" href="#settings" aria-label="Settings">${I.gear}</a></div>
  <div class="card dark"><div class="small" style="font-weight:800;color:var(--pink)">${esc(S.verse.ref)}</div><p class="verse">“${esc(S.verse.text)}”</p></div>
  <section class="card">
    <div class="between"><h2>Morning with God</h2><span class="accent">${doneN} of ${S.morning.length}</span></div>
    ${bar(S.morning.length ? doneN / S.morning.length * 100 : 0)}
    ${S.morning.map((m) => {
      let sub = m.sub;
      if (/bible|reading/i.test(m.label) && pi && pi.next >= 0) sub = `${pi.p.items[pi.next]} · day ${pi.doneN + 1} of ${pi.total}`;
      return check(!!ch[m.id], m.label, sub, 'routine', m.id);
    }).join('')}
    ${doneN === S.morning.length && S.morning.length ? '<p class="muted">Beautiful. Your morning time is done.</p>' : ''}
  </section>
  <section class="card">
    <div class="between"><h2>Today, just these</h2></div>
    ${tasks.map((x) => `<div class="row">${check(x.done, x.text, x.date < t && !x.done ? 'From ' + shortDay(x.date) : '', 'task', x.id, true)}<button class="link-btn" data-act="taskEdit" data-id="${x.id}" aria-label="Edit ${esc(x.text)}">${I.edit}</button></div>`).join('')}
    <form data-form="task" class="row"><label class="field" style="flex:1"><span class="sr" hidden>New task</span><input name="text" placeholder="Add something for today" aria-label="Add something for today"></label><button class="icon-btn" aria-label="Add">${I.plus}</button></form>
  </section>
  ${bdays.length || nextLesson ? `<section class="card"><h2>Coming up</h2>
    ${bdays.map((b) => `<div class="row"><span class="dot" style="background:var(--berry)"></span><span>${esc(b.p.name)}’s birthday <span class="muted">· ${whenLabel(b.d)}</span></span></div>`).join('')}
    ${nextLesson ? `<a class="row" href="#ministry"><span class="dot"></span><span style="color:var(--ink)">${esc(nextLesson.title)} <span class="muted">· ${esc(lessonWhen(nextLesson))}</span></span></a>` : ''}
  </section>` : ''}
  <button class="card lilac" data-act="reflect" style="border:0;text-align:left;cursor:pointer;flex-direction:row;align-items:center;gap:14px">
    ${I.moon}<span><b style="display:block">Evening reflection · ${esc(fmtTime(S.eveningTime))}</b><span>${refl ? esc(refl.length > 90 ? refl.slice(0, 90) + '…' : refl) : 'What meaningful things did you do today?'}</span></span>
  </button>
  ${backupOld ? `<a class="hint" href="#settings">It’s been a while since your last backup. Tap here to save one.</a>` : ''}`;
};
function fmtTime(hm) { const [H, M] = (hm || '20:30').split(':').map(Number); const d = new Date(); d.setHours(H, M); return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }

const PLANS = {
  john: ['John in 21 days', 'John', 1, 21],
  mark: ['Mark in 16 days', 'Mark', 1, 16],
  psalms: ['Psalms 1–30', 'Psalm', 1, 30],
  proverbs: ['Proverbs in 31 days', 'Proverbs', 1, 31],
  phil: ['Philippians in 4 days', 'Philippians', 1, 4]
};
function makePlan(name, book, from, to, per) {
  const items = [];
  for (let c = from; c <= to; c += per) { const e = Math.min(to, c + per - 1); items.push(e > c ? `${book} ${c}–${e}` : `${book} ${c}`); }
  return { id: uid(), name, items, done: {}, started: today() };
}

P.word = () => {
  const pi = planInfo();
  let plan;
  if (!pi) {
    plan = `<section class="card"><h2>Choose a reading plan</h2><p class="muted">One reading a day. Pick one to start, or build your own.</p>
      <div class="list">${Object.entries(PLANS).map(([k, v]) => `<button class="item" data-act="planStart" data-id="${k}" style="background:var(--tint)"><b style="flex:1">${esc(v[0])}</b>${I.arrow}</button>`).join('')}
      <button class="btn ghost" data-act="planCustom">Build my own plan</button></div></section>`;
  } else {
    const { p, doneN, next, total, readToday } = pi;
    const finished = next < 0;
    plan = `<section class="card">
      <div class="between"><h2>${esc(p.name)}</h2><span class="accent">${finished ? 'Finished!' : `Day ${doneN + 1} of ${total}`}</span></div>
      <div class="grid30" aria-label="${doneN} of ${total} readings done">${p.items.map((_, i) => `<span class="${p.done[i] ? 'r' : ''}${i === next ? ' now' : ''}"></span>`).join('')}</div>
      ${finished ? `<p>You read the whole plan. Well done!</p><button class="btn" data-act="planNew">Start a new plan</button>` : `
      <div class="row" style="background:var(--bg);border-radius:16px;padding:10px 12px">
        <div style="flex:1"><div class="muted" style="font-weight:700">${readToday ? 'Next reading' : 'Today’s reading'}</div><div style="font-family:Fraunces,Georgia,serif;font-size:20px;font-weight:700">${esc(p.items[next])}</div></div>
        <button class="btn" data-act="planRead">Mark read</button></div>`}
      <div class="between">${doneN ? '<button class="link-btn" data-act="planUndo">Undo last</button>' : '<span></span>'}<button class="link-btn" data-act="planNew">Change plan</button></div>
    </section>`;
  }
  const notes = [...S.journal].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return `<div><div class="kicker">Reading, notes &amp; study</div><h1>The Word</h1></div>
  ${plan}
  <div class="between"><h2>Journal</h2><button class="btn ghost" data-act="noteNew">${I.plus} New note</button></div>
  ${notes.length ? `<div class="list">${notes.map((n) => `<button class="item" data-act="noteEdit" data-id="${n.id}" style="flex-direction:column;align-items:stretch;gap:4px">
      <span class="between small" style="font-weight:700;color:var(--soft)"><span>${esc(shortDay(n.date))}${n.lesson ? ' · for teaching' : ''}</span><span style="color:var(--lilac-ink)">${esc(n.ref)}</span></span>
      <span style="white-space:pre-line">${esc(n.text.length > 220 ? n.text.slice(0, 220) + '…' : n.text)}</span></button>`).join('')}</div>`
    : '<div class="empty">Your notes from the Word will live here.<button class="btn" data-act="noteNew">Write the first one</button></div>'}`;
};

P.prayer = () => {
  const y = String(new Date().getFullYear());
  const answered = S.requests.filter((r) => r.answered).sort((a, b) => b.answered.localeCompare(a.answered));
  const yearN = answered.filter((r) => r.answered.startsWith(y)).length;
  const bd = upcomingBirthdays(30);
  const who = (id) => (S.people.find((p) => p.id === id) || {}).name || 'Me';
  const tab = ui.prayerTab;
  let list = '';
  if (tab === 'People') {
    list = S.people.length ? S.people.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p, i) => {
      const open = S.requests.filter((r) => r.person === p.id && !r.answered);
      const subs = [p.rel, open.length ? plural(open.length, 'request') : '', p.bday ? 'Birthday ' + shortDay('2000-' + p.bday) : ''].filter(Boolean).join(' · ');
      return `<button class="item" data-act="personEdit" data-id="${p.id}"><span class="avatar${i % 2 ? ' l' : ''}">${esc(p.name.slice(0, 1).toUpperCase())}</span><span style="flex:1"><span class="label">${esc(p.name)}</span><span class="sub">${esc(subs)}</span></span></button>`;
    }).join('') : '<div class="empty">Add the people you pray for. Their birthdays will show on your Today screen.<button class="btn" data-act="personNew">Add a person</button></div>';
  } else {
    const rs = tab === 'Requests' ? S.requests.filter((r) => !r.answered).sort((a, b) => b.date.localeCompare(a.date)) : answered;
    list = rs.length ? rs.map((r, i) => `<button class="item" data-act="reqOpen" data-id="${r.id}"><span class="avatar${i % 2 ? ' l' : ''}">${r.answered ? '✓' : esc(who(r.person).slice(0, 1))}</span><span style="flex:1"><span class="label">${esc(r.text)}</span><span class="sub">${esc(who(r.person))} · ${r.answered ? 'answered ' + esc(shortDay(r.answered)) : 'since ' + esc(shortDay(r.date))}</span></span></button>`).join('')
      : `<div class="empty">${tab === 'Requests' ? 'No open requests right now.' : 'Answered prayers will be kept here, so you can remember His faithfulness.'}${tab === 'Requests' ? '<button class="btn" data-act="reqNew">Add a request</button>' : ''}</div>`;
  }
  return `<div class="head"><div><div class="kicker">People I carry to God</div><h1>Prayer</h1></div>
    <button class="icon-btn" data-act="${tab === 'People' ? 'personNew' : 'reqNew'}" aria-label="${tab === 'People' ? 'Add a person' : 'Add a request'}">${I.plus}</button></div>
  <div class="card dark" style="flex-direction:row;align-items:center;gap:16px"><div class="big">${yearN}</div><div>${yearN === 1 ? 'prayer' : 'prayers'} answered this year.${answered[0] ? `<br><span class="muted">Last: “${esc(answered[0].text)}”</span>` : ''}</div></div>
  ${bd.length ? `<section class="list"><h2 style="font-size:18px">Birthdays coming up</h2><div class="chips">${bd.map((b) => `<div class="chip"><b>${esc(b.p.name)}</b><div class="small accent">${whenLabel(b.d)}</div></div>`).join('')}</div></section>` : ''}
  <div class="seg" role="tablist">${['People', 'Requests', 'Answered'].map((x) => `<button role="tab" aria-selected="${x === tab}" class="${x === tab ? 'sel' : ''}" data-act="prayerTab" data-id="${x}">${x}</button>`).join('')}</div>
  <div class="list">${list}</div>`;
};

P.ministry = () => {
  const t = today();
  const sorted = S.lessons.slice().sort((a, b) => (a.when || '9').localeCompare(b.when || '9'));
  const upcoming = sorted.filter((l) => !l.when || l.when.slice(0, 10) >= t);
  const past = sorted.filter((l) => l.when && l.when.slice(0, 10) < t).reverse();
  const ideas = S.journal.filter((n) => n.lesson).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const card = (l) => {
    const ready = l.parts.filter((p) => p.ready).length, mins = l.parts.reduce((a, p) => a + (Number(p.min) || 0), 0);
    return `<section class="card">
      <div class="between small" style="font-weight:800"><span style="color:var(--berry)">${esc(l.group || l.kind)}</span><span class="muted">${esc(lessonWhen(l))}</span></div>
      <h2 style="font-size:24px">${esc(l.title)}</h2>
      ${l.passage ? `<div style="font-weight:700;color:var(--lilac-ink)">${esc(l.passage)}</div>` : ''}
      ${l.truth ? `<div class="hint" style="color:var(--ink)"><b>Key truth:</b> ${esc(l.truth)}</div>` : ''}
      ${l.parts.length ? `<div class="nostrike">${l.parts.map((p, i) => `<div class="between" style="border-bottom:1px solid var(--tint)">${check(p.ready, p.label, '', 'partToggle', l.id + '|' + i, true)}<span class="muted" style="white-space:nowrap">${p.min ? esc(p.min) + ' min' : ''}</span></div>`).join('')}</div>
      <div class="between muted"><span>${ready} of ${l.parts.length} parts ready</span><b>${mins ? mins + ' min total' : ''}</b></div>` : ''}
      ${l.notes ? `<p class="muted" style="white-space:pre-line">${esc(l.notes)}</p>` : ''}
      <button class="link-btn" data-act="lessonEdit" data-id="${l.id}" style="align-self:flex-start">Edit</button>
    </section>`;
  };
  return `<div class="head"><div><div class="kicker">Teaching God’s word</div><h1>Ministry</h1></div>
    <button class="icon-btn" data-act="lessonNew" aria-label="Plan a lesson or meeting">${I.plus}</button></div>
  ${upcoming.length ? upcoming.map(card).join('') : '<div class="empty">Plan your next Bible study, youth lesson or choir rehearsal here.<button class="btn" data-act="lessonNew">Plan a lesson or meeting</button></div>'}
  ${ideas.length ? `<section class="card lilac"><h3>Teaching ideas from your journal</h3>${ideas.map((n) => `<div><b>${esc(n.ref || shortDay(n.date))}</b> · ${esc(n.text.length > 90 ? n.text.slice(0, 90) + '…' : n.text)}</div>`).join('')}</section>` : ''}
  <div class="between"><h2>Groups</h2><button class="btn ghost" data-act="groupNew">${I.plus} New group</button></div>
  ${S.groups.length ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${S.groups.map((g) => `<button class="card dark" data-act="groupOpen" data-id="${g.id}" style="border:0;text-align:left;cursor:pointer;gap:2px"><b>${esc(g.name)}</b><span class="small" style="color:var(--pink)">${plural(g.members.length, 'person')}</span></button>`).join('')}</div>`
    : '<p class="muted">Keep your youth group, choir and others here, and message people on WhatsApp in one tap.</p>'}
  ${past.length ? `<details class="card"><summary style="cursor:pointer;font-weight:800;min-height:28px">Past lessons &amp; meetings (${past.length})</summary><div class="list" style="margin-top:8px">${past.map((l) => `<button class="item" data-act="lessonEdit" data-id="${l.id}" style="background:var(--bg)"><span style="flex:1"><span class="label">${esc(l.title)}</span><span class="sub">${esc(lessonWhen(l))}</span></span></button>`).join('')}</div></details>` : ''}`;
};

P.goals = () => {
  const wk = weekKeys();
  const entries = S.log.filter((l) => l.date >= wk[0] && l.date <= wk[6]).sort((a, b) => b.date.localeCompare(a.date));
  const counts = wk.map((k) => entries.filter((e) => e.date === k).length);
  const max = Math.max(3, ...counts);
  const shown = ui.weekAll ? entries : entries.slice(0, 6);
  return `${meNav('goals')}
  <section class="card dark">
    <div class="between"><h2>My week</h2><span class="accent" style="color:var(--pink)">${plural(entries.length, 'meaningful thing')}</span></div>
    <div class="week">${wk.map((k, i) => `<div><i class="${counts[i] ? 'f' : ''}" style="height:${counts[i] ? Math.round(counts[i] / max * 46) + 4 : 4}px"></i><b>${'MTWTFSS'[i]}</b></div>`).join('')}</div>
    ${entries.length ? `<ul style="margin:0;padding-left:18px">${shown.map((e) => `<li>${esc(e.text)}</li>`).join('')}</ul>${entries.length > 6 ? `<button class="link-btn" data-act="weekAll" style="color:var(--pink);align-self:flex-start">${ui.weekAll ? 'Show less' : `Show all ${entries.length}`}</button>` : ''}`
      : '<p class="muted">As you tick things off this week, they will gather here.</p>'}
    <button class="link-btn" data-act="logNew" style="color:var(--pink);align-self:flex-start">+ Add something by hand</button>
  </section>
  <div class="between"><h2>Big goals, small steps</h2><button class="btn ghost" data-act="goalNew">${I.plus} New</button></div>
  ${S.goals.length ? `<div class="list">${S.goals.map((g) => {
    const d = g.steps.filter((s) => s.done).length, n = g.steps.length, next = g.steps.find((s) => !s.done);
    const pct = n ? Math.round(d / n * 100) : 0;
    return `<button class="item" data-act="goalOpen" data-id="${g.id}" style="flex-direction:column;align-items:stretch;gap:6px"><span class="between"><b>${esc(g.title)}</b><span class="accent">${pct}%</span></span>${bar(pct)}<span class="muted">${next ? 'Next step: ' + esc(next.text) : n ? 'All steps done!' : 'Add your first step'}</span></button>`;
  }).join('')}</div>` : '<div class="empty">Write a big goal and break it into small steps.<button class="btn" data-act="goalNew">Add a goal</button></div>'}`;
};

P.money = () => {
  const mk = monthKey(ui.mOff), s = monthSums(mk);
  const left = s.in - s.out - s.give - s.save;
  const tx = S.money.tx.filter((t) => t.date.startsWith(mk)).sort((a, b) => b.date.localeCompare(a.date));
  const cats = {}; tx.filter((t) => t.kind === 'out').forEach((t) => { cats[t.cat || 'Other'] = (cats[t.cat || 'Other'] || 0) + Number(t.amount); });
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const cmax = Math.max(1, ...catRows.map((c) => c[1]));
  const colors = ['#b2346f', '#e0789f', '#f4a6c4', '#c3a6ec', '#a98ad9', '#ddc9f3'];
  const suggested = s.in * S.money.tithePct / 100;
  const kindLabel = { in: 'Money in', out: 'Spent', give: 'Tithe & offering', save: 'Saved' };
  return `${meNav('money')}
  <div class="between"><button class="icon-btn" style="background:var(--card);color:var(--berry)" data-act="mPrev" aria-label="Previous month">${I.left}</button><h2>${esc(monthName(mk))}</h2><button class="icon-btn" style="background:var(--card);color:var(--berry)${ui.mOff >= 0 ? ';opacity:.3' : ''}" data-act="mNext" aria-label="Next month"${ui.mOff >= 0 ? ' disabled' : ''}>${I.right}</button></div>
  <section class="card dark">
    <div class="between"><span class="muted">Left to spend</span></div>
    <div class="big">${left < 0 ? '−' : ''}${usd(Math.abs(left))}</div>
    <div class="stats"><div>In<b>${usd(s.in)}</b></div><div>Spent<b>${usd(s.out)}</b></div><div>Given<b>${usd(s.give)}</b></div><div>Saved<b>${usd(s.save)}</b></div></div>
  </section>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
    <div class="card" style="gap:6px"><div class="muted" style="font-weight:800">Tithes &amp; offerings</div><b>${usd(s.give)} <span class="muted">of ${usd(suggested)}</span></b>${bar(suggested ? s.give / suggested * 100 : 0)}<span class="small muted">${S.money.tithePct}% of money in</span></div>
    ${S.money.funds.map((f) => { const sv = fundSaved(f.id); return `<button class="card" data-act="fundEdit" data-id="${f.id}" style="gap:6px;border:0;text-align:left;cursor:pointer"><div class="muted" style="font-weight:800">${esc(f.name)}</div><b>${usd(sv)} <span class="muted">of ${usd(f.target)}</span></b>${bar(f.target ? sv / f.target * 100 : 0)}</button>`; }).join('')}
    <button class="add-tile" style="min-height:110px" data-act="fundNew">${I.plus}Savings goal</button>
  </div>
  ${catRows.length ? `<section class="card"><h2 style="font-size:18px">Where it went</h2>${catRows.map(([c, v], i) => `<div class="spend"><span style="font-weight:700">${esc(c)}</span><span class="bar" style="height:10px"><span style="width:${Math.round(v / cmax * 100)}%;background:${colors[i % colors.length]}"></span></span><b>${usd(v)}</b></div>`).join('')}</section>` : ''}
  <button class="btn wide" data-act="txNew">${I.plus} Add money in or out</button>
  ${tx.length ? `<section class="list"><h2 style="font-size:18px">This month</h2>${tx.map((t) => `<button class="item" data-act="txEdit" data-id="${t.id}"><span style="flex:1"><span class="label">${esc(t.note || (t.kind === 'out' ? t.cat : kindLabel[t.kind]))}</span><span class="sub">${esc(shortDay(t.date))} · ${esc(kindLabel[t.kind])}${t.kind === 'out' && t.note ? ' · ' + esc(t.cat) : ''}</span></span><b style="white-space:nowrap;color:${t.kind === 'in' ? 'var(--lilac-ink)' : 'var(--ink)'}">${t.kind === 'in' ? '+' : '−'}${usd(t.amount)}</b></button>`).join('')}</section>`
    : '<p class="muted">Nothing added for this month yet.</p>'}`;
};

P.art = () => `${meNav('art')}
  <div class="card" style="flex-direction:row;align-items:center"><div style="flex:1"><b>My gallery · ${plural(S.art.length, 'piece')}</b><div class="muted">Tap a piece to share it or rename it</div></div></div>
  <div class="gallery">
    ${S.art.slice().reverse().map((a) => `<figure data-act="artOpen" data-id="${a.id}" role="button" tabindex="0"><img data-photo="${a.id}" alt="${esc(a.title)}"><figcaption>${esc(a.title)}</figcaption></figure>`).join('')}
    <label class="add-tile">${I.plus}Add a photo<input type="file" accept="image/*" data-change="artAdd" hidden></label>
  </div>
  <section class="card lilac"><h3>Dream: teach an art class</h3>
    ${S.ideas.map((x) => `<div class="between"><span>${esc(x.text)}</span><button class="link-btn" data-act="ideaDel" data-id="${x.id}" aria-label="Remove idea" style="color:var(--lilac-ink)">${I.x}</button></div>`).join('')}
    <form data-form="idea" class="row"><input name="text" placeholder="Add an idea" aria-label="Add an idea" style="flex:1;font-size:16px;border:2px solid var(--line);background:var(--card);border-radius:14px;padding:10px 12px"><button class="icon-btn" aria-label="Add idea">${I.plus}</button></form>
  </section>`;

P.settings = () => `
  <div class="head"><div><div class="kicker">Make it yours</div><h1>Settings</h1></div><a class="btn ghost" href="#today">Done</a></div>
  <section class="card"><h2>You</h2>
    <form data-form="profile" class="list">
      <label class="field"><span>Your first name</span><input name="name" value="${esc(S.name)}"></label>
      <label class="field"><span>Your verse (reference)</span><input name="ref" value="${esc(S.verse.ref)}"></label>
      <label class="field"><span>Your verse (words)</span><textarea name="text">${esc(S.verse.text)}</textarea></label>
      <label class="field"><span>Evening reflection time</span><input type="time" name="eve" value="${esc(S.eveningTime)}"></label>
      <label class="field"><span>Tithe (% of money in)</span><input name="tithe" inputmode="decimal" value="${esc(S.money.tithePct)}"></label>
      <button class="btn">Save</button>
    </form>
  </section>
  <section class="card"><h2>Morning routine</h2><p class="muted">These show on your Today screen each morning.</p>
    ${S.morning.map((m, i) => `<div class="between"><span><span class="label">${esc(m.label)}</span><span class="sub">${esc(m.sub)}</span></span><span class="row" style="gap:0">
      <button class="link-btn" data-act="mUp" data-id="${i}" aria-label="Move up"${i ? '' : ' disabled style="opacity:.3"'}>↑</button>
      <button class="link-btn" data-act="mEdit" data-id="${m.id}" aria-label="Edit">${I.edit}</button></span></div>`).join('')}
    <button class="btn ghost" data-act="mNew">${I.plus} Add a routine step</button>
  </section>
  <section class="card"><h2>Backup</h2>
    <p class="muted">Everything is kept only on this phone. Save a backup now and then (to Files, iCloud Drive or email), so nothing is lost if you change phones.${S.lastBackup ? ` Last backup: ${esc(shortDay(S.lastBackup))}.` : ' No backup yet.'}</p>
    <button class="btn" data-act="backup">Save a backup</button>
    <label class="btn ghost">Restore from a backup<input type="file" accept="application/json,.json" data-change="restore" hidden></label>
  </section>
  <section class="card"><h2>About</h2>
    <p class="muted">TAMTAM keeps your data private: no account, no ads, no tracking, and it works without internet. It never sends you notifications.</p>
    <button class="btn danger" data-act="wipe">Erase everything and start fresh</button>
  </section>`;

/* ---------- actions (taps) ---------- */
const A = {};
A.routine = ({ id }) => {
  const t = today(); const ch = S.checks[t] = S.checks[t] || {};
  ch[id] = !ch[id];
  const all = S.morning.length && S.morning.every((m) => ch[m.id]);
  if (all) { logAdd('morning:' + t, 'Morning time with God'); toast('Morning time done. God bless your day!'); } else logDel('morning:' + t);
  save(); render();
};
A.task = ({ id }) => {
  const x = S.tasks.find((k) => k.id === id); if (!x) return;
  x.done = !x.done; x.doneOn = x.done ? today() : '';
  if (x.done) logAdd('task:' + id, x.text); else logDel('task:' + id);
  save(); render();
};
A.taskEdit = ({ id }) => {
  const x = S.tasks.find((k) => k.id === id); if (!x) return;
  openForm({ title: 'Edit', fields: [{ k: 'text', label: 'What', value: x.text, required: true }, { k: 'date', label: 'Day', type: 'date', value: x.date }],
    onSave: (v) => { x.text = v.text; x.date = v.date || today(); },
    onDelete: () => { S.tasks = S.tasks.filter((k) => k.id !== id); logDel('task:' + id); } });
};
A.reflect = () => {
  const t = today();
  openForm({ title: 'Evening reflection', intro: 'What meaningful things did you do today? Anything to thank God for?',
    fields: [{ k: 'text', label: 'Today', type: 'textarea', value: S.reflections[t] || '' }],
    onSave: (v) => { if (v.text) { S.reflections[t] = v.text; logAdd('reflect:' + t, 'Evening reflection'); } else { delete S.reflections[t]; logDel('reflect:' + t); } },
    done: 'Saved. Rest well.' });
};
A.planStart = ({ id }) => { const p = PLANS[id]; S.plan = makePlan(p[0], p[1], p[2], p[3], 1); save(); render(); toast('Plan started'); };
A.planCustom = () => openForm({ title: 'Build my own plan', fields: [
  { k: 'book', label: 'Book of the Bible', placeholder: 'e.g. Romans', required: true },
  { k: 'from', label: 'From chapter', type: 'number', value: '1' },
  { k: 'to', label: 'To chapter', type: 'number', placeholder: 'e.g. 16', required: true },
  { k: 'per', label: 'Chapters per day', type: 'number', value: '1' }],
  onSave: (v) => {
    const from = Math.max(1, Math.round(num(v.from)) || 1), to = Math.max(from, Math.round(num(v.to))), per = Math.max(1, Math.round(num(v.per)) || 1);
    const days = Math.ceil((to - from + 1) / per);
    S.plan = makePlan(`${v.book} in ${days} day${days === 1 ? '' : 's'}`, v.book, from, to, per);
  }, submit: 'Start plan', done: 'Plan started' });
A.planNew = () => confirmSheet('Start a different plan?', 'Your progress on this plan will be cleared. Your journal notes stay.', 'Choose a new plan', () => { S.plan = null; save(); render(); });
A.planRead = () => {
  const pi = planInfo(); if (!pi || pi.next < 0) return;
  pi.p.done[pi.next] = today(); logAdd('read:' + pi.p.id + ':' + pi.next, 'Read ' + pi.p.items[pi.next]);
  save(); render(); toast(planInfo().next < 0 ? 'Plan finished. Well done!' : 'Marked as read');
};
A.planUndo = () => {
  const p = S.plan; if (!p) return;
  const last = Math.max(...Object.keys(p.done).map(Number));
  if (last >= 0) { delete p.done[last]; logDel('read:' + p.id + ':' + last); save(); render(); }
};
function lastReading() {
  const pi = planInfo(); if (!pi) return '';
  const idx = Object.keys(pi.p.done).map(Number).filter((i) => pi.p.done[i] === today());
  if (idx.length) return pi.p.items[Math.max(...idx)];
  return pi.next >= 0 ? pi.p.items[pi.next] : '';
}
const noteForm = (n) => openForm({ title: n ? 'Journal note' : 'New journal note', fields: [
  { k: 'ref', label: 'Scripture', value: n ? n.ref : lastReading(), placeholder: 'e.g. John 15:5' },
  { k: 'text', label: 'Note', type: 'textarea', value: n ? n.text : '', required: true },
  { k: 'date', label: 'Date', type: 'date', value: n ? n.date : today() },
  { k: 'lesson', label: 'Use this for teaching (shows in Ministry)', type: 'checkbox', value: n ? n.lesson : false }],
  onSave: (v) => {
    if (n) Object.assign(n, v, { date: v.date || n.date });
    else { const id = uid(); S.journal.push({ id, ...v, date: v.date || today() }); logAdd('note:' + id, 'Journal: ' + (v.ref || 'a note'), v.date || today()); }
  },
  onDelete: n ? () => { S.journal = S.journal.filter((k) => k !== n); logDel('note:' + n.id); } : null });
A.noteNew = () => noteForm(null);
A.noteEdit = ({ id }) => noteForm(S.journal.find((n) => n.id === id));
A.prayerTab = ({ id }) => { ui.prayerTab = id; render(); };
const personForm = (p) => openForm({ title: p ? p.name : 'Add a person', fields: [
  { k: 'name', label: 'Name', value: p ? p.name : '', required: true },
  { k: 'rel', label: 'Who they are (optional)', value: p ? p.rel : '', placeholder: 'e.g. Sister, friend, youth group' },
  { k: 'bday', label: 'Birthday (any year, optional)', type: 'date', value: p && p.bday ? '2000-' + p.bday : '' }],
  onSave: (v) => { const bday = v.bday ? v.bday.slice(5) : ''; if (p) Object.assign(p, v, { bday }); else S.people.push({ id: uid(), ...v, bday }); },
  onDelete: p ? () => { S.people = S.people.filter((k) => k !== p); S.requests.forEach((r) => { if (r.person === p.id) r.person = ''; }); } : null });
A.personNew = () => personForm(null);
A.personEdit = ({ id }) => {
  const p = S.people.find((k) => k.id === id); if (!p) return;
  const open = S.requests.filter((r) => r.person === id && !r.answered);
  openSheet(`<h2 id="sheetTitle">${esc(p.name)}</h2>${p.rel ? `<p class="muted">${esc(p.rel)}</p>` : ''}
    <div class="list">${open.map((r) => `<div class="item" style="background:var(--card)"><span style="flex:1">${esc(r.text)}</span><button class="btn ghost" data-act="reqAnswer" data-id="${r.id}">Answered</button></div>`).join('') || '<p class="muted">No open requests for them.</p>'}</div>
    <div class="actions"><button class="btn ghost" data-act="personEdit2" data-id="${id}">Edit</button><button class="btn" data-act="reqNew" data-id="${id}">Add a request</button></div>`);
};
A.personEdit2 = ({ id }) => personForm(S.people.find((k) => k.id === id));
const reqForm = (r, personId) => openForm({ title: r ? 'Prayer request' : 'Add a request', fields: [
  { k: 'text', label: 'Request', value: r ? r.text : '', required: true },
  { k: 'person', label: 'For', type: 'select', value: r ? r.person : (personId || ''), options: [['', 'Me'], ...S.people.map((p) => [p.id, p.name])] },
  { k: 'date', label: 'Since', type: 'date', value: r ? r.date : today() }],
  onSave: (v) => { if (r) Object.assign(r, v, { date: v.date || r.date }); else S.requests.push({ id: uid(), ...v, date: v.date || today(), answered: '' }); },
  onDelete: r ? () => { S.requests = S.requests.filter((k) => k !== r); logDel('ans:' + r.id); } : null });
A.reqNew = ({ id }) => reqForm(null, id);
A.reqOpen = ({ id }) => {
  const r = S.requests.find((k) => k.id === id); if (!r) return;
  openSheet(`<h2 id="sheetTitle">${esc(r.text)}</h2><p class="muted">${r.answered ? 'Answered ' + esc(shortDay(r.answered)) : 'Praying since ' + esc(shortDay(r.date))}</p>
    <div class="actions"><button class="btn ghost" data-act="reqEdit" data-id="${id}">Edit</button>${r.answered ? `<button class="btn ghost" data-act="reqUnanswer" data-id="${id}">Not answered yet</button>` : `<button class="btn" data-act="reqAnswer" data-id="${id}">God answered!</button>`}</div>`);
};
A.reqEdit = ({ id }) => reqForm(S.requests.find((k) => k.id === id));
A.reqAnswer = ({ id }) => {
  const r = S.requests.find((k) => k.id === id); if (!r) return;
  r.answered = today(); logAdd('ans:' + id, 'Prayer answered: ' + r.text);
  closeSheet(); save(); render(); toast('Praise God!');
};
A.reqUnanswer = ({ id }) => { const r = S.requests.find((k) => k.id === id); if (r) { r.answered = ''; logDel('ans:' + id); } closeSheet(); save(); render(); };
const OUTLINE = 'Welcome & prayer - 5\nRead the passage together - 10\nExplain the passage - 15\nDiscuss - 15\nClose in prayer - 5';
function parseParts(text, old) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.*?)[\s\-–:(]+(\d+)\s*(min[a-z]*)?\)?$/i);
    const label = m ? m[1].trim() : l, min = m ? Number(m[2]) : 0;
    const prev = (old || []).find((p) => p.label === label);
    return { label, min, ready: prev ? prev.ready : false };
  });
}
const lessonForm = (l) => openForm({ title: l ? 'Edit lesson or meeting' : 'Plan a lesson or meeting', fields: [
  { k: 'title', label: 'Title', value: l ? l.title : '', placeholder: 'e.g. The True Vine', required: true },
  { k: 'group', label: 'For', value: l ? l.group : '', placeholder: 'e.g. Youth Bible study, Choir rehearsal' },
  { k: 'when', label: 'Day and time', type: 'datetime-local', value: l ? l.when : '' },
  { k: 'passage', label: 'Bible passage', value: l ? l.passage : '', placeholder: 'e.g. John 15:1–11' },
  { k: 'truth', label: 'Key truth', type: 'textarea', value: l ? l.truth : '', placeholder: 'The one thing they should remember' },
  { k: 'outline', label: 'Outline (one part per line, minutes at the end)', type: 'textarea', value: l ? l.parts.map((p) => p.min ? `${p.label} - ${p.min}` : p.label).join('\n') : OUTLINE },
  { k: 'notes', label: 'Notes, songs, things to bring', type: 'textarea', value: l ? l.notes : '' }],
  onSave: (v) => {
    const parts = parseParts(v.outline, l && l.parts); delete v.outline;
    if (l) Object.assign(l, v, { parts }); else S.lessons.push({ id: uid(), ...v, parts });
  },
  onDelete: l ? () => { S.lessons = S.lessons.filter((k) => k !== l); logDel('lesson:' + l.id); } : null });
A.lessonNew = () => lessonForm(null);
A.lessonEdit = ({ id }) => lessonForm(S.lessons.find((k) => k.id === id));
A.partToggle = ({ id }) => {
  const [lid, i] = id.split('|'); const l = S.lessons.find((k) => k.id === lid); if (!l) return;
  l.parts[i].ready = !l.parts[i].ready;
  if (l.parts.every((p) => p.ready)) { logAdd('lesson:' + lid, 'Prepared “' + l.title + '”'); toast('Lesson ready. God bless your teaching!'); } else logDel('lesson:' + lid);
  save(); render();
};
A.groupNew = () => openForm({ title: 'New group', fields: [{ k: 'name', label: 'Group name', placeholder: 'e.g. Youth group, Choir', required: true }],
  onSave: (v) => S.groups.push({ id: uid(), name: v.name, members: [] }) });
A.groupOpen = ({ id }) => {
  const g = S.groups.find((k) => k.id === id); if (!g) return;
  const wa = (ph) => 'https://wa.me/' + String(ph).replace(/[^0-9]/g, '');
  openSheet(`<h2 id="sheetTitle">${esc(g.name)}</h2>
    <div class="list">${g.members.map((m) => `<div class="item" style="background:var(--card);cursor:default"><span style="flex:1"><span class="label">${esc(m.name)}</span><span class="sub">${esc(m.phone)}</span></span>
      ${m.phone ? `<a class="btn ghost" href="${esc(wa(m.phone))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<button class="link-btn" data-act="memberDel" data-id="${g.id}|${m.id}" aria-label="Remove ${esc(m.name)}">${I.x}</button></div>`).join('') || '<p class="muted">No one in this group yet.</p>'}</div>
    <form id="memberForm" class="list"><label class="field"><span>Name</span><input name="name" required></label><label class="field"><span>WhatsApp number with country code (optional)</span><input name="phone" type="tel" placeholder="+1 555 123 4567"></label><button class="btn">Add to group</button></form>
    <div class="actions"><button class="btn ghost" data-act="groupRename" data-id="${g.id}">Rename or delete group</button></div>`);
  $('#memberForm').onsubmit = (e) => {
    e.preventDefault(); const f = formData(e.target); const name = String(f.get('name')).trim();
    if (!name) return toast('Please add a name');
    g.members.push({ id: uid(), name, phone: String(f.get('phone')).trim() }); save(); render(); A.groupOpen({ id });
  };
};
A.memberDel = ({ id }) => { const [gid, mid] = id.split('|'); const g = S.groups.find((k) => k.id === gid); if (!g) return; g.members = g.members.filter((m) => m.id !== mid); save(); render(); A.groupOpen({ id: gid }); };
A.groupRename = ({ id }) => { const g = S.groups.find((k) => k.id === id); openForm({ title: 'Group', fields: [{ k: 'name', label: 'Group name', value: g.name, required: true }], onSave: (v) => { g.name = v.name; }, onDelete: () => { S.groups = S.groups.filter((k) => k !== g); } }); };
A.weekAll = () => { ui.weekAll = !ui.weekAll; render(); };
A.logNew = () => openForm({ title: 'Something meaningful', fields: [{ k: 'text', label: 'What did you do?', required: true }, { k: 'date', label: 'Day', type: 'date', value: today() }],
  onSave: (v) => S.log.push({ id: uid(), src: 'hand:' + uid(), text: v.text, date: v.date || today() }), done: 'Added to your week' });
A.goalNew = () => openForm({ title: 'New goal', fields: [
  { k: 'title', label: 'Big goal', placeholder: 'e.g. Save $1,200 for emergencies', required: true },
  { k: 'steps', label: 'Small steps (one per line)', type: 'textarea', placeholder: 'Open a savings account\nSave $50 every Friday' }],
  onSave: (v) => S.goals.push({ id: uid(), title: v.title, steps: v.steps.split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ id: uid(), text, done: false })) }) });
A.goalOpen = ({ id }) => {
  const g = S.goals.find((k) => k.id === id); if (!g) return;
  openSheet(`<h2 id="sheetTitle">${esc(g.title)}</h2>
    <div>${g.steps.map((s) => check(s.done, s.text, '', 'stepToggle', g.id + '|' + s.id, true)).join('') || '<p class="muted">No steps yet.</p>'}</div>
    <form id="stepForm" class="row"><input name="text" placeholder="Add a small step" aria-label="Add a small step" style="flex:1;font-size:16px;border:2px solid var(--line);background:var(--card);border-radius:14px;padding:10px 12px"><button class="icon-btn" aria-label="Add step">${I.plus}</button></form>
    <div class="actions"><button class="btn ghost" data-act="goalEdit" data-id="${g.id}">Edit goal</button><button class="btn" data-act="closeSheet">Done</button></div>`);
  $('#stepForm').onsubmit = (e) => { e.preventDefault(); const t = String(formData(e.target).get('text')).trim(); if (!t) return; g.steps.push({ id: uid(), text: t, done: false }); save(); render(); A.goalOpen({ id }); };
};
A.stepToggle = ({ id }) => {
  const [gid, sid] = id.split('|'); const g = S.goals.find((k) => k.id === gid); const s = g && g.steps.find((k) => k.id === sid); if (!s) return;
  s.done = !s.done; if (s.done) logAdd('step:' + sid, s.text); else logDel('step:' + sid);
  save(); render(); A.goalOpen({ id: gid });
};
A.goalEdit = ({ id }) => {
  const g = S.goals.find((k) => k.id === id);
  openForm({ title: 'Edit goal', fields: [{ k: 'title', label: 'Big goal', value: g.title, required: true }, { k: 'steps', label: 'Steps (one per line)', type: 'textarea', value: g.steps.map((s) => s.text).join('\n') }],
    onSave: (v) => { g.title = v.title; g.steps = v.steps.split('\n').map((s) => s.trim()).filter(Boolean).map((text) => g.steps.find((s) => s.text === text) || { id: uid(), text, done: false }); },
    onDelete: () => { S.goals = S.goals.filter((k) => k !== g); } });
};
A.closeSheet = () => closeSheet();
A.mPrev = () => { ui.mOff--; render(); };
A.mNext = () => { if (ui.mOff < 0) { ui.mOff++; render(); } };
const txForm = (t) => openForm({ title: t ? 'Edit' : 'Add money in or out', fields: [
  { k: 'kind', label: 'Type', type: 'select', value: t ? t.kind : 'out', options: [['out', 'I spent money'], ['in', 'Money came in'], ['give', 'Tithe or offering'], ['save', 'I saved money']] },
  { k: 'amount', label: 'Amount ($)', type: 'number', value: t ? t.amount : '', required: true },
  { k: 'cat', label: 'Category (for spending)', type: 'select', value: t ? t.cat : 'Food', options: S.money.cats.map((c) => [c, c]) },
  { k: 'fund', label: 'Savings goal (for saving)', type: 'select', value: t ? t.fund : '', options: [['', 'General savings'], ...S.money.funds.map((f) => [f.id, f.name])] },
  { k: 'note', label: 'Note (optional)', value: t ? t.note : '', placeholder: 'e.g. Groceries, Salary' },
  { k: 'date', label: 'Date', type: 'date', value: t ? t.date : today() }],
  onSave: (v) => {
    const amount = num(v.amount); if (!amount) { toast('Please enter an amount'); return; }
    const rec = { ...v, amount, date: v.date || today() };
    if (t) Object.assign(t, rec);
    else {
      const id = uid(); S.money.tx.push({ id, ...rec });
      if (rec.kind === 'save') logAdd('tx:' + id, `Saved ${usd(amount)}${rec.fund ? ' for ' + ((S.money.funds.find((f) => f.id === rec.fund) || {}).name || '') : ''}`, rec.date);
      if (rec.kind === 'give') logAdd('tx:' + id, `Gave ${usd(amount)} in tithe/offering`, rec.date);
    }
  },
  onDelete: t ? () => { S.money.tx = S.money.tx.filter((k) => k !== t); logDel('tx:' + t.id); } : null });
A.txNew = () => txForm(null);
A.txEdit = ({ id }) => txForm(S.money.tx.find((k) => k.id === id));
const fundForm = (f) => openForm({ title: f ? f.name : 'New savings goal', fields: [{ k: 'name', label: 'Name', value: f ? f.name : '', placeholder: 'e.g. Emergency fund', required: true }, { k: 'target', label: 'Target ($)', type: 'number', value: f ? f.target : '', required: true }],
  onSave: (v) => { const rec = { name: v.name, target: num(v.target) }; if (f) Object.assign(f, rec); else S.money.funds.push({ id: uid(), ...rec }); },
  onDelete: f ? () => { S.money.funds = S.money.funds.filter((k) => k !== f); } : null });
A.fundNew = () => fundForm(null);
A.fundEdit = ({ id }) => fundForm(S.money.funds.find((k) => k.id === id));
A.artOpen = async ({ id }) => {
  const a = S.art.find((k) => k.id === id); if (!a) return;
  const src = await photoURL(id);
  openSheet(`<img class="photo-full" src="${esc(src)}" alt="${esc(a.title)}"><h2 id="sheetTitle">${esc(a.title)}</h2>
    <div class="actions"><button class="btn ghost" data-act="artEdit" data-id="${id}">Rename or delete</button><button class="btn" data-act="artShare" data-id="${id}">Share</button></div>`);
};
A.artShare = async ({ id }) => {
  const a = S.art.find((k) => k.id === id); const b = await idb.get(id); if (!b) return;
  const file = new File([b], (a.title || 'art').replace(/[^\w -]/g, '') + '.jpg', { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: a.title }); } catch (e) { /* cancelled */ } }
  else toast('Sharing isn’t available here. Open TAMTAM from your Home Screen on your iPhone.');
};
A.artEdit = ({ id }) => {
  const a = S.art.find((k) => k.id === id);
  openForm({ title: 'Your piece', fields: [{ k: 'title', label: 'Title', value: a.title, required: true }], onSave: (v) => { a.title = v.title; },
    onDelete: () => { S.art = S.art.filter((k) => k !== a); idb.del(id).catch(() => {}); logDel('art:' + id); } });
};
A.ideaDel = ({ id }) => { S.ideas = S.ideas.filter((k) => k.id !== id); save(); render(); };
const routineForm = (m) => openForm({ title: m ? 'Routine step' : 'Add a routine step', fields: [{ k: 'label', label: 'Step', value: m ? m.label : '', placeholder: 'e.g. Read a devotional', required: true }, { k: 'sub', label: 'Small note (optional)', value: m ? m.sub : '', placeholder: 'e.g. 5 minutes' }],
  onSave: (v) => { if (m) Object.assign(m, v); else S.morning.push({ id: uid(), ...v }); },
  onDelete: m ? () => { S.morning = S.morning.filter((k) => k !== m); } : null });
A.mNew = () => routineForm(null);
A.mEdit = ({ id }) => routineForm(S.morning.find((k) => k.id === id));
A.mUp = ({ id }) => { const i = Number(id); if (i > 0) { const m = S.morning; [m[i - 1], m[i]] = [m[i], m[i - 1]]; save(); render(); } };
A.backup = async () => {
  const photos = {};
  for (const a of S.art) { try { const b = await idb.get(a.id); if (b) photos[a.id] = await blobToDataURL(b); } catch (e) { /* skip */ } }
  const name = `tamtam-backup-${today()}.json`;
  const file = new File([JSON.stringify({ app: 'tamtam', v: 1, saved: new Date().toISOString(), state: S, photos })], name, { type: 'application/json' });
  const done = () => { S.lastBackup = today(); save(); render(); toast('Backup saved'); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'TAMTAM backup' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); done();
};
A.wipe = () => confirmSheet('Erase everything?', 'This deletes all your notes, prayers, plans, money and photos from this phone. It cannot be undone. Save a backup first if you might want them later.', 'Erase everything', async () => {
  S = fresh(); save(); try { await idb.clear(); } catch (e) { /* ignore */ } location.hash = '#today'; render();
});

/* ---------- forms and file inputs ---------- */
const F = {};
F.welcome = (f) => { S.name = String(f.get('name') || '').trim(); S.started = true; save(); location.hash = '#today'; render(); };
F.task = (f, el) => { const text = String(f.get('text')).trim(); if (!text) return; S.tasks.push({ id: uid(), text, date: today(), done: false, doneOn: '' }); save(); render(); const i = view.querySelector('form[data-form="task"] input'); if (i) i.focus(); };
F.idea = (f) => { const text = String(f.get('text')).trim(); if (!text) return; S.ideas.push({ id: uid(), text }); save(); render(); };
F.profile = (f) => {
  S.name = String(f.get('name')).trim();
  S.verse = { ref: String(f.get('ref')).trim(), text: String(f.get('text')).trim() };
  S.eveningTime = String(f.get('eve')) || '20:30';
  const p = num(f.get('tithe')); S.money.tithePct = p > 0 && p <= 100 ? p : 10;
  save(); render(); toast('Saved');
};
const C = {};
C.artAdd = async (el) => {
  const file = el.files && el.files[0]; el.value = ''; if (!file) return;
  toast('Adding your piece…');
  try {
    const blob = await resizeImage(file); const id = uid();
    await idb.put(id, blob);
    S.art.push({ id, title: 'Untitled', date: today() }); logAdd('art:' + id, 'Added a new piece to my gallery');
    save(); render(); A.artEdit({ id });
  } catch (e) { toast('Sorry, that photo could not be added.'); }
};
C.restore = async (el) => {
  const file = el.files && el.files[0]; el.value = ''; if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { toast('That file is not a TAMTAM backup.'); return; }
  if (!data || data.app !== 'tamtam' || !data.state) { toast('That file is not a TAMTAM backup.'); return; }
  const when = data.saved ? new Date(data.saved).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'an earlier day';
  confirmSheet('Restore this backup?', `It was saved on ${when}. Everything on this phone now will be replaced by it.`, 'Restore', async () => {
    const base = fresh(); S = { ...base, ...data.state, money: { ...base.money, ...(data.state.money || {}) } };
    try { await idb.clear(); for (const [id, url] of Object.entries(data.photos || {})) { await idb.put(id, await (await fetch(url)).blob()); } } catch (e) { /* photos optional */ }
    Object.keys(urls).forEach((k) => delete urls[k]);
    save(); location.hash = '#today'; render(); toast('Backup restored');
  });
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const f = A[el.dataset.act]; if (!f) return;
  e.preventDefault(); f(el.dataset, el);
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('figure[data-act]')) { e.preventDefault(); A[e.target.dataset.act](e.target.dataset); }
});
document.addEventListener('submit', (e) => {
  const f = F[e.target.dataset.form]; if (!f) return;
  e.preventDefault(); f(formData(e.target), e.target);
});
document.addEventListener('change', (e) => { const f = C[e.target.dataset.change]; if (f) f(e.target); });

/* ---------- render + start ---------- */
function render() {
  if (!S.started) { tabs.hidden = true; view.innerHTML = P.welcome(); return; }
  tabs.hidden = false;
  const r = location.hash.slice(1) || 'today';
  const page = P[r] && r !== 'welcome' ? r : 'today';
  view.innerHTML = P[page]();
  const tab = ['goals', 'money', 'art', 'settings'].includes(page) ? 'me' : page;
  tabs.querySelectorAll('a').forEach((a) => { const on = a.dataset.tab === tab; a.classList.toggle('sel', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (page === 'art') view.querySelectorAll('img[data-photo]').forEach(async (img) => { img.src = await photoURL(img.dataset.photo); });
}
let lastRoute = location.hash;
window.addEventListener('hashchange', () => { closeSheet(); render(); if (location.hash !== lastRoute) window.scrollTo(0, 0); lastRoute = location.hash; });
// Re-render when the day changes while the app stays open.
let lastDay = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); render(); } });

render();
if (window.ttReady) window.ttReady();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
