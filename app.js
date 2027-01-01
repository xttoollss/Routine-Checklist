import { CATEGORIES, WEEKDAYS, WEEKS, copyPlan, describe, due, emptyDays, onlyNew, today, weekdayOf } from './schedule.js';
import * as store from './store.js';

const $ = q => document.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clean = s => s.trim().replace(/\s+/g, ' ');
const inLocation = id => store.reminders().filter(r => r.location_id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const options = (list, now) => list.map(([v, t]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${esc(t)}</option>`).join('');

// ---------- Screens ----------
function dateLine() {
  const day = today(), shown = new Date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
  // Between midnight and 07:00 the list is still the one of the day before
  const night = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) !== day;
  return `<p class="date">${shown}${night ? '<small>Night shift. New list at 07:00.</small>' : ''}</p>`;
}

function home() {
  const ticks = store.ticks(), day = today();
  const cards = store.locations().map(l => {
    const list = inLocation(l.id).filter(r => due(r, day)), done = list.filter(r => ticks.has(r.id)).length;
    return `<li><a id="l-${l.id}" class="card" href="#${l.id}"><b>${esc(l.name)}</b>${list.length
      ? `<span class="${done === list.length ? 'full' : ''}"><strong>${done}/${list.length}</strong> done</span>` : '<span>No task today</span>'}</a></li>`;
  }).join('');
  return `<a class="back" href="../TermXmaster/#open">Main Menu</a><h1>Routine Checklist</h1>${dateLine()}
<ul class="cards">${cards}</ul>${store.loaded() ? `${cards ? '' : '<p class="empty">No location yet. Add the first one.</p>'}<button id="new-l" data-do="location">+ Location</button>` : ''}`;
}

function checklist(l) {
  const ticks = store.ticks(), list = inLocation(l.id).filter(r => due(r, today()));
  const groups = Object.entries(CATEGORIES).map(([c, name]) => {
    const rows = list.filter(r => r.category === c);
    return rows.length ? `<section><h2>${name} task</h2>${rows.map(r =>
      `<label class="task"><input id="t-${r.id}" type="checkbox" data-tick="${r.id}" ${ticks.has(r.id) ? 'checked' : ''}><span>${esc(r.name)}</span></label>`).join('')}</section>` : '';
  }).join('');
  return `<a class="back" href="#">Locations</a><h1>${esc(l.name)}</h1>${dateLine()}
${groups || `<p class="empty">No task for ${WEEKDAYS[weekdayOf(today()) - 1]}. Add one in the schedule.</p>`}
<a id="edit" class="button" href="#${l.id}/edit">Edit schedule</a>`;
}

function schedule(l) {
  const all = inLocation(l.id), empty = emptyDays(all);
  const row = r => `<li><button id="r-${r.id}" class="row ${r.active ? '' : 'off'}" data-do="edit" data-id="${r.id}"><span>${esc(r.name)}</span><small>${
    [r.category === 'monthly' ? describe(r) : CATEGORIES[r.category], !r.active && 'Inactive', r.protected && 'Protected'].filter(Boolean).join(' · ')}</small></button></li>`;
  const part = (title, rows, day, warn) => `<section><div class="head"><h2>${title}</h2><button id="a-${day}" class="link" data-do="add" data-day="${day}" aria-label="Add reminder, ${title}">+ Add</button></div>${
    rows.length ? `<ul class="rows">${rows.map(row).join('')}</ul>` : ''}${warn ? '<p class="warn">No task on this day</p>' : ''}</section>`;
  return `<a class="back" href="#${l.id}">${esc(l.name)}</a><h1>Schedule</h1>
<p class="date">${empty.length === 7 ? 'Empty. Tap + Add on a day to start.' : empty.length ? `${plural(empty.length, 'day')} without a task` : 'Every day has a task'}</p>
<div class="tools">${store.locations().length > 1 ? '<button id="copy" data-do="copy">Copy from another location</button>' : ''}<button id="rename" data-do="location" data-id="${l.id}">Rename or delete location</button></div>
${WEEKDAYS.map((d, i) => part(d, all.filter(r => r.category !== 'monthly' && r.weekday === i + 1), i + 1, empty.includes(d))).join('')}
${part('Monthly', all.filter(r => r.category === 'monthly'), 'monthly')}`;
}

const route = () => { const [id, edit] = location.hash.slice(1).split('/'); return { l: store.locations().find(l => l.id === id), edit }; };
let shown = '';
function render() {
  const { l, edit } = route(), html = l ? edit ? schedule(l) : checklist(l) : home();
  if (html !== shown) {
    const focus = document.activeElement?.id;
    $('#app').innerHTML = shown = html;
    if (focus && !$('#dialog').open) document.getElementById(focus)?.focus({ preventScroll: true });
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
  dialog.innerHTML = `<form method="dialog" novalidate><h2 id="dt">${title}</h2>${body}<p class="error" role="alert"></p><div class="buttons">${buttons}<button type="button" data-do="close">Cancel</button></div></form>`;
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
      if (!confirm(`Delete ${l.name} and its ${plural(list.length, 'reminder')}? This is for all operators and cannot be undone.`)) return ' ';
      await store.remove('locations', id);
      location.hash = '';
    });
  dialog.querySelector('input').focus();
}

function reminderDialog(locationId, r, isNew) {
  const ids = {}, idFor = k => ids[k] ??= crypto.randomUUID();
  const choice = (type, name, list, on) => list.map(([v, t]) => `<label class="chip"><input type="${type}" name="${name}" value="${v}" ${on === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
  open(isNew ? 'New reminder' : 'Edit reminder', `<label class="field">Name<input name="name" maxlength="120" value="${esc(r.name)}" placeholder="Task and equipment" autocomplete="off"></label>
<fieldset><legend>Category</legend>${choice('radio', 'category', Object.entries(CATEGORIES), r.category)}</fieldset>
<fieldset data-for="week"><legend>${isNew ? 'Days' : 'Day'}</legend>${choice(isNew ? 'checkbox' : 'radio', 'weekday', WEEKDAYS.map((d, i) => [i + 1, d.slice(0, 3)]), r.weekday)}${isNew ? '<button type="button" class="link" data-do="every">Every day</button>' : ''}</fieldset>
<fieldset data-for="month"><legend>Every month on</legend>${choice('radio', 'by', [['date', 'A date'], ['week', 'A weekday']], r.month_week ? 'week' : 'date')}
<label class="field" data-by="date">Date<select name="month_day">${options(Array.from({ length: 31 }, (_, i) => [i + 1, i < 28 ? i + 1 : `${i + 1} (or last day of the month)`]), r.month_day)}</select></label>
<div class="pair" data-by="week"><label class="field">Week<select name="month_week">${options([1, 2, 3, 4, -1].map(w => [w, WEEKS[w]]), r.month_week)}</select></label><label class="field">Weekday<select name="month_weekday">${options(WEEKDAYS.map((d, i) => [i + 1, d]), r.weekday)}</select></label></div></fieldset>
<label class="task"><input type="checkbox" name="active" ${r.active ? 'checked' : ''}><span>Active</span></label>`,
  `<button class="main">Save</button>${isNew ? '' : '<button type="button" data-do="duplicate">Duplicate</button><button type="button" class="danger" data-do="delete">Delete</button>'}`,
  async data => {
    const name = clean(data.get('name')), category = data.get('category'), monthly = category === 'monthly', byDate = data.get('by') === 'date';
    if (!name) return 'Type a name.';
    const base = { location_id: locationId, name, category, weekday: null, month_day: null, month_week: null, active: data.has('active') };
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
    if (!confirm(`Delete "${r.name}" (${describe(r)})? This is for all operators and cannot be undone.`)) return ' ';
    await store.remove('reminders', r.id);
  });
  const sort = () => {
    const f = dialog.querySelector('form'), monthly = f.category.value === 'monthly';
    f.querySelector('[data-for=week]').hidden = monthly;
    f.querySelector('[data-for=month]').hidden = !monthly;
    f.querySelectorAll('[data-by]').forEach(x => { x.hidden = x.dataset.by !== f.by.value; });
  };
  dialog.querySelector('form').onchange = sort;
  sort();
  if (isNew) dialog.querySelector('input').focus();
}

// Protected reminders can be read and duplicated, not changed
function protectedDialog(r) {
  open(esc(r.name), `<p>${CATEGORIES[r.category]} · ${describe(r)}</p><p>Protected. It cannot be changed or deleted here.</p>`, '<button type="button" data-do="duplicate">Duplicate</button>', () => {},
    async () => { reminderDialog(r.location_id, r, true); return ' '; });
}

function copyDialog(to) {
  const others = store.locations().filter(l => l.id !== to.id);
  let plan;
  open(`Copy to ${esc(to.name)}`, `<label class="field">From<select name="from">${options(others.map(l => [l.id, l.name]))}</select></label>
<label class="field">What<select name="part">${options([['all', 'Everything'], ...WEEKDAYS.map((d, i) => [i + 1, `${d} only`]), ['monthly', 'Monthly only']])}</select></label><p id="plan" role="status"></p>`,
  '<button class="main">Copy</button>', async () => {
    if (!plan.add.length) return 'Nothing to copy.';
    await store.save('reminders', plan.add);
  });
  const form = dialog.querySelector('form'), count = () => {
    plan = copyPlan(store.reminders(), form.from.value, to.id, form.part.value);
    $('#plan').textContent = `${plural(plan.add.length, 'reminder')} will be added.${plan.skipped ? ` ${plan.skipped} already here, not copied.` : ''} Nothing is replaced.`;
  };
  form.onchange = count;
  count();
}

// ---------- Events ----------
document.addEventListener('change', e => { const id = e.target.dataset.tick; if (id) store.setTick(id, e.target.checked); });
document.addEventListener('submit', e => { e.preventDefault(); const data = new FormData(e.target); work(() => submit(data)); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const { do: what, id, day } = b.dataset, { l } = route();
  if (what === 'close') return dialog.close();
  if (what === 'every') return dialog.querySelectorAll('[name=weekday]').forEach(x => { x.checked = true; });
  if (dialog.open) return what === 'duplicate' ? press(what) : work(() => press(what));
  if (what === 'location') return locationDialog(store.locations().find(x => x.id === id));
  if (what === 'copy') return copyDialog(l);
  if (what === 'add') return reminderDialog(l.id, { name: '', active: true, ...(day === 'monthly' ? { category: 'monthly', month_day: 1 } : { category: 'daily', weekday: +day }) }, true);
  const r = store.reminders().find(x => x.id === id);
  return r.protected ? protectedDialog(r) : reminderDialog(l.id, r, false);
});
addEventListener('hashchange', () => { if (dialog.open) dialog.close(); render(); scrollTo(0, 0); });
addEventListener('online', () => store.sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); store.sync(); } });
// Brings in the ticks of other phones, and the new list at 07:00
setInterval(() => { if (!document.hidden) { render(); store.sync(); } }, 30000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
store.onChange(render);
render();
store.sync();
