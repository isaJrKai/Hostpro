ALTER TABLE "Bill"
  ADD COLUMN "sourceOrderId" TEXT,
  ADD COLUMN "paymentReference" TEXT,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "paidBy" TEXT;

CREATE UNIQUE INDEX "Bill_sourceOrderId_key" ON "Bill"("sourceOrderId");

ALTER TABLE "Bill"
  ADD CONSTRAINT "Bill_sourceOrderId_fkey"
  FOREIGN KEY ("sourceOrderId") REFERENCES "Order"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
