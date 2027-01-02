import { CATEGORIES, KINDS, WEEKDAYS, WEEKS, byTime, copyPlan, describe, due, emptyDays, hhmm, onlyNew, today, weekdayOf } from './schedule.js';
import { photosFor } from './photos.js';
import * as store from './store.js';

const $ = q => document.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clean = s => s.trim().replace(/\s+/g, ' ');
const inLocation = id => store.reminders().filter(r => r.location_id === id);
const fixed = r => store.locked() || r.protected;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const options = (list, now) => list.map(([v, t]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const ICONS = {
  back: 'M20 12H4M10 6l-6 6 6 6', next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14',
  list: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 14l3 3 5-6', layers: 'M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  date: 'M4 5h16v15H4zM4 9.5h16M8.5 3v4M15.5 3v4M9 14.5l2 2 4-4', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  pin: 'M12 21c5-6 7-8.5 7-11.5a7 7 0 0 0-14 0C5 12.5 7 15 12 21M12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
};
const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
// The shackle moves with CSS when data-locked changes
const LOCK = `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="steel" x2="1" y2="1"><stop stop-color="#e3eef6"/><stop offset=".45" stop-color="#6f8798"/><stop offset="1" stop-color="#2c4356"/></linearGradient></defs>
<path class="shackle" pathLength="100" d="M15.5 24v-7a8.5 8.5 0 0 1 17 0v7"/><rect x="9" y="22" width="30" height="21" rx="5" fill="url(#steel)" stroke="#0df0ff" stroke-width="1.6"/><path d="M24 28a3 3 0 0 1 1.7 5.5L26.5 38h-5l.8-4.5A3 3 0 0 1 24 28" fill="#01101f" stroke="#0df0ff"/></svg>`;
const bar = (title, href, label) => `<header><a class="back" href="${href}" aria-label="${esc(label)}">${icon('back')}</a>${title}</header>`;

// ---------- Screens ----------
let ahead = 0; // days after today, set by the arrows
let showDone = false; // the Completed list is open
let hold = 0; // a ticked row stays in place until this time, so the next tap cannot hit a row that moved
const viewed = () => new Date(Date.parse(today()) + ahead * 864e5).toISOString().slice(0, 10);
const dateText = day => new Date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
// Between midnight and 07:00 the list is still the one of the day before
const nightNote = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) !== today() ? '<p class="note">Night shift. New list at 07:00.</p>' : '';
const photo = name => `style="--photo:url(img/${name}.webp)"`;
const percent = (done, all) => Math.round(done / all * 100);

function home() {
  const ticks = store.ticks(), day = today(), first = store.locations()[0], photos = photosFor(store.locations());
  const cards = store.locations().map(l => {
    const list = inLocation(l.id).filter(r => due(r, day)), done = list.filter(r => ticks.has(r.id)).length, p = percent(done, list.length);
    return `<li><a id="l-${l.id}" class="card" ${photo(photos.get(l.id).card)} href="#${l.id}"><b>${esc(l.name)}</b>${list.length
      ? `<span>${done} / ${list.length} Done</span><span class="meter"><i><i style="width:${p}%"></i></i>${p}%</span>` : '<span>No task today</span>'}</a></li>`;
  }).join('');
  return `${bar('<p>Routine Checklist</p>', '../TermXmaster/#open', 'Main Menu')}
<div class="hero main-hero" ${photo('home')}>${icon('list')}<div><h1>Routine Checklist</h1><p>Operations · Maintenance · Compliance</p></div></div>
<div class="days main-days"><p class="pill">${icon('date')}${dateText(day)}</p>${store.loaded() ? `<button id="lock" data-do="lock">${LOCK}</button>` : ''}</div>${nightNote()}
${store.loaded() ? `<ul class="cards">${cards}${store.locked() ? '' : `<li><button id="new-l" class="card add" data-do="location">${icon('plus')}<b>Add Location</b></button></li>`}</ul>` : ''}
<nav><a href="#" aria-current="page">${icon('list')}Checklist</a>${first ? `<a id="template" href="#${first.id}/edit">${icon('layers')}Template</a>` : ''}</nav>`;
}

function checklist(l) {
  const day = viewed(), ticks = ahead ? new Set() : store.ticks(), list = inLocation(l.id).filter(r => due(r, day)).sort(byTime);
  const done = list.filter(r => ticks.has(r.id)).length, p = percent(done, list.length);
  const rows = on => `<ul class="lines">${list.filter(r => ticks.has(r.id) === on).map(r => `<li><label class="task" data-task="${r.id}"><input id="t-${r.id}" type="checkbox" data-tick="${r.id}" ${on ? 'checked' : ''} ${ahead ? 'disabled' : ''}><b>${esc(r.name)}</b><small>${
    [hhmm(r), CATEGORIES[r.category]].filter(Boolean).join(' · ')}</small></label></li>`).join('')}</ul>`;
  return `${bar('<p>Routine Checklist</p>', '#', 'Locations')}
<div class="hero" ${photo(photosFor(store.locations()).get(l.id).top)}>${icon('pin')}<div><h1>${esc(l.name)}</h1><p>Daily Routine Checklist</p></div></div>
<div class="days"><button id="prev" data-do="day" data-by="-1" aria-label="Previous day" ${ahead ? '' : 'disabled'}>${icon('prev')}</button><p class="pill">${dateText(day)}</p><button id="next" data-do="day" data-by="1" aria-label="Next day">${icon('next')}</button></div>
${ahead ? '<p class="note">Coming day. Tasks can be ticked from 07:00 on that day.</p>' : nightNote()}
${list.length ? `<p class="meter sum"><i><i style="width:${p}%"></i></i><span><b>${done} / ${list.length}</b> done · ${list.length - done} pending</span></p>${done < list.length ? rows(false) : ''}${
      done ? `<details id="done" ${showDone ? 'open' : ''}><summary id="done-s">${icon('next')}Completed (${done})</summary>${rows(true)}</details>` : ''}`
    : `<p class="empty">No task for ${WEEKDAYS[weekdayOf(day) - 1]}.${store.locked() ? '' : ' Tap + to add one.'}</p>`}
<a id="edit" class="text" href="#${l.id}/edit">${store.locked() ? 'View' : 'Edit'} schedule</a>
${store.locked() ? '' : `<button id="fab" data-do="add" data-day="${weekdayOf(day)}" aria-label="Add reminder">${icon('plus')}</button>`}`;
}

const reminderRow = r => `<li><button id="r-${r.id}" class="line ${r.active ? '' : 'off'}" data-do="edit" data-id="${r.id}"><span><b>${esc(r.name)}</b><small>${
  [r.category === 'monthly' && describe(r), KINDS[r.kind], hhmm(r), !r.active && 'Inactive', r.protected && 'Protected'].filter(Boolean).join(' · ')}</small></span>${icon('next')}</button></li>`;

function schedule(l, tab, day) {
  const all = inLocation(l.id), mine = all.filter(r => r.category === tab).sort(byTime), empty = emptyDays(all), on = d => mine.filter(r => r.weekday === d);
  const add = d => store.locked() ? '<p class="note">Locked. Unlock on the first page to make changes.</p>' : `<button id="add" class="big" data-do="add" data-category="${tab}" data-day="${d ?? ''}">${icon('plus')}Add Reminder</button>`;
  const lines = rows => rows.length ? `<ul class="lines">${rows.map(reminderRow).join('')}</ul>` : '<p class="empty">No reminder here yet.</p>';
  if (day) return `${bar(`<h1>${WEEKDAYS[day - 1]}</h1>`, `#${l.id}/edit/${tab}`, 'Schedule')}<p class="note">${esc(l.name)} · ${CATEGORIES[tab]}</p>${lines(on(day))}${add(day)}`;
  return `${bar('<h1>Schedule Management</h1>', '#', 'Locations')}
<label class="pin">${icon('pin')}<select id="where" aria-label="Location">${options(store.locations().map(x => [x.id, x.name]), l.id)}</select></label>
<div class="seg">${Object.entries(CATEGORIES).map(([c, t]) => `<a id="tab-${c}" href="#${l.id}/edit/${c}" ${c === tab ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</div>
${tab === 'monthly' ? lines(mine) : `<ul class="lines">${WEEKDAYS.map((d, i) => { const n = on(i + 1).filter(r => r.active).length;
    return `<li><a id="d-${i + 1}" class="line" href="#${l.id}/edit/${tab}/${i + 1}">${icon('date')}<span><b>${d}</b></span><span class="${empty.includes(d) ? 'warn' : ''}">${empty.includes(d) ? 'No task' : plural(n, 'Task')}</span>${icon('next')}</a></li>`; }).join('')}</ul>`}
${tab !== 'monthly' && empty.length ? `<p class="note">${plural(empty.length, 'day')} without a daily or weekly task</p>` : ''}
${add()}
${store.locked() ? '' : `<div class="tools">${store.locations().length > 1 ? `<button id="copy" data-do="copy">${icon('copy')}Copy Schedule</button>` : ''}<button id="rename" data-do="location" data-id="${l.id}">Edit Location</button></div>`}`;
}

const route = () => { const [id, edit, tab, day] = location.hash.slice(1).split('/'); return { l: store.locations().find(l => l.id === id), edit, tab: CATEGORIES[tab] ? tab : 'daily', day: +day }; };
let shown = '', lockShown;
function render() {
  if (Date.now() < hold) return;
  const { l, edit, tab, day } = route(), html = l ? edit ? schedule(l, tab, WEEKDAYS[day - 1] && day) : checklist(l) : home();
  if (html !== shown) {
    const focus = document.activeElement?.id;
    $('#app').innerHTML = shown = html;
    const el = focus && !$('#dialog').open && document.getElementById(focus);
    if (el) (el.closest('details:not([open])')?.firstElementChild ?? el).focus({ preventScroll: true });
  }
  const lock = $('#lock'), now = store.locked();
  if (lock) {
    // A new button starts in the old state, so the shackle is seen moving
    lock.dataset.locked = lockShown ?? now;
    lock.getBoundingClientRect();
    lock.dataset.locked = lockShown = now;
    lock.setAttribute('aria-label', now ? 'Schedule is locked. Unlock' : 'Schedule is unlocked. Lock');
  }
  const n = store.waitingCount(), off = store.problem === 'offline';
  const text = off ? n ? `Offline. ${plural(n, 'change')} will be sent when internet returns.` : store.loaded() ? 'Offline. This is the last list on this phone.' : 'Cannot connect. Check your internet connection.'
    : store.problem || (store.loaded() ? '' : 'Loading…');
  if ($('#status').textContent !== text) $('#status').textContent = text;
}

// ---------- Dialogs ----------
const dialog = $('#dialog');
let submit, press;
function open(title, body, buttons, onSubmit, onPress) {
  dialog.innerHTML = `<form method="dialog" novalidate><header><button type="button" class="back" data-do="close" aria-label="Back">${icon('back')}</button><h2 id="dt">${title}</h2></header>${body}<p class="error" role="alert"></p><div class="buttons"><button type="button" data-do="close">Cancel</button>${buttons}</div></form>`;
  submit = onSubmit;
  press = onPress;
  if (!dialog.open) dialog.showModal();
}
// Keeps the dialog and what was typed when the save fails
async function work(job) {
  const buttons = [...dialog.querySelectorAll('button')], box = dialog.querySelector('.error');
  box.textContent = '';
  buttons.forEach(b => { b.disabled = true; });
  try { const text = await job(); if (text) box.textContent = text; else dialog.close(); }
  catch (e) { console.error(e); box.textContent = store.explain(e); }
  buttons.forEach(b => { b.disabled = false; });
}

// Own question box on top of the dialog. True only when the yes button is pressed.
const box = document.body.appendChild(document.createElement('dialog'));
box.id = 'ask';
box.setAttribute('aria-labelledby', 'ask-t');
const ask = (title, text, yes, look = 'danger') => new Promise(done => {
  box.innerHTML = `<h2 id="ask-t">${esc(title)}</h2><p>${esc(text)}</p><div class="buttons"><button type="button">Cancel</button><button type="button" class="${look}">${yes}</button></div>`;
  const [no, ok] = box.querySelectorAll('button');
  no.onclick = () => box.close();
  ok.onclick = () => box.close('yes');
  box.returnValue = '';
  box.onclose = () => done(box.returnValue === 'yes');
  box.showModal();
});

function locationDialog(l) {
  const id = l?.id ?? crypto.randomUUID(), list = l ? inLocation(id) : [], locked = list.some(r => r.protected);
  open(l ? 'Location' : 'New location', `<label class="field">Name<input name="name" maxlength="40" value="${esc(l?.name)}" autocomplete="off"></label>`,
    `<button class="main">Save</button>${l && !locked ? '<button type="button" class="danger" data-do="delete">Delete location</button>' : ''}`,
    async data => {
      const name = clean(data.get('name'));
      if (!name) return 'Type a name.';
      await store.save('locations', [{ id, name }]);
      if (!l) location.hash = `${id}/edit`;
    },
    async () => {
      if (!await ask(`Delete ${l.name}?`, `${list.length ? `Its ${plural(list.length, 'reminder')} will be deleted too. ` : ''}This is for all operators and cannot be undone.`, 'Delete')) return ' ';
      await store.remove('locations', id);
      location.hash = '';
    });
  dialog.querySelector('input').focus();
}

function reminderDialog(locationId, r, isNew) {
  const ids = {}, idFor = k => ids[k] ??= crypto.randomUUID();
  const choice = (type, name, list, on) => list.map(([v, t]) => `<label class="chip"><input type="${type}" name="${name}" value="${v}" ${on === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
  const by = (v, title, body) => `<div class="box"><label class="radio"><input type="radio" name="by" value="${v}" ${(r.month_week ? 'week' : 'date') === v ? 'checked' : ''}><span>${title}</span></label>${body}</div>`;
  open(isNew ? 'Add Reminder' : 'Edit Reminder', `<label class="field"><span>Task Title <i>*</i></span><input name="name" maxlength="120" value="${esc(r.name)}" placeholder="Task and equipment" autocomplete="off"></label>
<div class="pair"><label class="field">Category<select name="kind">${options(Object.entries(KINDS), r.kind)}</select></label><label class="field">Time (Optional)<input type="time" name="time" value="${hhmm(r)}"></label></div>
<label class="switch"><span>Status</span><input type="checkbox" role="switch" name="active" aria-label="Active" ${r.active ? 'checked' : ''}><span class="state"></span></label>
<fieldset><legend>Schedule Type</legend><div class="seg">${choice('radio', 'category', Object.entries(CATEGORIES), r.category)}</div></fieldset>
<fieldset data-for="week"><legend>${isNew ? 'Days' : 'Day'}</legend>${choice(isNew ? 'checkbox' : 'radio', 'weekday', WEEKDAYS.map((d, i) => [i + 1, d.slice(0, 3)]), r.weekday)}${isNew ? '<button type="button" class="link" data-do="every">Every day</button>' : ''}</fieldset>
<fieldset data-for="month"><legend>Monthly Schedule</legend>
${by('date', 'Specific Date', `<label class="field">Day of Month<select name="month_day">${options(Array.from({ length: 31 }, (_, i) => [i + 1, i < 28 ? i + 1 : `${i + 1} (or last day of the month)`]), r.month_day)}</select></label>`)}
${by('week', 'Week + Day', `<div class="pair"><label class="field">Week<select name="month_week">${options([1, 2, 3, 4, -1].map(w => [w, WEEKS[w]]), r.month_week)}</select></label><label class="field">Day<select name="month_weekday">${options(WEEKDAYS.map((d, i) => [i + 1, d]), r.weekday)}</select></label></div>`)}</fieldset>`,
  `<button class="main">Save</button>${isNew ? '' : '<button type="button" data-do="duplicate">Duplicate</button><button type="button" class="danger" data-do="delete">Delete</button>'}`,
  async data => {
    const name = clean(data.get('name')), category = data.get('category'), monthly = category === 'monthly', byDate = data.get('by') === 'date';
    if (!name) return 'Type a task title.';
    const base = { location_id: locationId, name, category, kind: data.get('kind'), task_time: data.get('time') || null, weekday: null, month_day: null, month_week: null, active: data.has('active') };
    let rows;
    if (monthly) rows = [{ ...base, id: isNew ? idFor('month') : r.id, ...(byDate ? { month_day: +data.get('month_day') } : { month_week: +data.get('month_week'), weekday: +data.get('month_weekday') }) }];
    else rows = data.getAll('weekday').map(d => ({ ...base, id: isNew ? idFor(d) : r.id, weekday: +d }));
    if (!rows.length) return 'Choose a day.';
    const mine = new Set(rows.map(x => x.id));
    rows = onlyNew(store.reminders().filter(x => !mine.has(x.id)), rows);
    if (!rows.length) return 'This reminder is already in the schedule.';
    await store.save('reminders', rows);
  },
  async what => {
    if (what === 'duplicate') { reminderDialog(locationId, r, true); return ' '; }
    return removeReminder(r);
  });
  const sort = e => {
    const f = dialog.querySelector('form'), monthly = f.category.value === 'monthly';
    f.querySelector('[data-for=week]').hidden = monthly;
    f.querySelector('[data-for=month]').hidden = !monthly;
    // Changing a field in a box also chooses that box
    if (e?.target.name === 'month_day') f.by.value = 'date';
    if (/^month_week/.test(e?.target.name)) f.by.value = 'week';
  };
  dialog.querySelector('form').onchange = sort;
  sort();
  if (isNew) dialog.querySelector('input').focus();
}

const which = r => r.category === 'monthly' ? `${describe(r)}.` : `${describe(r)} task only. Other days stay the same.`;
async function removeReminder(r) {
  if (!await ask(`Delete ${r.name}?`, `${which(r)}\nThis is for all operators and cannot be undone.`, 'Delete')) return ' ';
  await store.remove('reminders', r.id);
}

// Opened by holding a task on the list
function taskMenu(id) {
  const r = store.reminders().find(x => x.id === id);
  if (!r || dialog.open) return;
  if (fixed(r)) return protectedDialog(r);
  open(esc(r.name), `<p class="note">${which(r)}</p>`, '<button type="button" class="main" data-do="edit">Edit</button><button type="button" class="danger" data-do="delete">Delete</button>', () => {},
    async what => { if (what === 'delete') return removeReminder(r); reminderDialog(r.location_id, r, false); return ' '; });
}

// Protected reminders can be read and duplicated, not changed. While the schedule is locked they can only be read.
function protectedDialog(r) {
  open(esc(r.name), `<p>${[CATEGORIES[r.category], describe(r), KINDS[r.kind], hhmm(r)].filter(Boolean).join(' · ')}</p><p>${store.locked() ? 'The schedule is locked.' : 'Protected.'} It cannot be changed or deleted here.</p>`, store.locked() ? '' : '<button type="button" data-do="duplicate">Duplicate</button>', () => {},
    async () => { reminderDialog(r.location_id, r, true); return ' '; });
}

function lockDialog() {
  if (!store.locked()) return open('Lock schedule?', '<p>Nobody can add, change or delete reminders and locations until it is unlocked. Tasks can still be ticked.</p><p class="note">The PIN is needed to unlock.</p>',
    '<button class="main">Lock</button>', () => store.setLock(true));
  open('Unlock schedule', '<label class="field">PIN<input type="password" name="pin" inputmode="numeric" maxlength="8" autocomplete="off"></label>', '<button class="main">Unlock</button>',
    data => data.get('pin') ? store.setLock(false, data.get('pin')) : 'Type the PIN.');
  dialog.querySelector('input').focus();
}

function copyDialog(here) {
  const all = store.locations();
  let plans;
  open('Copy Schedule', `<label class="field">Copy From<span class="pin">${icon('pin')}<select name="from">${options(all.map(l => [l.id, l.name]), here.id)}</select></span></label>
<fieldset class="box"><legend>Copy To</legend>${all.map(l => `<label class="to"><input type="checkbox" name="to" value="${l.id}"><span>${esc(l.name)}</span></label>`).join('')}</fieldset>
<label class="field">What<select name="part">${options([['all', 'Everything'], ...WEEKDAYS.map((d, i) => [i + 1, `${d} only`]), ['monthly', 'Monthly only']])}</select></label><p id="plan" role="status"></p>`,
  '<button class="main">Copy Schedule</button>', async () => {
    if (!plans.length) return 'Choose a location to copy to.';
    const rows = plans.flatMap(p => p.add), overlap = plans.filter(p => p.skipped);
    if (!rows.length) return 'Nothing to copy. These reminders are already there.';
    if (overlap.length && !await ask('Some are already there', `${overlap.map(p => `${p.name}: ${plural(p.skipped, 'reminder')}`).join('\n')}\nThese stay as they are.`, `Add the other ${rows.length}`, 'main')) return ' ';
    await store.save('reminders', rows);
  });
  const form = dialog.querySelector('form'), count = () => {
    const from = form.from.value;
    form.querySelectorAll('[name=to]').forEach(x => { x.disabled = x.value === from; if (x.disabled) x.checked = false; });
    plans = [...form.querySelectorAll('[name=to]:checked')].map(x => ({ name: all.find(l => l.id === x.value).name, ...copyPlan(store.reminders(), from, x.value, form.part.value) }));
    $('#plan').innerHTML = plans.map(p => `${esc(p.name)}: ${p.add.length} to add${p.skipped ? `, ${p.skipped} already there` : ''}`).join('<br>');
  };
  form.onchange = count;
  count();
}

// ---------- Events ----------
document.addEventListener('change', e => { const id = e.target.dataset.tick; if (id) { hold = Date.now() + 700; setTimeout(render, 750); store.setTick(id, e.target.checked); }
  if (e.target.id === 'where') location.hash = `${e.target.value}/edit/${route().tab}`; });
let timer, held = false, from; // held: the finger that opened the menu must not also tick the task
const taskAt = e => e.target.closest?.('[data-task]')?.dataset.task;
document.addEventListener('pointerdown', e => {
  held = false; from = e; clearTimeout(timer);
  const id = taskAt(e);
  if (id && !e.button) timer = setTimeout(() => { held = true; taskMenu(id); }, 500);
});
document.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 10) clearTimeout(timer); });
for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, () => clearTimeout(timer));
document.addEventListener('contextmenu', e => { const id = taskAt(e); if (!id) return; e.preventDefault(); clearTimeout(timer); held = e.pointerType === 'touch'; taskMenu(id); });
document.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener('toggle', e => { if (e.target.id === 'done') showDone = e.target.open; }, true);
document.addEventListener('submit', e => { e.preventDefault(); const data = new FormData(e.target); work(() => submit(data)); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const { do: what, id, day, category = 'daily', by } = b.dataset, { l } = route();
  if (what === 'close') return dialog.close();
  if (what === 'every') return dialog.querySelectorAll('[name=weekday]').forEach(x => { x.checked = true; });
  if (dialog.open) return what === 'duplicate' ? press(what) : work(() => press(what));
  if (what === 'day') { ahead = Math.max(0, ahead + +by); hold = 0; return render(); }
  if (what === 'lock') return lockDialog();
  if (what === 'location') return locationDialog(store.locations().find(x => x.id === id));
  if (what === 'copy') return copyDialog(l);
  if (what === 'add') return reminderDialog(l.id, { name: '', active: true, category, kind: 'operation', month_day: 1, weekday: +day }, true);
  const r = store.reminders().find(x => x.id === id);
  return fixed(r) ? protectedDialog(r) : reminderDialog(l.id, r, false);
});
addEventListener('hashchange', () => { if (box.open) box.close(); if (dialog.open) dialog.close(); ahead = hold = 0; showDone = false; render(); scrollTo(0, 0); });
addEventListener('online', () => store.sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); store.sync(); } });
// Brings in the ticks of other phones, and the new list at 07:00
setInterval(() => { if (!document.hidden) { render(); store.sync(); } }, 30000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
store.onChange(render);
render();
store.sync();
