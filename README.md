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
- **Records are kept in one browser, on one device.** Other devices don't see them, and clearing the browser's data deletes them.

## Where things are

- `src/rules`: fees, credits and timetable. No UI, storage or clock; today's date is passed in.
- `src/data`: the `Repository` interface, its local storage version, and the unique checks. To move to a database, write another `Repository`.
- `src/state`: what is on screen, saving, and undo.
- `src/screens`, `src/dialogs`, `src/components`: the UI.

Balances, credits and class counts are never stored. They are worked out from the records in `src/rules/book.ts`.

The host must send every path to `index.html`, because each screen has its own route.
