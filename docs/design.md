# Routine Checklist: design and plan

A shared reminder list per location. Approved by the owner in chat on 2027-01-01, based on the
"TermX Master Routine Checklist Specification v1".

## Decisions

- **Day:** starts at 07:00 Malaysia time (shifts are 7-7). Day and night shift share one list. At 02:00 on Tuesday the list is still Monday's.
- **No copy of the list is stored.** The list is calculated from the schedule each time, so an edit changes today's list at once.
- **Ticks:** one row per reminder and day. No time, no name. Rows of earlier days are deleted by the first tick of a new day.
- **Schedule:** one reminder has one schedule. Adding with several weekdays selected creates one reminder per day.
- **Monthly:** a date (a date past the end of the month falls on its last day) or a week and weekday (first to fourth, or last).
- **Empty weekdays** give a warning. They do not block saving.
- **Look:** follows the owner's UI sketch of 2027-01-01. The Report tab in the sketch is left out, because no history is kept.
- **Category** (Operation, Maintenance, Compliance) and **time** are labels. The time only sorts the list, it does not send an alert.
- **Other dates:** the arrows show the list of later days, read only. Earlier days are not shown, because their ticks are not kept.
- **Copy schedule** goes to one or more locations. It never changes or overwrites. Reminders that already exist at the destination are skipped, and the numbers are shown first.
- **Protected reminders** (`protected = true`) are locked by database policies. They are added in the Supabase SQL editor only. A location that holds one cannot be deleted.
- **Lock:** one lock for all locations, next to the date on the first page. Anyone can lock, the PIN unlocks. While locked the database refuses changes to reminders and locations from the app, ticks still work. The PIN is stored as a hash in `rc_state` and is set in the SQL editor only. After 5 wrong PINs each try waits 5 minutes.
- **Start:** two empty locations, Terminal 1 and Terminal 2. Operators can rename, add and delete.
- **Offline:** the last list opens, and ticks wait on the phone until internet returns. Ticks that wait past 07:00 are dropped. Schedule edits need internet.
- **Other phones** see changes within 30 seconds, or when the page is opened again.
- **Login:** the TermX session. No login form here; without a session the page goes to TermX.

Not included: history, completion time, names, approval, shift calendar. A calendar can read `rc_reminders` and use `due()` in `schedule.js`.

## Parts

| File | Job |
|---|---|
| `supabase-schema.sql` | Tables, policies, clean-up of old ticks |
| `schedule.js` | Date and schedule rules, no browser code |
| `store.js` | Saved copy on the phone, waiting ticks, Supabase calls |
| `app.js` | Screens |
| `sw.js` | Opens the app without internet |

## Plan

1. Schedule rules, with tests.
2. Database script, tested on a real Postgres.
3. Store and screens, tested in a browser against Postgres and PostgREST.
4. TermX: turn on the Routine Checklist box.
5. Owner: run the script in Supabase, turn on GitHub Pages. Then merge.
