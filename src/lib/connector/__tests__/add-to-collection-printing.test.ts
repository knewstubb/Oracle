import { describe, it, expect, vi, beforeEach } from 'vitest'
import { runTool } from '../server'
import { mockDb } from './mock-db'
import { createGateway } from '../write-gateway'
import type { Gateway } from '../write-types'

const lookup = vi.hoisted(() => ({ bySetAndNumber: vi.fn(), byName: vi.fn(), byId: vi.fn() }))
vi.mock('@/lib/card-lookup', () => ({ lookupBySetAndNumber: lookup.bySetAndNumber, lookupByName: lookup.byName, lookupByScryfallId: lookup.byId }))
vi.mock('../../card-data', () => ({ getOwnedPrintingsByNames: async () => new Map() }))

const G = '11111111-2222-4333-8444-555555555555'
const printing = (name: string, id = 'sf-exact') => ({ card: { scryfall_id: id, oracle_id: 'o-1', name, set_code: 'cmm' }, source: 'local' })

function ctx(gateway: Gateway) {
  return { db: mockDb(() => ({ data: [] })).db, userId: 'u1', connectionId: 'c1', clientId: 'cl', clientName: 'Claude', gateway }
}
const realGateway = () => {
  const submit = vi.fn(async () => ({ ok: true, data: { success: true, outcome: 'applied', group_id: G, count: 1 } }))
  const gw = { ...createGateway({} as never), submit, recordReason: vi.fn(async () => ({ ok: true, data: { success: true, stored: true } })) } as unknown as Gateway
  return { gw, submit }
}
const base = { reason: 'Owner showed a photo.', name: 'Sol Ring' }

beforeEach(() => { vi.clearAllMocks() })

describe('add_card_to_collection with set code and collector number', () => {
  it('resolves the exact printing id server-side and adds it with the chosen finish', async () => {
    lookup.bySetAndNumber.mockResolvedValue(printing('Sol Ring'))
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', { ...base, set_code: 'CMM', collector_number: '400', finish: 'foil' })
    expect(r.isError).toBeFalsy()
    expect(lookup.bySetAndNumber).toHaveBeenCalledWith('CMM', '400')
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ action: 'collection_add', payload: expect.objectContaining({ printing_id: 'sf-exact', oracle_id: 'o-1', finish: 'foil' }) }))
  })

  it('refuses when the set and number belong to a different card', async () => {
    lookup.bySetAndNumber.mockResolvedValue(printing('Arcane Signet'))
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', { ...base, set_code: 'cmm', collector_number: '400' })
    expect(r.structuredContent).toMatchObject({ error: { code: 'printing_not_found' } })
    expect(submit).not.toHaveBeenCalled()
  })

  it('refuses when no printing exists for the set and number', async () => {
    lookup.bySetAndNumber.mockResolvedValue({ card: null, source: 'not_found' })
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', { ...base, set_code: 'zzz', collector_number: '1' })
    expect(r.structuredContent).toMatchObject({ error: { code: 'printing_not_found' } })
    expect(submit).not.toHaveBeenCalled()
  })

  it('says the lookup is unavailable (retryable) when the lookup fails, adding nothing', async () => {
    lookup.bySetAndNumber.mockRejectedValue(new Error('down'))
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', { ...base, set_code: 'cmm', collector_number: '400' })
    expect(r.structuredContent).toMatchObject({ error: { code: 'lookup_failed' } })
    expect(submit).not.toHaveBeenCalled()
  })

  it.each([
    [{ set_code: 'cmm' }, 'printing_incomplete'],
    [{ collector_number: '400' }, 'printing_incomplete'],
    [{ set_code: 'cmm', collector_number: '400', printing_id: 'abc' }, 'printing_conflict'],
  ])('refuses an ambiguous request %j', async (extra, code) => {
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', { ...base, ...extra })
    expect(r.structuredContent).toMatchObject({ error: { code } })
    expect(lookup.bySetAndNumber).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
  })

  it('name-only adds still use the default printing lookup', async () => {
    lookup.byName.mockResolvedValue(printing('Sol Ring', 'sf-default'))
    const { gw, submit } = realGateway()
    const r = await runTool(ctx(gw), 'add_card_to_collection', base)
    expect(r.isError).toBeFalsy()
    expect(lookup.bySetAndNumber).not.toHaveBeenCalled()
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ printing_id: 'sf-default', finish: 'nonfoil' }) }))
  })
})
