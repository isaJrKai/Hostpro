# HostPro short-stay calendar adaptation

## Source and licence

The calendar primitives in `src/lib/short-stay/calendar.ts` are adapted from
[Gribadan/RentTools.io](https://github.com/Gribadan/RentTools.io), distributed
under the MIT licence. The original copyright and permission notice is retained
in `THIRD_PARTY_NOTICES.md`.

## What this first integration delivers

- Strict iCal snapshot parsing with exclusive checkout dates.
- iCal feed generation for HostPro availability exports.
- Calendar buffer calculations with same-day turnover semantics.
- Initial URL input validation that rejects obvious local/private literal hosts,
  credentials, unusual ports, and non-HTTP(S) schemes.
- Focused regression tests using HostPro's existing Bun test runner.

## Deliberate limits

This is a tested calendar-engine foundation, not a finished Airbnb channel
manager. It does not yet fetch remote feeds, persist external events, expose
calendar endpoints, schedule sync, or change HostPro's room-reservation model.

The URL validator is not a complete SSRF defence. Before remote fetching is
implemented, the fetch layer must:
1. Resolve DNS on the server and reject every private, loopback, link-local,
   multicast, reserved, and otherwise non-public address.
2. Pin the validated address for the connection to prevent DNS rebinding.
3. Disable automatic redirects and validate each redirect target from scratch.
4. Enforce response-size, timeout, content-type, and redirect-count limits.
5. Never send cookies, internal credentials, or cloud metadata headers.
6. Keep feed URLs encrypted at rest or otherwise protected as bearer secrets;
   never log full feed URLs or tokens.

## HostPro integration rules

- Keep the existing Business tenant boundary. Every property, room, imported
  event, sync job and export token must be scoped to the authenticated
  `businessId`.
- Use HostPro's PostgreSQL/Prisma stack; do not copy RentTools' SQLite schema.
- Keep hotel reservations and short-stay external calendar events distinct.
  An imported event is a channel block, not automatically a confirmed paid
  HostPro reservation.
- iCal is delayed polling, not real-time channel API integration. Surface last
  successful sync, failure state and staleness; do not promise zero
  double-bookings.
- Build database-level concurrency protection for direct and imported booking
  conflicts before treating this as production-ready.
- Do not copy passport OCR or sensitive document collection as part of this
  calendar foundation.

## Current implementation boundaries

- Hotel room reservations and short-stay property reservations remain separate.
- HostPro records only direct guest details it receives through its own reservation API; imported iCal entries remain generic blocked dates.
- Database migrations add PostgreSQL overlap triggers, while API writes and calendar replacement use matching transaction-scoped advisory locks.
- The cron endpoint is implemented, but a scheduler and deployment secrets still need to be configured in Vercel.
- A product-facing property/calendar UI has not yet been wired into the dashboard navigation.

## Next implementation slice

1. Add the short-stay management UI to HostPro navigation and property calendar.
2. Configure Vercel encryption and cron secrets plus a trusted scheduler.
3. Add integration tests against PostgreSQL for tenant isolation, advisory locks,
   trigger behavior, stale feeds, and rollback under failures.
4. Pursue official channel APIs only if partner credentials and product needs
   justify the additional integration surface.
