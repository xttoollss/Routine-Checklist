// Date and schedule rules. No browser code, so a calendar can use this file too.
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKS = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', '-1': 'Last' };
export const CATEGORIES = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
export const KINDS = { operation: 'Operation', maintenance: 'Maintenance', compliance: 'Compliance' };

// The checklist day starts at 07:00 Malaysia time (UTC+8), so its date is the UTC date one hour ahead.
// Keep the same as rc_today() in supabase-schema.sql.
export const today = (ms = Date.now()) => new Date(ms + 3600e3).toISOString().slice(0, 10);
export const weekdayOf = day => new Date(day).getUTCDay() || 7;

export function due(r, day) {
  if (!r.active) return false;
  if (r.category !== 'monthly') return r.weekday === weekdayOf(day);
  const [y, m, d] = day.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (r.month_day) return d === Math.min(r.month_day, last);
  return r.weekday === weekdayOf(day) && (r.month_week === -1 ? d + 7 > last : Math.ceil(d / 7) === r.month_week);
}

export const describe = r => r.category !== 'monthly' ? WEEKDAYS[r.weekday - 1]
  : r.month_day ? `Day ${r.month_day} of the month` : `${WEEKS[r.month_week]} ${WEEKDAYS[r.weekday - 1]} of the month`;

// Supabase returns 08:00:00
export const hhmm = r => (r.task_time ?? '').slice(0, 5);
// The day runs from 07:00 to 07:00, so 02:00 comes after 23:00. Tasks without a time come last.
const order = r => r.task_time ? (+r.task_time.slice(0, 2) * 60 + +r.task_time.slice(3, 5) + 17 * 60) % 1440 : 1440;
export const byTime = (a, b) => order(a) - order(b);

export const emptyDays = reminders => WEEKDAYS.filter((_, i) => !reminders.some(r => r.active && r.category !== 'monthly' && r.weekday === i + 1));

// Two reminders are the same when location, name, schedule and time match
const key = r => [r.location_id, r.name.trim().toLowerCase(), r.category, r.weekday ?? '', r.month_day ?? '', r.month_week ?? '', hhmm(r)].join('|');
export function onlyNew(reminders, rows) {
  const have = new Set(reminders.map(key));
  return rows.filter(r => !have.has(key(r)));
}

// part: 'all', 'monthly', or a weekday number as text
export function copyPlan(reminders, from, to, part) {
  const rows = reminders.filter(r => r.location_id === from && (part === 'all' || (part === 'monthly' ? r.category === 'monthly' : r.category !== 'monthly' && r.weekday === +part)))
    .map(({ name, category, kind, task_time, weekday, month_day, month_week, active }) => ({ id: crypto.randomUUID(), location_id: to, name, category, kind, task_time, weekday, month_day, month_week, active }));
  const add = onlyNew(reminders, rows);
  return { add, skipped: rows.length - add.length };
}
