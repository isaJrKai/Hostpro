DROP INDEX IF EXISTS "CustomerLoyalty_customerPhone_ruleId_key";
CREATE UNIQUE INDEX "CustomerLoyalty_businessId_customerPhone_ruleId_key"
  ON "CustomerLoyalty"("businessId", "customerPhone", "ruleId");
