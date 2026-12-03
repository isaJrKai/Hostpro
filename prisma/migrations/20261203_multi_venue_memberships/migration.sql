CREATE TABLE "BusinessMembership" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'OWNER',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BusinessMembership_pkey" PRIMARY KEY ("id")
);

-- The conflict target must exist before the membership backfill runs.
CREATE UNIQUE INDEX "BusinessMembership_userId_businessId_key"
  ON "BusinessMembership"("userId", "businessId");

ALTER TABLE "Session" ADD COLUMN "businessId" TEXT;

UPDATE "Session" AS s
SET "businessId" = u."businessId"
FROM "User" AS u
WHERE s."userId" = u."id" AND s."businessId" IS NULL;

UPDATE "Session" AS s
SET "businessId" = st."businessId"
FROM "Staff" AS st
WHERE s."staffId" = st."id" AND s."businessId" IS NULL;

DELETE FROM "Session" WHERE "businessId" IS NULL;

INSERT INTO "BusinessMembership" ("id", "userId", "businessId", "role", "isActive", "createdAt", "updatedAt")
SELECT
  'bm_' || substr(md5(u."id" || ':' || u."businessId"), 1, 24),
  u."id",
  u."businessId",
  u."role",
  u."isActive",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User" AS u
ON CONFLICT ("userId", "businessId") DO NOTHING;

ALTER TABLE "Session" ALTER COLUMN "businessId" SET NOT NULL;

ALTER TABLE "BusinessMembership"
  ADD CONSTRAINT "BusinessMembership_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "BusinessMembership_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "BusinessMembership_businessId_role_idx"
  ON "BusinessMembership"("businessId", "role");
CREATE INDEX "Session_businessId_idx" ON "Session"("businessId");

DROP INDEX IF EXISTS "Staff_staffCode_key";
CREATE UNIQUE INDEX "Staff_businessId_staffCode_key" ON "Staff"("businessId", "staffCode");

DROP INDEX IF EXISTS "Order_orderNumber_key";
CREATE UNIQUE INDEX "Order_businessId_orderNumber_key" ON "Order"("businessId", "orderNumber");

DROP INDEX IF EXISTS "Bill_billNumber_key";
CREATE UNIQUE INDEX "Bill_businessId_billNumber_key" ON "Bill"("businessId", "billNumber");

DROP INDEX IF EXISTS "Room_number_key";
CREATE UNIQUE INDEX "Room_businessId_number_key" ON "Room"("businessId", "number");
