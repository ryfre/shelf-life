# Shelf Life

**A perishable-inventory and shrink tracker for a grocery fresh department. Built with React, Redux Toolkit, Express, and PostgreSQL.**

🔗 **Live demo:** https://shelf-life-pied.vercel.app (it's a shared demo, so use **Reset demo data** in the footer anytime)

![Shelf Life dashboard showing today's date check and action list](docs/screenshot.jpg)

## Why I built this

I lead the meat department team at Sam's Club. In any fresh department, the day revolves around the **date check**: walk the case, find product at or near its sell-by date, mark it down or pull it, and record what gets thrown away. That waste is called *shrink*, and it comes straight off the department's bottom line.

Shelf Life is my take on making that routine faster and more visible. It tells you what needs attention today and shows where the money is going over time. The markdown rules and demo data are illustrative, not any store's actual policy.

## Features

- **Daily date-check dashboard:** items needing action, value at risk, units on the floor, and shrink this week vs. last week.
- **Action list with one-click fixes**, based on real department rules:
  - past sell-by → **pull it** (logged as shrink)
  - sell-by today → **50% markdown**
  - sell-by tomorrow → **30% markdown**
- **Floor inventory:** every batch on the floor, filterable by sell-by window (past, today, next 3 days) and category. You can sell, mark down, or pull from each row.
- **Receiving:** add a batch and the sell-by date is filled in from the product's shelf life, like a scale label.
- **Product catalog:** create, edit, and delete products, with server-side validation (for example, duplicate item numbers return a 409 with a field-level error).
- **Shrink report:** 7/30/90-day totals broken down by category, reason, and top products, plus a recent-entries log.
- **Resettable demo data:** dates are generated relative to today, so the demo always has something to work on.
- Responsive layout (tables turn into cards on phones), dark mode, toasts, keyboard-friendly modals, and loading/error/empty states.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, React Router 7, **Redux Toolkit** (RTK Query + a toast slice), Vite |
| Backend | **Node.js + Express 5** REST API |
| Database | **PostgreSQL** ([Neon](https://neon.com) free tier) with the `pg` driver and hand-written SQL |
| Testing | Vitest, Supertest, React Testing Library, [pg-mem](https://github.com/oguimbal/pg-mem) in-memory Postgres (34 tests) |
| Hosting | Vercel free Hobby plan: static frontend plus the Express app as a serverless function |

## Architecture

```
api/index.js          Vercel entry point: sets up the database on first request, then runs the Express app
server/
├── app.js            Express routes, validation, error handling
├── schema.sql        tables, constraints, and indexes
├── rules.js          markdown / pull rules (pure functions, unit tested)
├── dates.js          calendar-date math in the store's time zone
├── seed.js           realistic demo data, dated relative to today
├── db.js             pg pool, transactions, in-memory database for tests
└── dev.js            local API server
src/
├── app/api.js        RTK Query endpoints with cache tags
├── pages/            Dashboard, Floor, Products, Shrink
└── components/       modals, badges, bar charts, form fields
```

### Design decisions

- **Money is stored as integer cents** so prices and shrink totals never pick up floating-point rounding errors.
- **Dates are calendar days, not timestamps.** A sell-by date is a day. The server works out "today" in the store's time zone (`America/Chicago`), so a late-night shift doesn't jump to tomorrow early.
- **Pulling product is a transaction.** Reducing inventory and writing the shrink entry happen together or not at all. Shrink is valued at the regular price, even if the item was marked down, because that's the real loss.
- **Business rules are pure functions** (`server/rules.js`), so they can be tested without a database.
- **Validation returns every field error at once** (`{ error, details: { field: message } }`), and the forms show each message next to its input.
- **RTK Query cache tags** keep every screen in sync. Pulling a batch invalidates `Batch`, `Product`, `Dashboard`, and `Shrink`, so the header badge, dashboard, floor list, and report all refresh on their own.
- **The app is created by a factory with its dependencies passed in:** `createApp({ db, today })`. Tests run the real Express routes and SQL against an in-memory Postgres with a fixed date.

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/dashboard` | Counts, value at risk, shrink week-over-week, action list |
| GET | `/api/batches?window=all\|expired\|today\|soon&category=` | Product on the floor |
| POST | `/api/batches` | Receive a batch `{ productId, quantity, packedOn?, sellBy? }` |
| POST | `/api/batches/:id/markdown` | `{ pct }` |
| POST | `/api/batches/:id/sell` | `{ quantity }` |
| POST | `/api/batches/:id/pull` | `{ quantity?, reason }`: moves product into shrink |
| GET/POST | `/api/products` | List / create |
| PUT/DELETE | `/api/products/:id` | Update / delete |
| GET | `/api/shrink?days=7\|30\|90` | Shrink breakdowns and recent entries |
| POST | `/api/demo/reset` | Reload demo data |

## Run it locally

Requires Node.js 20.19+.

```bash
git clone https://github.com/ryfre/shelf-life.git
cd shelf-life
npm install
npm run dev        # web on http://localhost:5174, API on :3001
npm test
```

You don't need a database to try it. With no `DATABASE_URL` set, the API starts an in-memory Postgres loaded with demo data. To use a real database, put `DATABASE_URL=postgres://...` in `.env.local`, then run:

```bash
npm run db:setup   # create tables and load demo data
npm run dev
```

## What I'd add next

- Accounts and roles (associate vs. manager), so only managers can delete products
- Barcode scanning on phones to receive and pull product
- Trend charts and a "most-wasted item" alert to guide ordering

---

Built by **Ryan Freimuth**, junior full-stack developer in Crystal Lake, IL · [GitHub](https://github.com/ryfre)
