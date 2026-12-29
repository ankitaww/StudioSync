# Studio Sync

**Attendance, fees, schedules and costume lending for a small classical dance institute, in one place.**

Studio Sync is a web app for the person who runs the classes. It shows who is coming today, who still owes fees, who has classes to make up, and which costumes haven't come back. It works on a phone in the studio and on a computer at home.

![The Today screen, with the week's classes, an attendance list, and students who need a look](docs/images/today.png)

<sub>All students, amounts and dates in these screenshots are made up.</sub>

## What it does

- **Attendance:** everyone starts as present, so you only tap who is missing. Students can visit another batch to make up a class.
- **Fees:** each month's bill, part payments, UPI and cash, unpaid balances carried forward, and numbered payment receipts.
- **Make-up classes:** missed classes, holidays and cancelled classes become compensation classes, following the institute's own rules.
- **Batches and holidays:** weekly timetables, seats left, and how each holiday affects the month.
- **Lending:** costumes and jewellery lent out, due back, overdue, damaged or lost. Fines are kept separate from fees.
- **WhatsApp messages:** reminders open in WhatsApp already written. The owner checks each one and sends it.
- **Records:** student lists imported from Excel or CSV, a monthly summary spreadsheet, and backups that can be restored.

## A closer look

| Fees | Items |
| :---: | :---: |
| ![The Fees screen, with the amount still to collect and who owes it](docs/images/fees.png) | ![The Items screen, with what each student has borrowed and what is late](docs/images/items.png) |
| **Batches** | **Monthly summary** |
| ![The Batches screen, with class days and seats taken](docs/images/batches.png) | ![The monthly summary, with fees and attendance](docs/images/summary.png) |

<p align="center">
  <img src="docs/images/today-phone.png" width="280" alt="The Today screen on a phone">
</p>

## Try it

You need [Node.js](https://nodejs.org) 24, or 22.22 or later in version 22. Then, in this folder:

```sh
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173. It starts with made-up students and today set to 18 January 2027. There is no login or database to set up, and your changes stay in your browser.

## How it's built

| Part | Made with |
| --- | --- |
| App | React, TypeScript, Vite and plain CSS |
| Records and login | Supabase (Postgres) |
| Tests | Vitest, with the database rules tested against PGlite, a Postgres that runs inside the tests |
| Hosting | Vercel |

Some of the choices behind it:

- **Totals are worked out, not stored.** Balances, class counts and overdue items always come from the records themselves, so they can't drift apart.
- **Two devices can't silently overwrite each other.** The database refuses a save based on old records. The app then loads the latest and tries again, or says why it can't.
- **Only the owner can read the records.** Row level security covers every table, and being logged in isn't enough on its own.
- **The rules are separate from the screens.** Fees, make-up classes and lending are plain functions that can be tested without a browser or database.

## Use it with real records

Follow [Setting up Supabase](docs/supabase-setup.md), starting with a test project and made-up students. Before you add real ones, know that:

- **There is one account, for the owner.** There are no staff or parent logins.
- **Backups and spreadsheets hold children's names, phone numbers and fees.** Keep them private.
- **Free Supabase projects pause when little used and have no automatic backups.** Download a backup often, from **Rules → Records**.
- **Without a connection, records can be viewed but not changed,** and only if the app was already open.

## Working on the code

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app with sample data |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm run build` | Builds the real app, which needs a Supabase address and key |

[Developing Studio Sync](docs/developing.md) explains where things are and what to know before changing them. The app began as a [clickable prototype](docs/prototype.html), which is still here.
