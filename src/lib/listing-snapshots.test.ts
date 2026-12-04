import { describe, expect, it, vi } from 'vitest'
import { createListingSnapshots } from './listing-snapshots'

describe('createListingSnapshots', () => {
  it('reuses a snapshot only for the same user and listing, within the time limit', async () => {
    let t = 0
    const snaps = createListingSnapshots<string>({ ttlMs: 1000, now: () => t })
    const load = vi.fn(async () => `read ${load.mock.calls.length}`)

    const first = snaps.get('u1', 'k', null, load)
    expect(await first.value).toBe('read 1')
    expect(await snaps.get('u1', 'k', first.id, load).value).toBe('read 1')
    expect(await snaps.get('u2', 'k', first.id, load).value).toBe('read 2')
    expect(await snaps.get('u1', 'other', first.id, load).value).toBe('read 3')
    t = 1500
    expect(await snaps.get('u1', 'k', first.id, load).value).toBe('read 4')
  })

  it('does not keep a failed read', async () => {
    const snaps = createListingSnapshots<string>()
    const failed = snaps.get('u1', 'k', null, async () => { throw new Error('fetch failed') })
    await expect(failed.value).rejects.toThrow()
    await Promise.resolve()
    expect(await snaps.get('u1', 'k', failed.id, async () => 'fresh').value).toBe('fresh')
  })
})
