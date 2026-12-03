-- HostPro Phase 1 security migration (2026-12-03)
-- Applies the schema.prisma changes from this branch to a database that
-- already holds data. A FRESH database does not need this file: run
-- `npm run db:push` (or `npx prisma db push`) and everything below is
-- created automatically.
--
-- What it does (safe on existing data unless noted):
--   1. Adds the nullable Order.trackingToken column with a unique index.
--   2. Converts four GLOBALLY unique single-column indexes into
--      per-business composite uniques, so two businesses can each have
--      ORD-...-0001, Room 101, and staff code EMP0001.
--
-- IMPORTANT: step 2 will FAIL if the same value already exists in the same
-- table even for DIFFERENT businesses (e.g. business A and B both have
-- Room 101). On a single-business or fresh database this cannot happen.
-- If it happens, resolve the duplicates first, then re-run.

BEGIN;

-- 1. Order tracking token (random, unique; nullable for orders created before this change)
ALTER TABLE "Order" ADD COLUMN "trackingToken" TEXT;
CREATE UNIQUE INDEX "Order_trackingToken_key" ON "Order"("trackingToken");

-- 2a. Order numbers: unique per business instead of globally
DROP INDEX "Order_orderNumber_key";
CREATE UNIQUE INDEX "Order_businessId_orderNumber_key" ON "Order"("businessId", "orderNumber");

-- 2b. Bill numbers: unique per business instead of globally
DROP INDEX "Bill_billNumber_key";
CREATE UNIQUE INDEX "Bill_businessId_billNumber_key" ON "Bill"("businessId", "billNumber");

-- 2c. Room numbers: unique per business instead of globally
DROP INDEX "Room_number_key";
CREATE UNIQUE INDEX "Room_businessId_number_key" ON "Room"("businessId", "number");

-- 2d. Staff codes: unique per business instead of globally
DROP INDEX "Staff_staffCode_key";
CREATE UNIQUE INDEX "Staff_businessId_staffCode_key" ON "Staff"("businessId", "staffCode");

COMMIT;
