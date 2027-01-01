// Date and schedule rules. No browser code, so a calendar can use this file too.
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKS = { 1: 'First', 2: 'Second', 3: 'Third', 4: 'Fourth', '-1': 'Last' };
export const CATEGORIES = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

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

export const emptyDays = reminders => WEEKDAYS.filter((_, i) => !reminders.some(r => r.active && r.category !== 'monthly' && r.weekday === i + 1));

// Two reminders are the same when location, name and schedule match
const key = r => [r.location_id, r.name.trim().toLowerCase(), r.category, r.weekday ?? '', r.month_day ?? '', r.month_week ?? ''].join('|');
export function onlyNew(reminders, rows) {
  const have = new Set(reminders.map(key));
  return rows.filter(r => !have.has(key(r)));
}

// part: 'all', 'monthly', or a weekday number as text
export function copyPlan(reminders, from, to, part) {
  const rows = reminders.filter(r => r.location_id === from && (part === 'all' || (part === 'monthly' ? r.category === 'monthly' : r.category !== 'monthly' && r.weekday === +part)))
    .map(({ name, category, weekday, month_day, month_week, active }) => ({ id: crypto.randomUUID(), location_id: to, name, category, weekday, month_day, month_week, active }));
  const add = onlyNew(reminders, rows);
  return { add, skipped: rows.length - add.length };
}
