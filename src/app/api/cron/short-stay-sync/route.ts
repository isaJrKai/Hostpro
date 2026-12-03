import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { syncShortStayCalendarFeed } from '@/lib/short-stay/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  const received = request.headers.get('authorization')?.replace(/^Bearer\\s+/i, '') ?? '';
  if (!expected || !received) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  try {
    const now = new Date();
    const due = await db.shortStayCalendarFeed.findMany({
      where: {
        isActive: true,
        nextSyncAt: { lte: now },
        OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lt: now } }],
      },
      select: { id: true, businessId: true },
      orderBy: { nextSyncAt: 'asc' },
      take: 4,
    });

    let synced = 0, failed = 0, skipped = 0, imported = 0, conflicts = 0;
    // Small batches bound database connections and outbound requests.
    for (let index = 0; index < due.length; index += 4) {
      const batch = await Promise.all(due.slice(index, index + 4).map((feed) =>
        syncShortStayCalendarFeed(feed.id, feed.businessId)
      ));
      for (const result of batch) {
        if (result.skipped) skipped += 1;
        else if (!result.ok) failed += 1;
        else {
          synced += 1;
          imported += result.imported ?? 0;
          conflicts += result.conflicts ?? 0;
        }
      }
    }
    return NextResponse.json({ scanned: due.length, synced, failed, skipped, imported, conflicts }, {
      headers: { 'cache-control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'Short-stay calendar worker failed.' }, { status: 500 });
  }
}
