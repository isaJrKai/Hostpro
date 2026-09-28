# Task 6: Multi-Tenancy Bug Fixes — businessId Scoping

## Summary
Added proper `businessId` scoping to 23 API route files to prevent cross-tenant data leaks. All Prisma queries now filter by the authenticated user's business context.

## Pattern Used
- **Authenticated routes**: `const { session, response } = await requireAuth(request)` → use `session.businessId`
- **Public/customer routes**: `const ctx = await resolveBusinessContext(request)` → use `ctx.businessId!`
- **findUnique → findFirst**: Changed `findUnique({ where: { id } })` to `findFirst({ where: { id, businessId } })` with null checks for 404 responses

## Files Modified (23 total)

| # | File | Changes |
|---|------|---------|
| 1 | `src/app/api/delivery/route.ts` | GET: added `businessId` to where. POST: added `businessId` to order number query + create data |
| 2 | `src/app/api/delivery/[id]/route.ts` | PUT: `findUnique` → `findFirst` with businessId |
| 3 | `src/app/api/events/route.ts` | GET: added `where: { businessId }`. POST: added `businessId` to create data |
| 4 | `src/app/api/events/[id]/route.ts` | PUT/DELETE: `findUnique` → `findFirst` with businessId |
| 5 | `src/app/api/events/[id]/rsvp/route.ts` | Added `resolveBusinessContext`, event lookup scoped by businessId for both POST and GET |
| 6 | `src/app/api/events/[id]/react/route.ts` | Added `resolveBusinessContext`, event lookup scoped by businessId |
| 7 | `src/app/api/promotions/route.ts` | GET: `businessId` in where. POST: `businessId` in create data |
| 8 | `src/app/api/promotions/[id]/route.ts` | PUT/DELETE: `findUnique` → `findFirst` with businessId |
| 9 | `src/app/api/loyalty/route.ts` | GET: added `businessId` to rules query. POST: added `businessId` to rule lookup |
| 10 | `src/app/api/loyalty/rules/route.ts` | GET: `where: { businessId }`. POST: `businessId` in create data |
| 11 | `src/app/api/loyalty/rules/[id]/route.ts` | PUT/DELETE: added businessId existence check before update/delete |
| 12 | `src/app/api/loyalty/lookup/route.ts` | Added `resolveBusinessContext`, query filtered by `rule: { businessId }` |
| 13 | `src/app/api/loyalty/redeem/route.ts` | Rule lookup scoped by businessId |
| 14 | `src/app/api/ads/route.ts` | GET: `where: { businessId }`. POST: `businessId` in create data |
| 15 | `src/app/api/ads/[id]/route.ts` | PUT/DELETE: `findUnique` → `findFirst` with businessId |
| 16 | `src/app/api/flash-sale/route.ts` | GET: `businessId` in where. POST: `businessId` in updateMany + create |
| 17 | `src/app/api/flash-sale/[id]/route.ts` | PUT/DELETE: `findUnique` → `findFirst` with businessId |
| 18 | `src/app/api/flash-sale/active/route.ts` | Added `resolveBusinessContext`, query filtered by businessId |
| 19 | `src/app/api/kudos/route.ts` | Staff lookup scoped by businessId |
| 20 | `src/app/api/settings/route.ts` | Added `resolveBusinessContext`, business query filtered by id |
| 21 | `src/app/api/onboarding/route.ts` | GET: added `resolveBusinessContext`. POST: business check scoped to session.businessId |
| 22 | `src/app/api/orders/route.ts` | Table validation query scoped by businessId |
| 23 | `src/app/api/orders/[id]/route.ts` | Table validation query scoped by businessId |

## Verification
- `bun run lint` passed with no errors
- Dev server compiled successfully with no type errors
