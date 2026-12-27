# Studio Sync

Fees, attendance and schedule for one small classical dance institute. The original clickable prototype is in `docs/prototype.html`.

```
npm install
npm run dev        # sample data, with today fixed at 18 January 2027
npm test
npm run typecheck
npm run lint
npm run build      # starts empty and uses the real date in India
```

To run dev on the real date with an empty app, put `DEMO_TODAY=` in `.env.development.local`.

## Before using this with real data

- **There is no login.** Don't put it online with real students until there is one.
- **Records are kept in one browser, on one device.** Other devices don't see them, and clearing the browser's data deletes them. Download a backup often, from Rules → Records.
- **Backups and spreadsheets hold children's names, phone numbers and fees.** Keep them private.

## Where things are

- `src/rules`: fees, credits and timetable. No UI, storage or clock; today's date is passed in.
- `src/data`: the `Repository` interface, its local storage version, and the unique checks. To move to a database, write another `Repository`.
- `src/data/migrate.ts`: turns records saved by older versions into today's shape, on load and on restore.
- `src/data/backup.ts`: the backup file, and the checks before one is restored.
- `src/import`: reading and checking a student list (.xlsx or .csv).
- `src/spreadsheet.ts`, `src/summaryFile.ts`: the monthly summary as a spreadsheet.
- `src/receipt.ts`, `src/whatsapp.ts`: receipts, and links that open WhatsApp with a message typed in.
- `src/state`: what is on screen, saving, and undo.
- `src/screens`, `src/dialogs`, `src/components`: the UI.

Balances, credits and class counts are never stored. They are worked out from the records in `src/rules/book.ts`.

## Rules worth knowing before changing code

- **Adding a stored field:** add a step to `MIGRATIONS` in `migrate.ts`, a check in `validate.ts`, and a default in `empty.ts` or the action that creates it. Never edit an old step.
- **Batch days:** read them with `daysOn(batch, date)`. Each batch keeps dated schedules, so changing days leaves past months alone.
- **Receipt numbers** only go up, even through undo and restore, so gaps are normal.
- **Voided payments** stay on record. Leave them out of totals with `counts(payment)`.
- **Spreadsheets:** write names and phones with `text()`, so nothing typed by a person can run as a formula.

The host must send every path to `index.html`, because each screen has its own route.
