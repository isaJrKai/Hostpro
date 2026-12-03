-- HostPro Phase 1 security migration (2026-12-03)
-- Part 1: Order tracking token.
-- Applies the schema.prisma changes from this branch to a database that
-- already holds data. A FRESH database does not need this file: run
-- `npm run db:push` (or `npx prisma db push`) and everything below is
-- created automatically.

BEGIN;

-- Order tracking token (random, unique; nullable for orders created before this change)
ALTER TABLE "Order" ADD COLUMN "trackingToken" TEXT;
CREATE UNIQUE INDEX "Order_trackingToken_key" ON "Order"("trackingToken");

COMMIT;
