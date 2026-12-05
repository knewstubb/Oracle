import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'

export const DEPLOY_CHECK_MIN_INTERVAL_MS = 60_000

async function fetchLiveBuild(): Promise<string | null> {
  const res = await fetch('/api/app-version', { cache: 'no-store' })
  if (!res.ok) return null
  const body = (await res.json()) as { build?: unknown }
  return typeof body.build === 'string' && body.build ? body.build : null
}

function reloadPage() {
  window.location.reload()
}

/**
 * The iPhone home-screen app resumes the page it had in memory instead of reloading it, so after a
 * deploy it can keep running old code indefinitely. When the app is shown again, ask which version
 * is live and reload once if it differs from the one running. Skipped while a save is in progress.
 */
export function useReloadOnNewDeploy(
  runningBuild: string | undefined = process.env.NEXT_PUBLIC_BUILD_ID,
  {
    getLiveBuild = fetchLiveBuild,
    reload = reloadPage,
    minIntervalMs = DEPLOY_CHECK_MIN_INTERVAL_MS,
  }: { getLiveBuild?: () => Promise<string | null>; reload?: () => void; minIntervalMs?: number } = {}
) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!runningBuild) return
    let lastCheck = Number.NEGATIVE_INFINITY
    let reloading = false

    const check = async () => {
      if (reloading || document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastCheck < minIntervalMs) return
      lastCheck = now
      let live: string | null
      try {
        live = await getLiveBuild()
      } catch {
        return
      }
      if (!live || live === runningBuild || queryClient.isMutating() > 0) return
      reloading = true
      reload()
    }

    const onShow = () => void check()
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('pageshow', onShow)
    window.addEventListener('focus', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('focus', onShow)
    }
  }, [queryClient, runningBuild, getLiveBuild, reload, minIntervalMs])
}
