-- Criteria Pay foundation: business-scoped payment attempts with idempotency.
CREATE TABLE "PaymentAttempt" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "billId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'CRITERIA',
  "channel" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'UGX',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "idempotencyKey" TEXT NOT NULL,
  "providerReference" TEXT,
  "customerPhone" TEXT,
  "checkoutUrl" TEXT,
  "failureCode" TEXT,
  "failureMessage" TEXT,
  "requestedBy" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentAttempt_businessId_idempotencyKey_key"
  ON "PaymentAttempt"("businessId", "idempotencyKey");
CREATE UNIQUE INDEX "PaymentAttempt_provider_providerReference_key"
  ON "PaymentAttempt"("provider", "providerReference");
CREATE INDEX "PaymentAttempt_businessId_status_createdAt_idx"
  ON "PaymentAttempt"("businessId", "status", "createdAt");
CREATE INDEX "PaymentAttempt_billId_status_idx"
  ON "PaymentAttempt"("billId", "status");

ALTER TABLE "PaymentAttempt"
  ADD CONSTRAINT "PaymentAttempt_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentAttempt"
  ADD CONSTRAINT "PaymentAttempt_billId_fkey"
  FOREIGN KEY ("billId") REFERENCES "Bill"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
