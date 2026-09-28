# HostPro

All-in-one hospitality management platform for **bars, restaurants and hotels** — POS, kitchen display, table & room management, inventory, staff, loyalty, and a customer-facing mobile ordering app.

![Dashboard](docs/screenshots/screenshot-dashboard-desktop.png)

## Features

**For the business (owners, managers, staff)**
- POS, orders, bills and payments
- Kitchen Display System (KDS) and customer display
- Tables and table reservations
- Rooms, room types, room reservations and housekeeping tasks
- Menu management (categories, items)
- Inventory: stock levels, movements, suppliers, stock counts
- Staff management, kudos and leaderboard
- Promotions, flash sales, events (with RSVPs), ads, loyalty rules
- Delivery, customer feedback, reports, settings
- Guided onboarding wizard for new businesses

**For customers (MessMate-style ordering)**
Open the app with `?c=1`, enter a 6-character venue code, browse the menu, order (dine-in or takeaway) and track the order live.

**Roles:** Owner, Manager, Admin (business sign-in) and Waiter, Bartender, Kitchen, Housekeeper, Receptionist (staff PIN sign-in).
**Business types supported:** 5 (bar, restaurant, hotel and combinations — see `src/lib/business-types.ts`).

| Customer menu | Kitchen display |
|---|---|
| ![Menu](docs/screenshots/screenshot-menu-mobile.png) | ![KDS](docs/screenshots/screenshot-kds-mobile.png) |

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · PostgreSQL + Prisma 6 · Zustand · TanStack Query · React Hook Form + Zod · Recharts · Framer Motion · jsPDF

Auth is custom token-based (scrypt password hashing, sessions in the database) — NextAuth is installed but not used.

## Getting started

**Requirements:** Node.js 20+ (or Bun), and a PostgreSQL 15+ database.

```bash
git clone https://github.com/<your-username>/hostpro.git
cd hostpro

# 1. Install
bun install        # or: npm install

# 2. Configure
cp .env.example .env
# edit .env and set DATABASE_URL to your PostgreSQL database

# 3. Create the database tables
npx prisma generate
npx prisma db push

# 4. Run
npm run dev        # http://localhost:3000
```

Open the app and register a business from the entry screen. Customer ordering view: `http://localhost:3000/?c=1`.

`prisma/seed.ts` contains optional demo data. It **deletes existing rows first** and was written against an earlier version of the schema, so review it before running it, and never run it on real data.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run db:push` | Sync Prisma schema to the database |
| `npm run db:migrate` | Create a migration (dev) |

## Project structure

```
src/
  app/api/        REST API routes (orders, menu, rooms, inventory, ...)
  components/     auth, customer, onboarding, pages, layout, ui (shadcn)
  lib/            auth, db, role permissions, business types
  store/          Zustand stores
prisma/           schema.prisma (38 models) and seed.ts
docs/             full architecture audit, screenshots, dev notes
```

The whole UI is a single-page app served from `/`; pages are components switched via the navigation store.

## Documentation

- [`docs/HOSTPRO_MEGA_AUDIT.md`](docs/HOSTPRO_MEGA_AUDIT.md) — full database, API, UI and auth reference (also as `.docx`)
- [`docs/dev-notes/`](docs/dev-notes) — notes on multi-tenancy and fetch fixes

## Known gaps / roadmap

Before running this in production, address:

1. **No rate limiting**, including login and staff PIN endpoints (PINs are 4 digits).
2. **Input validation** only exists on auth and onboarding routes; add Zod to the rest.
3. **No tests.**
4. **Realtime is not wired up** (kitchen display and order tracking poll).
5. Images are stored as base64 in the database; move to object storage.
6. No audit logging, no pagination on list endpoints.
7. Payments (Stripe / mobile money), receipt PDFs and email notifications are planned.

See section 11 and 12 of the audit for details.

## Security

Never commit `.env`. If a secret is ever committed, rotate it and rewrite history.

## License

No license selected yet. Add one (e.g. MIT) before making the repo public.
