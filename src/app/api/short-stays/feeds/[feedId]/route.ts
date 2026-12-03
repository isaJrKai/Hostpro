import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

type Context = { params: Promise<{ feedId: string }> };
const schema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  bufferBeforeDays: z.number().int().min(0).max(30).optional(),
  bufferAfterDays: z.number().int().min(0).max(30).optional(),
  syncIntervalMinutes: z.number().int().min(10).max(1_440).optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

export async function PATCH(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { feedId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid calendar feed changes.', details: parsed.error.issues }, { status: 400 });

  try {
    const existing = await db.shortStayCalendarFeed.findFirst({
      where: { id: feedId, businessId: session!.businessId },
      select: { id: true, propertyId: true, businessId: true, isActive: true },
    });
    if (!existing) return NextResponse.json({ error: 'Calendar feed not found.' }, { status: 404 });

    const updated = await db.$transaction(async (tx) => {
      const lockKey = existing.businessId + ':' + existing.propertyId;
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;
      const patch = {
        ...parsed.data,
        ...(
          parsed.data.isActive === true ||
          parsed.data.bufferBeforeDays !== undefined ||
          parsed.data.bufferAfterDays !== undefined ||
          parsed.data.syncIntervalMinutes !== undefined
            ? { nextSyncAt: new Date(), syncLeaseUntil: null, lastStatus: 'PENDING', lastError: null }
            : {}
        ),
        ...(parsed.data.isActive === false ? { syncLeaseUntil: null, lastStatus: 'PAUSED', lastError: null } : {}),
      };
      const result = await tx.shortStayCalendarFeed.updateMany({
        where: { id: feedId, businessId: session!.businessId },
        data: patch,
      });
      if (parsed.data.isActive === false) {
        // Disabling a feed means its former blocks no longer constrain dates.
        await tx.shortStayCalendarEvent.deleteMany({ where: { feedId, businessId: session!.businessId } });
      }
      return result.count;
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 10_000 });
    if (!updated) return NextResponse.json({ error: 'Calendar feed not found.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to update calendar feed.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { feedId } = await context.params;
  try {
    const feed = await db.shortStayCalendarFeed.findFirst({
      where: { id: feedId, businessId: session!.businessId },
      select: { id: true, propertyId: true, businessId: true },
    });
    if (!feed) return NextResponse.json({ error: 'Calendar feed not found.' }, { status: 404 });
    await db.$transaction(async (tx) => {
      const lockKey = feed.businessId + ':' + feed.propertyId;
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;
      await tx.shortStayCalendarFeed.deleteMany({ where: { id: feedId, businessId: session!.businessId } });
    }, { isolationLevel: 'Serializable', maxWait: 5_000, timeout: 10_000 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to remove calendar feed.' }, { status: 500 });
  }
}
