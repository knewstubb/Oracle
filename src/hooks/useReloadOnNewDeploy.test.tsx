import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useReloadOnNewDeploy } from './useReloadOnNewDeploy'

function setup(running: string | undefined, live: string | null, client = new QueryClient()) {
  const getLiveBuild = vi.fn().mockResolvedValue(live)
  const reload = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  renderHook(() => useReloadOnNewDeploy(running, { getLiveBuild, reload, minIntervalMs: 0 }), { wrapper })
  return { getLiveBuild, reload }
}

function show() {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useReloadOnNewDeploy', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reloads when the app is shown again and a newer version is live', async () => {
    const { reload } = setup('old', 'new')
    show()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  })

  it('does not reload when the live version is the one running', async () => {
    const { getLiveBuild, reload } = setup('same', 'same')
    show()
    await waitFor(() => expect(getLiveBuild).toHaveBeenCalled())
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload while a save is in progress', async () => {
    const client = new QueryClient()
    vi.spyOn(client, 'isMutating').mockReturnValue(1)
    const { getLiveBuild, reload } = setup('old', 'new', client)
    show()
    await waitFor(() => expect(getLiveBuild).toHaveBeenCalled())
    expect(reload).not.toHaveBeenCalled()
  })

  it('never checks when the running version is unknown (local dev)', () => {
    const { getLiveBuild } = setup(undefined, 'new')
    show()
    expect(getLiveBuild).not.toHaveBeenCalled()
  })
})
