import { db } from '@/lib/db';
import { applyCalendarBuffers, parseCalendarFeed } from './calendar';
import { fetchCalendarFeed } from './fetch';
import { decryptFeedUrl } from './secrets';

const LEASE_MS = 90_000;
const MAX_EVENTS = 5_000;

function safeSyncError(): string {
  // Keep provider URLs, DNS answers and low-level network errors out of the DB/UI.
  return 'Calendar provider could not be synced. Check the feed URL and try again.';
}

function dateOnly(value: string): Date {
  return new Date(value + 'T00:00:00.000Z');
}

export interface SyncResult {
  ok: boolean;
  skipped?: boolean;
  imported?: number;
  conflicts?: number;
  error?: string;
}

export async function syncShortStayCalendarFeed(feedId: string, businessId: string): Promise<SyncResult> {
  const startedAt = new Date();
  const leaseUntil = new Date(startedAt.getTime() + LEASE_MS);
  const claimed = await db.shortStayCalendarFeed.updateMany({
    where: {
      id: feedId,
      businessId,
      isActive: true,
      OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lt: startedAt } }],
    },
    data: { syncLeaseUntil: leaseUntil, lastAttemptAt: startedAt, lastStatus: 'SYNCING', lastError: null },
  });
  if (claimed.count !== 1) return { ok: false, skipped: true, error: 'This feed is already syncing or is inactive.' };

  try {
    const feed = await db.shortStayCalendarFeed.findFirst({
      where: { id: feedId, businessId, isActive: true },
      select: {
        id: true, businessId: true, propertyId: true, urlCiphertext: true,
        bufferBeforeDays: true, bufferAfterDays: true, syncIntervalMinutes: true,
      },
    });
    if (!feed) throw new Error('Feed is unavailable.');

    const url = decryptFeedUrl(feed.urlCiphertext);
    const remote = await fetchCalendarFeed(url);
    const parsed = parseCalendarFeed(remote.body);
    if (parsed.length > MAX_EVENTS) throw new Error('Calendar contains too many events.');

    const buffered = applyCalendarBuffers(
      parsed,
      feed.bufferBeforeDays,
      feed.bufferAfterDays,
      feed.id,
    );
    const nextSyncAt = new Date(Date.now() + feed.syncIntervalMinutes * 60_000);
    const lockKey = feed.businessId + ':' + feed.propertyId;

    const result = await db.$transaction(async (tx) => {
      // Same advisory lock as reservation creation. A booking cannot slip
      // between checking the current blocks and replacing the calendar snapshot.
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;
      const currentFeed = await tx.shortStayCalendarFeed.findFirst({
        where: { id: feed.id, businessId: feed.businessId, isActive: true, syncLeaseUntil: leaseUntil },
        select: { id: true },
      });
      if (!currentFeed) throw new Error('Calendar feed changed while syncing.');

      const activeReservations = await tx.shortStayReservation.findMany({
        where: {
          businessId: feed.businessId,
          propertyId: feed.propertyId,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
        },
        select: { checkIn: true, checkOut: true },
      });

      const rows = buffered.map((event) => {
        const startDate = dateOnly(event.startDate);
        const endDate = dateOnly(event.endDate);
        const isConflict = activeReservations.some((reservation) =>
          reservation.checkIn < endDate && reservation.checkOut > startDate
        );
        return {
          feedId: feed.id,
          businessId: feed.businessId,
          propertyId: feed.propertyId,
          externalUid: event.uid,
          startDate,
          endDate,
          isConflict,
        };
      });
      const conflicts = rows.filter((row) => row.isConflict).length;

      // Replace only after download + full parse succeed; failures preserve the
      // last known-good snapshot. Imported events never become guest bookings.
      await tx.shortStayCalendarEvent.deleteMany({ where: { feedId: feed.id, businessId: feed.businessId } });
      if (rows.length) await tx.shortStayCalendarEvent.createMany({ data: rows });
      const updated = await tx.shortStayCalendarFeed.updateMany({
        where: { id: feed.id, businessId: feed.businessId, syncLeaseUntil: leaseUntil },
        data: {
          lastStatus: conflicts ? 'CONFLICT' : 'SUCCESS',
          lastError: conflicts ? 'Some imported dates overlap HostPro reservations. Review the property calendar.' : null,
          lastSyncedAt: new Date(),
          nextSyncAt,
          syncLeaseUntil: null,
        },
      });
      if (updated.count !== 1) throw new Error('Calendar sync lease expired before commit.');
      return { imported: rows.length, conflicts };
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 20_000 });

    return { ok: true, ...result };
  } catch {
    await db.shortStayCalendarFeed.updateMany({
      where: { id: feedId, businessId, syncLeaseUntil: leaseUntil },
      data: {
        lastStatus: 'ERROR',
        lastError: safeSyncError(),
        nextSyncAt: new Date(Date.now() + 5 * 60_000),
        syncLeaseUntil: null,
      },
    }).catch(() => undefined);
    return { ok: false, error: safeSyncError() };
  }
}
