import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateCalendarFeed } from '@/lib/short-stay/calendar';
import { hashCalendarExportToken } from '@/lib/short-stay/secrets';

type Context = { params: Promise<{ token: string }> };
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: Context) {
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) {
    return NextResponse.json({ error: 'Calendar not found.' }, { status: 404 });
  }
  const record = await db.shortStayExportToken.findFirst({
    where: { tokenHash: hashCalendarExportToken(token), revokedAt: null },
    select: {
      id: true, businessId: true, propertyId: true,
      property: { select: { name: true } },
    },
  });
  if (!record) return NextResponse.json({ error: 'Calendar not found.' }, { status: 404 });

  const [blocks, reservations] = await Promise.all([
    db.shortStayCalendarEvent.findMany({
      where: { businessId: record.businessId, propertyId: record.propertyId, feed: { isActive: true } },
      select: { id: true, startDate: true, endDate: true },
    }),
    db.shortStayReservation.findMany({
      where: { businessId: record.businessId, propertyId: record.propertyId, status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
      select: { id: true, checkIn: true, checkOut: true },
    }),
  ]);

  await db.shortStayExportToken.updateMany({
    where: { id: record.id, revokedAt: null },
    data: { lastUsedAt: new Date() },
  });

  const events = [
    ...blocks.map((item) => ({
      uid: 'block-' + item.id,
      summary: 'Unavailable',
      startDate: item.startDate.toISOString().slice(0, 10),
      endDate: item.endDate.toISOString().slice(0, 10),
    })),
    ...reservations.map((item) => ({
      uid: 'stay-' + item.id,
      summary: 'Unavailable',
      startDate: item.checkIn.toISOString().slice(0, 10),
      endDate: item.checkOut.toISOString().slice(0, 10),
    })),
  ];
  const body = generateCalendarFeed(events, record.property.name);
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hostpro-availability.ics"',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
