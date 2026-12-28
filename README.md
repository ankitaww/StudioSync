# Studio Sync

Fees, attendance, schedule and lending for one small classical dance institute. The original clickable prototype is in `docs/prototype.html`.

```
npm install
npm run dev        # sample data, with today fixed at 18 January 2027
npm test
npm run typecheck
npm run lint
npm run build:demo # sample data only, no login or database, for a public demo site
npm run build      # needs the Supabase address and key, and uses the real date in India
```

Records are kept in a Supabase database, so the owner sees the same ones on every device. `docs/supabase-setup.md` has the steps. Without the address and key, a build only shows a message saying so.

Dev uses sample data in the browser. With `DEMO_TODAY=` in `.env.development.local` it uses the real date instead, with the database if that file has its address and key, or else with empty records in this browser.

## Before using this with real data

- **Test on a separate Supabase project first,** with made-up students.
- **Only one account can get in.** Its user ID is in `private.owner` in the database. There are no other roles.
- **Free Supabase projects pause when little used, and have no automatic backups.** Download a backup often, from Rules → Records.
- **Offline, records can be looked at but not changed,** and only if the app was already open.
- **Backups and spreadsheets hold children's names, phone numbers and fees.** Keep them private.

## Where things are

- `src/rules`: fees, credits, timetable and lending (`lending.ts`). No UI, storage or clock; today's date is passed in.
- `src/data`: the `Repository` interface, with a Supabase version and a local storage version (for dev and tests), and the checks on every record.
- `supabase/migrations`: the tables, who can read them, and the functions that save. `supabase/tests` is for tests only.
- `src/cloud`: login and the connection to Supabase.
- `src/Records.tsx`: opens the records, asks how to begin, and keeps them up to date.
- `src/data/migrate.ts`: turns records saved by older versions into today's shape, on load and on restore.
- `src/data/backup.ts`: the backup file, and the checks before one is restored.
- `src/import`: reading and checking a student list (.xlsx or .csv).
- `src/spreadsheet.ts`, `src/summaryFile.ts`: the monthly summary as a spreadsheet.
- `src/receipt.ts`, `src/whatsapp.ts`: receipts, and links that open WhatsApp with a message typed in.
- `src/state`: what is on screen, saving, undo, and changes from other devices.
- `src/screens`, `src/dialogs`, `src/components`: the UI.

Balances, credits, class counts, and what is out or overdue are never stored. They are worked out from the records in `src/rules/book.ts` and `src/rules/lending.ts`.

## Rules worth knowing before changing code

- **Adding a stored field:** add a step to `MIGRATIONS` in `migrate.ts`, a check in `validate.ts`, and a default in `empty.ts` or the action that creates it. Never edit an old step. For the database, add a new file in `supabase/migrations` that adds the column, updates the save functions and sets `data_version`, and add the field to `COLUMNS` in `src/data/supabase.ts`.
- **Batch days:** read them with `daysOn(batch, date)`. Each batch keeps dated schedules, so changing days leaves past months alone.
- **Saving:** every save carries the revision it was based on, and the database refuses an old one. The store then loads the latest and runs the change again, unless another device changed the same row. So the function passed to `act` can run more than once: make new ids outside it.
- **Edit forms** pass the records they were opened on to `act`, so they can't write old details over newer ones.
- **The billing start** can only change until the first payment or marked class.
- **Receipt numbers** are given by the database. Don't show one while its payment is in `unconfirmed`. They only go up, even through undo and restore, so gaps are normal.
- **Lending:** available is owned, less what is out, less what is damaged or lost and not yet put right. `validate` and the database both check this on every save, because undo and other devices can change what is free. An item that has been lent can be retired, but not deleted.
- **Writing off** closes a return and lowers the number owned in one step. Never do only one of them, or the piece is counted twice.
- **Fines** join a student's balance but are never part of the fee: use `ledger.fines` and `ledger.finesDue`, not `charge`. They are cancelled with a reason, never edited or deleted. Payments clear the oldest charge first.
- **Test data:** `sample()` is `seed()` plus items and loans. `seed()` has none, so older tests keep their results.
- **Voided payments** stay on record. Leave them out of totals with `counts(payment)`.
- **Spreadsheets:** write names and phones with `text()`, so nothing typed by a person can run as a formula.

The host must send every path to `index.html`, because each screen has its own route. `vercel.json` does this on Vercel.
