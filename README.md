# HostPro

HostPro is an all-in-one hospitality management platform for bars, restaurants, and hotels. It combines POS, kitchen display, reservations, rooms, inventory, staff management, loyalty, marketing, and a customer-facing mobile ordering experience in one Next.js application.

![Dashboard](docs/screenshots/screenshot-dashboard-desktop.png)

## What’s included

### For the business
- POS, orders, bills, and payments
- Kitchen Display System (KDS) and customer display
- Table and room management
- Reservations, housekeeping, and service workflows
- Menu management with categories and items
- Inventory tracking, stock movement, suppliers, and counts
- Staff management, kudos, and leaderboards
- Promotions, flash sales, events, ads, and loyalty rules
- Delivery, customer feedback, reports, and settings
- Guided onboarding for new businesses

### For customers
Open the app with `?c=1`, enter a 6-character venue code, browse the menu, place an order, and check current order status.

**Roles supported:** Owner, Manager, Admin (business sign-in), and Waiter, Bartender, Kitchen, Housekeeper, Receptionist (staff PIN sign-in).

**Business types supported:** bar, restaurant, hotel, and combinations.

| Customer menu | Kitchen display |
|---|---|
| ![Menu](docs/screenshots/screenshot-menu-mobile.png) | ![KDS](docs/screenshots/screenshot-kds-mobile.png) |

## Tech stack

Next.js 16 · TypeScript · Tailwind CSS 4 · shadcn/ui · PostgreSQL + Prisma 6 · Zustand · TanStack Query · React Hook Form + Zod · Recharts · Framer Motion · jsPDF

Authentication is custom token-based with scrypt password hashing and per-session database tokens. NextAuth is installed but not used.

## Recent production hardening

Authentication uses scrypt password/PIN hashing, hashed high-entropy session tokens, HttpOnly session cookies, and database-backed session validation. Login and public-order abuse controls use an atomic PostgreSQL rate-limit table shared across application instances.

Client IP detection prioritizes Cloudflare's connecting-IP header, then trusted proxy headers. Deployments should only accept forwarded headers from infrastructure they control.

## Getting started

### Requirements
- Node.js 20+
- PostgreSQL 15+
- Optional: Bun for package management

```bash
git clone https://github.com/isaJrKai/Hostpro.git
cd Hostpro

# 1. Install
bun install        # or: npm install

# 2. Configure
cp .env.example .env
# edit .env and set DATABASE_URL to your PostgreSQL database

# 3. Generate Prisma client and sync schema
npx prisma generate
npx prisma db push

# 4. Run
npm run dev        # http://localhost:3000
```

Open the app and register a business from the entry screen. Customer ordering view: `http://localhost:3000/?c=1`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on port 3000 |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Sync Prisma schema to the database |
| `npm run db:migrate` | Create a Prisma migration |
| `npm run db:reset` | Reset the database with Prisma migrations |

## Project structure

```text
src/
  app/api/        REST API routes (orders, menu, rooms, inventory, ...)
  components/     auth, customer, onboarding, pages, layout, ui (shadcn)
  lib/            auth, db, permissions, business types, helpers
  store/          Zustand stores
prisma/           schema.prisma and seed.ts
docs/             audit, screenshots, and dev notes
```

## Documentation

- [`docs/HOSTPRO_MEGA_AUDIT.md`](docs/HOSTPRO_MEGA_AUDIT.md) — full database, API, UI, and auth reference
- [`docs/dev-notes/`](docs/dev-notes) — notes on multi-tenancy and fetch fixes

## Production status and remaining work

The current codebase includes PostgreSQL-backed atomic rate limiting, hashed session tokens, scrypt password/PIN hashing, tenant-scoped API access, multi-venue membership, reservation-overlap protection, short-stay iCal calendar exchange, and GitHub Actions quality gates.

Remaining production work should be tracked against the live deployment rather than this README alone:

1. Verify short-stay encryption and scheduled-sync configuration in the production environment before enabling channel feeds.
2. Finish and verify real-time order and kitchen updates; customer tracking should not be described as instantaneous until that path is proven.
3. Complete provider-backed payment, receipt, and notification integrations where required by each operator.
4. Confirm object-storage handling for all media and uploads, with access controls and lifecycle policies.
5. Establish and rehearse database backups, restore procedures, monitoring, and rollback.
6. Continue expanding API validation, permission tests, and audit logging across operational modules.

The file docs/HOSTPRO_MEGA_AUDIT.md is a historical architecture snapshot and may lag the current implementation. Source code, Prisma migrations, and CI results are authoritative.

## Security

- Never commit `.env` or secrets.
- Rotate any secret if it is ever exposed.
- Use HTTPS in production and keep database credentials protected.
- Review all business and staff access rules before enabling real customer traffic.

## License

No license has been selected yet. Add one before public release, such as MIT.
