# Short-stay operations and channel setup

## What the integration supports

HostPro treats each short-stay home or apartment as its own property, separate
from hotel room inventory. A property can have multiple inbound iCal feeds
(Airbnb, Booking.com, Vrbo or another iCal provider), direct HostPro guest
reservations, and revocable outbound calendar links.

Inbound feeds are availability snapshots. HostPro does not import guest names,
emails, phone numbers or provider reservation notes from iCal. External calendar
events are stored as generic blocked dates. A failed refresh never deletes the
last successful snapshot. Overlaps between an imported block and a HostPro
reservation are surfaced as a sync conflict for operator review.

This is iCal calendar exchange, not an official Airbnb or Booking.com partner
API. Provider polling is delayed and iCal does not provide real-time booking
webhooks, full guest profiles, messaging, payouts, fees, listing edits or
reservation lifecycle actions. Do not advertise this as guaranteed
double-booking prevention across channels.

## Required deployment secrets

Set these in the Vercel project before accepting calendar-feed URLs:

- `SHORT_STAY_FEED_ENCRYPTION_KEY`: a base64-encoded 32-byte key. Generate
  with `openssl rand -base64 32`. Store it as a Vercel secret; never commit it.
- `CRON_SECRET`: a long random bearer secret used by the protected sync route.
  Generate separately with `openssl rand -base64 32`.

The same `CRON_SECRET` is stored as the Cloudflare Worker secret binding
`HOSTPRO_CRON_SECRET`. Keep both copies synchronized when rotating the value.
Do not add either value to source control or expose it in logs.

If the encryption key is missing, HostPro refuses to save feed URLs. Feed URLs
are encrypted with AES-256-GCM; only a SHA-256 digest is stored separately for
duplicate detection. Rotating this key requires a planned re-encryption
migration before the old key is removed.

## Scheduled synchronization (free Cloudflare Cron Trigger)

The production scheduler is the Cloudflare Worker
`hostpro-short-stay-sync`. Its Cron Trigger runs every ten minutes:

    */10 * * * *

The Worker calls:

    GET https://hostpro-beta.vercel.app/api/cron/short-stay-sync
    Authorization: Bearer <CRON_SECRET>

The secret is stored in Cloudflare as `HOSTPRO_CRON_SECRET`, not in the Worker
source. The Worker fails its invocation when HostPro returns a non-2xx response
or reports one or more failed feeds. It logs only aggregate sync counts.

The Worker source and Wrangler configuration are kept in
`infra/cloudflare/hostpro-short-stay-sync/`. Deploy updates with Wrangler and
set the secret separately:

    wrangler secret put HOSTPRO_CRON_SECRET

The endpoint is not public without its bearer credential. The route is bounded
to four due feeds per run and processes at most four concurrently. Each feed
has a database lease to prevent duplicate work. It reports only aggregate
counts and never returns feed URLs.

A successful sync sets the next due time from each feed's configured interval.
On error, HostPro preserves existing imported blocks and retries after a short
backoff. Monitor Worker invocation failures and HostPro feed status for failed,
conflicted or persistently stale `lastSyncedAt` values.

## Connecting a channel

1. Create a short-stay property in HostPro.
2. In the channel's calendar settings, export its iCal (.ics) URL.
3. Add that URL to the property as an inbound feed and select the channel.
4. Configure turnover buffers only when they match the property's actual
   cleaning and turnover policy.
5. Trigger a first sync and confirm the imported dates in HostPro.
6. Create a HostPro outbound calendar link for the property and import that
   link into the channel's calendar settings.
7. Confirm both directions by testing a safe future date on each side.

The outbound calendar includes only generic unavailable events. It never
exposes guest identity or reservation notes. A token is shown only once when
created; revoke and replace it if lost or shared unintentionally.

## API surface

- GET and POST /api/short-stays/properties
- GET and PATCH /api/short-stays/properties/:propertyId
- GET and POST /api/short-stays/properties/:propertyId/feeds
- PATCH and DELETE /api/short-stays/feeds/:feedId
- POST /api/short-stays/feeds/:feedId/sync
- GET and POST /api/short-stays/reservations
- GET, POST and DELETE /api/short-stays/properties/:propertyId/export-token
- GET /api/public/short-stay-calendar/:token
- GET /api/cron/short-stay-sync (bearer protected)

All authenticated records are scoped to the active business. The public export
endpoint is token-scoped and emits availability only.

## Database rollout

The migrations add short-stay tables and PostgreSQL no-overlap triggers. They
also add an overlap trigger for existing hotel room reservations. Apply through
the repository's reviewed Prisma migration deployment process after CI passes.
Do not use prisma db push against the production database for this change.

The application uses transaction-scoped advisory locks for room and short-stay
availability checks. The database triggers provide an additional guard for
short-stay and room reservation writes that bypass the API.
