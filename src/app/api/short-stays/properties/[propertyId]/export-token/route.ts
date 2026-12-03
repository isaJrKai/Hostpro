import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { hashCalendarExportToken } from '@/lib/short-stay/secrets';

type Context = { params: Promise<{ propertyId: string }> };
const schema = z.object({ label: z.string().trim().min(2).max(80).default('External calendar') }).strict();

export async function GET(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { propertyId } = await context.params;
  const property = await db.shortStayProperty.findFirst({ where: { id: propertyId, businessId: session!.businessId }, select: { id: true } });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
  const tokens = await db.shortStayExportToken.findMany({
    where: { propertyId, businessId: session!.businessId },
    select: { id: true, label: true, createdAt: true, lastUsedAt: true, revokedAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(tokens);
}

export async function POST(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { propertyId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid calendar token label.' }, { status: 400 });
  const property = await db.shortStayProperty.findFirst({ where: { id: propertyId, businessId: session!.businessId }, select: { id: true } });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });

  const token = randomBytes(32).toString('base64url');
  const record = await db.shortStayExportToken.create({
    data: { propertyId, businessId: session!.businessId, tokenHash: hashCalendarExportToken(token), label: parsed.data.label },
    select: { id: true, label: true, createdAt: true },
  });
  const calendarUrl = new URL('/api/public/short-stay-calendar/' + token, request.nextUrl.origin).toString();
  return NextResponse.json({ ...record, token, calendarUrl }, { status: 201 });
}

export async function DELETE(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { propertyId } = await context.params;
  const body = await request.json().catch(() => null) as { tokenId?: unknown } | null;
  if (!body || typeof body.tokenId !== 'string' || body.tokenId.length > 64) {
    return NextResponse.json({ error: 'A valid tokenId is required.' }, { status: 400 });
  }
  const updated = await db.shortStayExportToken.updateMany({
    where: { id: body.tokenId, propertyId, businessId: session!.businessId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return updated.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Active calendar token not found.' }, { status: 404 });
}
