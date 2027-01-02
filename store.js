// The list on this phone, the ticks that wait for internet, and the Supabase calls.
import { SUPABASE_URL, SUPABASE_ANON_KEY, SESSION_KEY, PORTAL } from './config.js';
import { today } from './schedule.js';

const COPY = 'rc1', WAITING = 'rc1:ticks', LOGGED_OUT = new Error('Logged out');
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let copy = read(COPY), db, changed = () => {};
export let problem = '';
export const onChange = fn => { changed = fn; };
export const loaded = () => !!copy;
export const locations = () => copy?.locations ?? [];
export const reminders = () => copy?.reminders ?? [];
export const locked = () => !!copy?.locked;

// Waiting ticks: { day, set: { reminderId: true | false } }. Those of an earlier day no longer count.
const waiting = () => { const w = read(WAITING); return w?.day === today() ? w : { day: today(), set: {} }; };
export const waitingCount = () => Object.keys(waiting().set).length;
export const ticks = () => {
  const ids = new Set(copy?.day === today() ? copy.ticks : []);
  for (const [id, on] of Object.entries(waiting().set)) on ? ids.add(id) : ids.delete(id);
  return ids;
};
export function setTick(id, on) {
  const w = waiting();
  w.set[id] = on;
  write(WAITING, w);
  changed();
  sync();
}

async function connect() {
  if (!db) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    // A weak signal can hang for minutes without failing
    db ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: (url, o) => fetch(url, { ...o, signal: AbortSignal.timeout(12000) }) } });
  }
  // getSession removes the saved session if Supabase rejects it, and keeps it on a network error
  const { data: { session } } = await db.auth.getSession();
  if (!localStorage.getItem(SESSION_KEY)) { location.replace(PORTAL); throw LOGGED_OUT; }
  if (!session) throw new Error('No connection');
  return db;
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

export function explain(e) {
  if (['PGRST202', 'PGRST205', 'PGRST204', '42P01', '42703'].includes(e.code)) return 'The database is not up to date. Run supabase-schema.sql in Supabase.';
  if (e.code === '23505') return 'This name is already used.';
  if (e.code === '23503') return 'This location was deleted on another phone.';
  if (e.code === '42501') return 'This is protected, or this login has no access.';
  return e.code ? e.message : 'Cannot connect. Check your internet connection and try again.';
}

async function sendTicks() {
  const { day, set } = waiting();
  let refused = '';
  await Promise.all(Object.entries(set).map(async ([id, on]) => {
    const t = db.from('rc_ticks'), row = { reminder_id: id, day };
    const { error } = await (on ? t.upsert(row, { ignoreDuplicates: true }) : t.delete().match(row));
    // 23503: the reminder was deleted. 42501: the server is on another day.
    if (error && !['23503', '42501'].includes(error.code)) throw error;
    if (error?.code === '42501') refused = 'A tick was not accepted. Check the date and time on this phone.';
    const w = waiting();
    if (w.day === day && w.set[id] === on) { delete w.set[id]; write(WAITING, w); sent.set(id, error ? false : on); }
  }));
  return refused;
}
// Ticks sent but not yet in the copy. Without this a tick would flicker off until the next read.
const sent = { set(id, on) { if (copy?.day !== today()) return; copy.ticks = copy.ticks.filter(x => x !== id); if (on) copy.ticks.push(id); } };

async function once() {
  try {
    await connect();
    const refused = await sendTicks(), day = today();
    // shortcut: Supabase returns at most 1000 rows, page the reminders if the schedule gets that large
    const [l, r, t, lock] = (await Promise.all([
      db.from('rc_locations').select('id,name').order('created_at'),
      db.from('rc_reminders').select('id,location_id,name,category,kind,task_time,weekday,month_day,month_week,active,protected').order('created_at'),
      db.from('rc_ticks').select('reminder_id').eq('day', day),
      db.rpc('rc_locked'),
    ])).map(ok);
    copy = { locations: l, reminders: r, day, ticks: t.map(x => x.reminder_id), locked: lock };
    write(COPY, copy);
    problem = refused;
  } catch (e) {
    if (e === LOGGED_OUT) return;
    console.error(e);
    problem = e.code ? explain(e) : 'offline';
  }
  changed();
}
let running, again = false;
export function sync() {
  if (running) { again = true; return running; }
  return running = (async () => { do { again = false; await once(); } while (again); })().finally(() => { running = null; });
}

const TABLE = { locations: 'rc_locations', reminders: 'rc_reminders' };
function apply(list, rows, gone) {
  if (!copy) return;
  const all = new Map(copy[list].map(x => [x.id, x]));
  for (const row of rows) all.set(row.id, { ...all.get(row.id), ...row });
  all.delete(gone);
  copy[list] = [...all.values()];
  changed();
  sync();
}
// Rows carry their own id, so pressing Save again after a lost answer does not add them twice
export async function save(list, rows) {
  ok(await (await connect()).from(TABLE[list]).upsert(rows));
  apply(list, rows);
}
const ANSWERS = { wrong: 'Wrong PIN.', wait: 'Too many wrong PINs. Try again in 5 minutes.', 'no pin': 'No PIN yet. Set it in Supabase first.' };
// Locks without a PIN, unlocks with one. Returns the reason when it was refused.
export async function setLock(on, pin) {
  const answer = ok(await (await connect()).rpc(...on ? ['rc_lock'] : ['rc_unlock', { pin }]));
  if (answer !== 'ok') return ANSWERS[answer];
  copy.locked = on;
  write(COPY, copy);
  changed();
  sync();
}
export async function remove(list, id) {
  ok(await (await connect()).from(TABLE[list]).delete().eq('id', id));
  apply(list, [], id);
}
