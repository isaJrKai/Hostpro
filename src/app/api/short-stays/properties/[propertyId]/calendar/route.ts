import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

type Context = { params: Promise<{ propertyId: string }> };
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function dateOnly(value: string): Date | null {
  if (!DATE_PATTERN.test(value)) return null;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function addDays(date: Date, days: number): Date {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value;
}

export async function GET(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const { propertyId } = await context.params;
  const property = await db.shortStayProperty.findFirst({
    where: { id: propertyId, businessId: session!.businessId },
    select: { id: true },
  });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });

  const today = new Date();
  const from = request.nextUrl.searchParams.get('from') || today.toISOString().slice(0, 10);
  const to = request.nextUrl.searchParams.get('to') || addDays(today, 90).toISOString().slice(0, 10);
  const fromDate = dateOnly(from);
  const toDate = dateOnly(to);
  if (!fromDate || !toDate || toDate <= fromDate || (toDate.getTime() - fromDate.getTime()) / 86_400_000 > 400) {
    return NextResponse.json({ error: 'Choose a valid calendar range of up to 400 days.' }, { status: 400 });
  }

  try {
    const [reservations, blocks] = await Promise.all([
      db.shortStayReservation.findMany({
        where: {
          businessId: session!.businessId,
          propertyId,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
          checkIn: { lt: toDate },
          checkOut: { gt: fromDate },
        },
        select: { id: true, checkIn: true, checkOut: true, guestName: true, status: true, source: true, totalAmount: true },
        orderBy: { checkIn: 'asc' },
        take: 500,
      }),
      db.shortStayCalendarEvent.findMany({
        where: {
          businessId: session!.businessId,
          propertyId,
          startDate: { lt: toDate },
          endDate: { gt: fromDate },
          feed: { isActive: true },
        },
        select: { id: true, startDate: true, endDate: true, isConflict: true, feed: { select: { platform: true, label: true } } },
        orderBy: { startDate: 'asc' },
        take: 1_000,
      }),
    ]);

    return NextResponse.json({
      events: [
        ...reservations.map((item) => ({
          id: item.id,
          type: 'STAY',
          startDate: item.checkIn.toISOString().slice(0, 10),
          endDate: item.checkOut.toISOString().slice(0, 10),
          label: item.guestName,
          status: item.status,
          source: item.source,
          amount: item.totalAmount,
        })),
        ...blocks.map((item) => ({
          id: item.id,
          type: 'BLOCK',
          startDate: item.startDate.toISOString().slice(0, 10),
          endDate: item.endDate.toISOString().slice(0, 10),
          label: item.feed.label,
          platform: item.feed.platform,
          status: item.isConflict ? 'CONFLICT' : 'BLOCKED',
          source: 'EXTERNAL',
        })),
      ],
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load the property calendar.' }, { status: 500 });
  }
}
