import test from 'node:test';
import assert from 'node:assert/strict';
import { copyPlan, describe, due, emptyDays, today, weekdayOf } from '../schedule.js';

const daysOf = (r, month, last) => Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter(d => due({ active: true, ...r }, d)).map(d => +d.slice(8));
const at = s => today(Date.parse(s + '+08:00'));

test('a new day starts at 07:00 Malaysia time', () => {
  assert.equal(at('2027-01-04T06:59:59'), '2027-01-03');
  assert.equal(at('2027-01-04T07:00:00'), '2027-01-04');
  assert.equal(at('2027-01-05T02:00:00'), '2027-01-04');
  assert.equal(at('2027-01-01T03:00:00'), '2026-12-31');
});

test('weekday: 1 is Monday, 7 is Sunday', () => {
  assert.deepEqual(['2027-01-04', '2027-01-05', '2027-01-10'].map(weekdayOf), [1, 2, 7]);
});

test('daily and weekly are due on their one weekday only', () => {
  assert.deepEqual(daysOf({ category: 'daily', weekday: 1 }, '2027-01', 31), [4, 11, 18, 25]);
  assert.deepEqual(daysOf({ category: 'weekly', weekday: 7 }, '2027-01', 31), [3, 10, 17, 24, 31]);
});

test('monthly date, and the last day in shorter months', () => {
  assert.deepEqual(daysOf({ category: 'monthly', month_day: 15 }, '2027-01', 31), [15]);
  assert.deepEqual(daysOf({ category: 'monthly', month_day: 31 }, '2027-01', 31), [31]);
  assert.deepEqual(daysOf({ category: 'monthly', month_day: 31 }, '2027-04', 30), [30]);
  assert.deepEqual(daysOf({ category: 'monthly', month_day: 30 }, '2027-02', 28), [28]);
  assert.deepEqual(daysOf({ category: 'monthly', month_day: 30 }, '2028-02', 29), [29]);
});

test('monthly week and weekday', () => {
  const on = (month_week, weekday) => daysOf({ category: 'monthly', month_week, weekday }, '2027-01', 31);
  assert.deepEqual(on(1, 1), [4]);
  assert.deepEqual(on(1, 5), [1]);
  assert.deepEqual(on(2, 7), [10]);
  assert.deepEqual(on(-1, 5), [29]);
  assert.deepEqual(on(-1, 1), [25]);
});

test('inactive reminders are never due', () => {
  assert.equal(due({ active: false, category: 'daily', weekday: 1 }, '2027-01-04'), false);
});

test('describe', () => {
  assert.equal(describe({ category: 'daily', weekday: 1 }), 'Monday');
  assert.equal(describe({ category: 'monthly', month_day: 15 }), 'Day 15 of the month');
  assert.equal(describe({ category: 'monthly', month_week: -1, weekday: 5 }), 'Last Friday of the month');
});

test('empty weekdays ignore inactive and monthly reminders', () => {
  const r = [1, 2, 3, 4, 5].map(weekday => ({ category: 'daily', weekday, active: true }));
  assert.deepEqual(emptyDays([...r, { category: 'weekly', weekday: 6, active: false }, { category: 'monthly', month_day: 1, active: true }]), ['Saturday', 'Sunday']);
});

test('copy plan skips what is already there and makes independent custom reminders', () => {
  const a = { id: '1', location_id: 'A', name: 'Gauging', category: 'daily', weekday: 1, month_day: null, month_week: null, active: true, protected: true };
  const b = { ...a, id: '2', name: 'Roof', weekday: 2, protected: false };
  const c = { ...a, id: '3', name: 'Valve', category: 'monthly', weekday: null, month_day: 15 };
  const there = { ...a, id: '4', location_id: 'B', name: 'gauging ' };
  const all = copyPlan([a, b, c, there], 'A', 'B', 'all');
  assert.equal(all.skipped, 1);
  assert.deepEqual(all.add.map(r => [r.name, r.location_id]), [['Roof', 'B'], ['Valve', 'B']]);
  assert.ok(all.add.every(r => !('protected' in r) && !['1', '2', '3', '4'].includes(r.id)));
  assert.deepEqual(copyPlan([a, b, c], 'A', 'B', '2').add.map(r => r.name), ['Roof']);
  assert.deepEqual(copyPlan([a, b, c], 'A', 'B', 'monthly').add.map(r => r.name), ['Valve']);
});
