import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

type Context = { params: Promise<{ reservationId: string }> };
const schema = z.object({
  status: z.enum(['CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW']),
}).strict();

const transitions: Record<string, string[]> = {
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['CHECKED_OUT'],
};

export async function PATCH(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const { reservationId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Choose a valid stay status.' }, { status: 400 });

  try {
    const current = await db.shortStayReservation.findFirst({
      where: { id: reservationId, businessId: session!.businessId },
      select: { id: true, businessId: true, propertyId: true, status: true },
    });
    if (!current) return NextResponse.json({ error: 'Stay not found.' }, { status: 404 });
    const nextStatus = parsed.data.status;
    if (!transitions[current.status]?.includes(nextStatus)) {
      return NextResponse.json({ error: 'That stay status transition is not allowed.' }, { status: 409 });
    }

    const updated = await db.$transaction(async (tx) => {
      const lockKey = current.businessId + ':' + current.propertyId;
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;

      const result = await tx.shortStayReservation.updateMany({
        where: {
          id: current.id,
          businessId: session!.businessId,
          status: current.status,
        },
        data: { status: nextStatus },
      });
      if (result.count !== 1) return null;
      return tx.shortStayReservation.findFirst({
        where: { id: current.id, businessId: session!.businessId },
        include: { property: { select: { id: true, name: true, timezone: true } } },
      });
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 10_000 });

    if (!updated) return NextResponse.json({ error: 'This stay was changed by another team member. Refresh and try again.' }, { status: 409 });
    return NextResponse.json(updated);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && ['P2004', 'P2010'].includes(String(error.code))) {
      return NextResponse.json({ error: 'This stay cannot be checked in because its dates are now unavailable.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Unable to update stay status.' }, { status: 500 });
  }
}
