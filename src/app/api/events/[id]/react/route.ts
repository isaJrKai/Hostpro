import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'

const VALID_EMOJIS = ['🔥', '🎉', '❤️']

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const { id } = await params
    const body = await request.json()
    const { emoji } = body

    if (!emoji || !VALID_EMOJIS.includes(emoji)) {
      return NextResponse.json({ error: 'Invalid emoji. Use 🔥, 🎉, or ❤️' }, { status: 400 })
    }

    const existing = await db.event.findFirst({ where: { id, businessId: ctx.businessId! } })
    if (!existing) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    let reactions: Record<string, number> = {}
    try {
      reactions = JSON.parse(existing.reactions)
    } catch {
      reactions = {}
    }

    reactions[emoji] = (reactions[emoji] || 0) + 1

    const event = await db.event.update({
      where: { id },
      data: { reactions: JSON.stringify(reactions) },
    })

    return NextResponse.json({ reactions })
  } catch (error) {
    console.error('Error reacting to event:', error)
    return NextResponse.json({ error: 'Failed to react' }, { status: 500 })
  }
}