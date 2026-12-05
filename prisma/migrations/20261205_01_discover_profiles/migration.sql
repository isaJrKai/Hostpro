CREATE TABLE "DiscoverProfile" (
"id" TEXT NOT NULL,"businessId" TEXT NOT NULL,"slug" TEXT NOT NULL,
"headline" TEXT NOT NULL DEFAULT '',"description" TEXT NOT NULL DEFAULT '',"city" TEXT NOT NULL DEFAULT '',
"region" TEXT,"country" TEXT NOT NULL DEFAULT 'Uganda',"publicAddress" TEXT,"coverImageUrl" TEXT,
"galleryUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],"categories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
"amenities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],"websiteUrl" TEXT,"bookingUrl" TEXT,"contactPhone" TEXT,
"priceLevel" TEXT,"isPublished" BOOLEAN NOT NULL DEFAULT false,"publishedAt" TIMESTAMP(3),
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
CONSTRAINT "DiscoverProfile_pkey" PRIMARY KEY ("id"),
CONSTRAINT "DiscoverProfile_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "DiscoverProfile_businessId_key" ON "DiscoverProfile"("businessId");
CREATE UNIQUE INDEX "DiscoverProfile_slug_key" ON "DiscoverProfile"("slug");
CREATE INDEX "DiscoverProfile_isPublished_country_city_idx" ON "DiscoverProfile"("isPublished","country","city");
CREATE INDEX "DiscoverProfile_isPublished_region_idx" ON "DiscoverProfile"("isPublished","region");
