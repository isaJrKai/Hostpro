# HostPro Demo Logins — 2026-12-04

Deployed application: **https://hostpro-beta.vercel.app**
All credentials below were verified end-to-end against this deployment on 2026-12-04.

---

## 1. Do demo logins already exist? — NO

Verified before creating anything:

- `prisma/seed.ts` creates sample employees, rooms, tables, menu, orders and bills only. It creates **no owner account, no staff PINs, and no login credentials**, and it throws `Refusing to run demo seed in production` when `NODE_ENV=production`.
- `POST /api/staff/seed` (the demo staff creator) is **disabled in production** (403) and requires an already-authenticated OWNER.
- No `DEMO-LOGINS*` or demo-account documentation exists on `main` or on any branch (`rebuild/multivenue-security-foundation`, `security/phase1-stop-the-bleeding`, `feat/short-stay-calendar-foundation`, `feat/free-short-stay-scheduler`).
- The `EMP001–EMP006` table in `docs/HOSTPRO_MEGA_AUDIT.md` describes the dev-only seed route. Its PINs are randomly generated per run, so those codes do not exist in the production database.

Therefore: no pre-existing demo logins could be verified — none existed. The working set below was **newly created** through the application's own public registration and staff-management APIs (the existing authentication architecture; no code was changed, no new endpoints were added, and no existing venue, user, or data was touched).

## 2. Owner login (business sign-in)

| Field | Value |
|---|---|
| Email | `demo@hostpro.app` |
| Password | `HostDemo-wn2gemct` |
| Role | OWNER |
| Business | HostPro Demo (HOTEL_RESTAURANT_BAR) |

- **Login URL:** https://hostpro-beta.vercel.app/ → **Business → Sign In** → enter email + password.
- Session: 24 hours.
- Verified: fresh login `POST /api/auth/login` → HTTP 200, role `OWNER`; `GET /api/auth/me` → HTTP 200.

## 3. Venue code

| Field | Value |
|---|---|
| Venue code | `VV3LRU` |
| Business name | HostPro Demo |
| Type | HOTEL_RESTAURANT_BAR |

- **Customer ordering URL:** https://hostpro-beta.vercel.app/?c=1 → enter venue code `VV3LRU`.
- Verified: `GET /api/venue-lookup?code=VV3LRU` → HTTP 200 `{"name":"HostPro Demo"}`.

## 4. Staff logins (staff ID + PIN)

Sign-in URL: https://hostpro-beta.vercel.app/ → **Staff → Sign In** → venue code `VV3LRU` + staff ID + PIN. Session: 8 hours.

| Staff ID | PIN | Name | Department | Sees app as |
|---|---|---|---|---|
| `EMP9369` | `689675` | Maria Garcia | RESTAURANT | WAITER |
| `EMP5639` | `297311` | Alex Chen | BAR | BARTENDER |
| `EMP3631` | `211179` | Carlos Ruiz | KITCHEN | KITCHEN |
| `EMP0608` | `592245` | Sarah Kim | HOUSEKEEPING | HOUSEKEEPING |
| `EMP6359` | `812800` | David Okafor | FRONT_DESK | RECEPTIONIST |
| `EMP4655` | `945923` | Lisa Wang | MANAGEMENT | MANAGER |

All six were verified with fresh `POST /api/auth/staff-login` calls → HTTP 200 with the correct name and role. A wrong PIN for `EMP9369` correctly returned HTTP 401 `Invalid PIN`; an unknown venue code correctly returned HTTP 401 `Invalid venue code`.

## 5. Login URLs

| Audience | URL | How |
|---|---|---|
| Owner / Manager / Admin | https://hostpro-beta.vercel.app/ | Business → Sign In (email + password) |
| Staff | https://hostpro-beta.vercel.app/ | Staff → Sign In (venue code + staff ID + PIN) |
| Customer ordering | https://hostpro-beta.vercel.app/?c=1 | Enter venue code `VV3LRU` |

## 6. Credential status

| Category | Credentials |
|---|---|
| Newly created and verified | Owner, venue code, and all 6 staff accounts above — 12/12 automated checks passed |
| Verified existing | None existed prior to 2026-12-04 |
| Could not be verified | None (the production database itself is not enumerable from outside; no demo accounts existed in any seed, doc, or branch to verify) |

## 7. Security notes

- Passwords and PINs are stored scrypt-hashed in the production database (never plaintext); the values above are shown once in this document.
- No public reset endpoints, backdoors, or hardcoded credentials were introduced. Accounts were created only through the app's standard registration and staff APIs.
- The demo credentials belong solely to the `HostPro Demo` business; they are tenant-scoped and cannot read other venues' data.
- To rotate a staff PIN: sign in as the owner and use the staff PIN management (`PUT /api/staff/set-pin`). To remove the demo tenant entirely: delete the `HostPro Demo` business/organization from the database (no other business is affected).
- Login rate limits (protective, by design): business login 5 attempts / 15 min per email; staff login 8 attempts / 15 min per identity. If you lock yourself out during a demo, wait 15 minutes.
