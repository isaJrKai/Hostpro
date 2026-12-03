-- Keep the loyalty stamp ledger tenant-safe and preserve its source sale.
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_id_businessId_key" UNIQUE ("id", "businessId");

ALTER TABLE "LoyaltyRule"
  ADD CONSTRAINT "LoyaltyRule_id_businessId_key" UNIQUE ("id", "businessId");

ALTER TABLE "CustomerLoyalty"
  ADD CONSTRAINT "CustomerLoyalty_id_businessId_ruleId_key"
  UNIQUE ("id", "businessId", "ruleId");

CREATE TABLE "LoyaltyStamp" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "customerLoyaltyId" TEXT NOT NULL,
  "ruleId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "stampedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LoyaltyStamp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LoyaltyStamp_businessId_orderId_ruleId_key"
  ON "LoyaltyStamp"("businessId", "orderId", "ruleId");

CREATE INDEX "LoyaltyStamp_businessId_customerLoyaltyId_createdAt_idx"
  ON "LoyaltyStamp"("businessId", "customerLoyaltyId", "createdAt");

CREATE INDEX "LoyaltyStamp_ruleId_idx" ON "LoyaltyStamp"("ruleId");

ALTER TABLE "LoyaltyStamp"
  ADD CONSTRAINT "LoyaltyStamp_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LoyaltyStamp"
  ADD CONSTRAINT "LoyaltyStamp_customerLoyaltyId_businessId_ruleId_fkey"
  FOREIGN KEY ("customerLoyaltyId", "businessId", "ruleId")
  REFERENCES "CustomerLoyalty"("id", "businessId", "ruleId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LoyaltyStamp"
  ADD CONSTRAINT "LoyaltyStamp_ruleId_businessId_fkey"
  FOREIGN KEY ("ruleId", "businessId")
  REFERENCES "LoyaltyRule"("id", "businessId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LoyaltyStamp"
  ADD CONSTRAINT "LoyaltyStamp_orderId_businessId_fkey"
  FOREIGN KEY ("orderId", "businessId")
  REFERENCES "Order"("id", "businessId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
