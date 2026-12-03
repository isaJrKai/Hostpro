-- Short-stay property management foundation.
-- Imported iCal blocks remain separate from HostPro guest reservations.

CREATE TABLE "ShortStayProperty" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "address" TEXT,
  "timezone" TEXT NOT NULL DEFAULT 'UTC',
  "maxGuests" INTEGER NOT NULL DEFAULT 2,
  "baseNightlyRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "cleaningFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "amenities" TEXT NOT NULL DEFAULT '[]',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShortStayProperty_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShortStayProperty_maxGuests_check" CHECK ("maxGuests" BETWEEN 1 AND 100),
  CONSTRAINT "ShortStayProperty_rates_check" CHECK ("baseNightlyRate" >= 0 AND "cleaningFee" >= 0)
);
CREATE UNIQUE INDEX "ShortStayProperty_id_businessId_key" ON "ShortStayProperty"("id", "businessId");
CREATE UNIQUE INDEX "ShortStayProperty_businessId_name_key" ON "ShortStayProperty"("businessId", "name");
CREATE INDEX "ShortStayProperty_businessId_isActive_idx" ON "ShortStayProperty"("businessId", "isActive");
ALTER TABLE "ShortStayProperty" ADD CONSTRAINT "ShortStayProperty_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ShortStayCalendarFeed" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "platform" TEXT NOT NULL DEFAULT 'OTHER',
  "label" TEXT NOT NULL,
  "urlCiphertext" TEXT NOT NULL,
  "urlHash" TEXT NOT NULL,
  "bufferBeforeDays" INTEGER NOT NULL DEFAULT 0,
  "bufferAfterDays" INTEGER NOT NULL DEFAULT 0,
  "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 15,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastStatus" TEXT NOT NULL DEFAULT 'NEVER_SYNCED',
  "lastError" TEXT,
  "lastAttemptAt" TIMESTAMP(3),
  "lastSyncedAt" TIMESTAMP(3),
  "nextSyncAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "syncLeaseUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShortStayCalendarFeed_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShortStayCalendarFeed_buffers_check" CHECK ("bufferBeforeDays" BETWEEN 0 AND 30 AND "bufferAfterDays" BETWEEN 0 AND 30),
  CONSTRAINT "ShortStayCalendarFeed_interval_check" CHECK ("syncIntervalMinutes" BETWEEN 10 AND 1440)
);
CREATE UNIQUE INDEX "ShortStayCalendarFeed_id_businessId_propertyId_key" ON "ShortStayCalendarFeed"("id", "businessId", "propertyId");
CREATE UNIQUE INDEX "ShortStayCalendarFeed_propertyId_urlHash_key" ON "ShortStayCalendarFeed"("propertyId", "urlHash");
CREATE INDEX "ShortStayCalendarFeed_businessId_isActive_nextSyncAt_idx" ON "ShortStayCalendarFeed"("businessId", "isActive", "nextSyncAt");
CREATE INDEX "ShortStayCalendarFeed_propertyId_isActive_idx" ON "ShortStayCalendarFeed"("propertyId", "isActive");
ALTER TABLE "ShortStayCalendarFeed" ADD CONSTRAINT "ShortStayCalendarFeed_propertyId_businessId_fkey"
  FOREIGN KEY ("propertyId", "businessId") REFERENCES "ShortStayProperty"("id", "businessId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ShortStayCalendarEvent" (
  "id" TEXT NOT NULL,
  "feedId" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "externalUid" TEXT NOT NULL,
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "isConflict" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShortStayCalendarEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShortStayCalendarEvent_range_check" CHECK ("endDate" > "startDate")
);
CREATE UNIQUE INDEX "ShortStayCalendarEvent_feedId_externalUid_key" ON "ShortStayCalendarEvent"("feedId", "externalUid");
CREATE INDEX "ShortStayCalendarEvent_businessId_propertyId_startDate_endDate_idx"
  ON "ShortStayCalendarEvent"("businessId", "propertyId", "startDate", "endDate");
ALTER TABLE "ShortStayCalendarEvent" ADD CONSTRAINT "ShortStayCalendarEvent_feedId_businessId_propertyId_fkey"
  FOREIGN KEY ("feedId", "businessId", "propertyId")
  REFERENCES "ShortStayCalendarFeed"("id", "businessId", "propertyId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ShortStayReservation" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "guestName" TEXT NOT NULL,
  "guestEmail" TEXT,
  "guestPhone" TEXT,
  "checkIn" DATE NOT NULL,
  "checkOut" DATE NOT NULL,
  "adults" INTEGER NOT NULL DEFAULT 1,
  "children" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
  "source" TEXT NOT NULL DEFAULT 'HOSTPRO',
  "notes" TEXT,
  "nightlyRate" DECIMAL(12,2) NOT NULL,
  "cleaningFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShortStayReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShortStayReservation_range_check" CHECK ("checkOut" > "checkIn"),
  CONSTRAINT "ShortStayReservation_guest_counts_check" CHECK ("adults" BETWEEN 1 AND 20 AND "children" BETWEEN 0 AND 20),
  CONSTRAINT "ShortStayReservation_amounts_check" CHECK ("nightlyRate" >= 0 AND "cleaningFee" >= 0 AND "totalAmount" >= 0)
);
CREATE UNIQUE INDEX "ShortStayReservation_id_businessId_propertyId_key"
  ON "ShortStayReservation"("id", "businessId", "propertyId");
CREATE INDEX "ShortStayReservation_businessId_propertyId_checkIn_checkOut_status_idx"
  ON "ShortStayReservation"("businessId", "propertyId", "checkIn", "checkOut", "status");
ALTER TABLE "ShortStayReservation" ADD CONSTRAINT "ShortStayReservation_propertyId_businessId_fkey"
  FOREIGN KEY ("propertyId", "businessId") REFERENCES "ShortStayProperty"("id", "businessId")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ShortStayExportToken" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT 'External calendar',
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShortStayExportToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ShortStayExportToken_tokenHash_key" ON "ShortStayExportToken"("tokenHash");
CREATE INDEX "ShortStayExportToken_businessId_propertyId_revokedAt_idx"
  ON "ShortStayExportToken"("businessId", "propertyId", "revokedAt");
ALTER TABLE "ShortStayExportToken" ADD CONSTRAINT "ShortStayExportToken_propertyId_businessId_fkey"
  FOREIGN KEY ("propertyId", "businessId") REFERENCES "ShortStayProperty"("id", "businessId")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Advisory-lock based trigger makes the no-overlap rule database-enforced for
-- HostPro reservations. The application sync path takes the same property lock
-- before replacing imported feed blocks.
CREATE OR REPLACE FUNCTION hostpro_enforce_short_stay_no_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" IN ('CONFIRMED', 'CHECKED_IN') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW."businessId" || ':' || NEW."propertyId", 0));

    IF EXISTS (
      SELECT 1 FROM "ShortStayReservation" existing
      WHERE existing."businessId" = NEW."businessId"
        AND existing."propertyId" = NEW."propertyId"
        AND existing."id" <> NEW."id"
        AND existing."status" IN ('CONFIRMED', 'CHECKED_IN')
        AND existing."checkIn" < NEW."checkOut"
        AND existing."checkOut" > NEW."checkIn"
    ) THEN
      RAISE EXCEPTION 'Short-stay dates overlap another active reservation'
        USING ERRCODE = '23P01';
    END IF;

    IF EXISTS (
      SELECT 1 FROM "ShortStayCalendarEvent" blocked
      WHERE blocked."businessId" = NEW."businessId"
        AND blocked."propertyId" = NEW."propertyId"
        AND blocked."startDate" < NEW."checkOut"
        AND blocked."endDate" > NEW."checkIn"
    ) THEN
      RAISE EXCEPTION 'Short-stay dates overlap an imported calendar block'
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ShortStayReservation_no_overlap"
BEFORE INSERT OR UPDATE OF "businessId", "propertyId", "checkIn", "checkOut", "status"
ON "ShortStayReservation"
FOR EACH ROW EXECUTE FUNCTION hostpro_enforce_short_stay_no_overlap();
