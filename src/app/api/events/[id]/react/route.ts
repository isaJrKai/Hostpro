import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod/v4'

const VALID_EMOJIS = ['🔥', '🎉', '❤️'] as const
const reactionSchema = z.object({ emoji: z.enum(VALID_EMOJIS) }).strict()

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const { id } = await params
    const parsed = reactionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid reaction' }, { status: 400 })
    }

    const ip = getClientIp(request)
    if (!(await checkRateLimit(`event-react:${ctx.businessId}:${id}:${ip}`, 20, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many reactions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
      )
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await db.event.findFirst({
        where: { id, businessId: ctx.businessId!, isActive: true },
        select: { id: true, reactions: true },
      })
      if (!existing) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

      let reactions: Record<string, number> = {}
      try {
        const parsedReactions: unknown = JSON.parse(existing.reactions)
        if (parsedReactions && typeof parsedReactions === 'object' && !Array.isArray(parsedReactions)) {
          reactions = Object.fromEntries(
            Object.entries(parsedReactions).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)),
          )
        }
      } catch {
        reactions = {}
      }

      const emoji = parsed.data.emoji
      const nextReactions = { ...reactions, [emoji]: (reactions[emoji] ?? 0) + 1 }
      const updated = await db.event.updateMany({
        where: { id, businessId: ctx.businessId!, reactions: existing.reactions },
        data: { reactions: JSON.stringify(nextReactions) },
      })
      if (updated.count === 1) return NextResponse.json({ reactions: nextReactions })
    }

    return NextResponse.json({ error: 'Reaction could not be recorded. Please retry.' }, { status: 409 })
  } catch (error) {
    console.error('Error reacting to event:', error)
    return NextResponse.json({ error: 'Failed to react' }, { status: 500 })
  }
}
