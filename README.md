# Routine Checklist

Shared daily, weekly and monthly reminders per location. Opens from [TermX](https://xttoollss.github.io/TermXmaster/).

- Design and rules: `docs/design.md`
- Setup: run `supabase-schema.sql` once in the Supabase SQL editor.
- Tests: `node --test`. `test/policies.sql` checks the access rules on a scratch Postgres, never on the live project.
- To lock a reminder: `update public.rc_reminders set protected = true where id = '...';` in the SQL editor.
