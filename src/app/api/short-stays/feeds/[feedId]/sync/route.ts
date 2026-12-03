import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-auth';
import { db } from '@/lib/db';
import { syncShortStayCalendarFeed } from '@/lib/short-stay/sync';

export const runtime = 'nodejs';
export const maxDuration = 60;

type Context = { params: Promise<{ feedId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { feedId } = await context.params;
  const feed = await db.shortStayCalendarFeed.findFirst({
    where: { id: feedId, businessId: session!.businessId },
    select: { id: true },
  });
  if (!feed) return NextResponse.json({ error: 'Calendar feed not found.' }, { status: 404 });

  const result = await syncShortStayCalendarFeed(feedId, session!.businessId);
  if (result.skipped) return NextResponse.json(result, { status: 409 });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
