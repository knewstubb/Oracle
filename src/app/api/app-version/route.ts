import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Which deployment is live. The app compares this with the version it is running (see useReloadOnNewDeploy). */
export function GET() {
  return NextResponse.json(
    { build: process.env.VERCEL_GIT_COMMIT_SHA ?? null },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  )
}
