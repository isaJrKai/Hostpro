import { NextRequest, NextResponse } from 'next/server'
import { validateSession } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.replace(/^Bearer\\s+/i, '')

    if (!token) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const session = await validateSession(token)

    if (!session) {
      return NextResponse.json({ error: 'Session expired or invalid' }, { status: 401 })
    }

    return NextResponse.json({ session })
  } catch (error) {
    console.error('Session validation error:', error)
    return NextResponse.json({ error: 'Session validation failed' }, { status: 500 })
  }
}