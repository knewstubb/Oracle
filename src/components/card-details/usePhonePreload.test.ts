import { describe, it, expect } from 'vitest'
import { nearestFirst, runLimited } from './usePhonePreload'

describe('phone preload scheduling', () => {
  it('orders cards nearest the current one first', () => {
    expect(nearestFirst([10, 11, 12, 13, 14], 2)).toEqual([12, 11, 13, 10, 14])
  })

  it('never runs more than the limit at once and stops when cancelled', async () => {
    let live = 0
    let peak = 0
    let done = 0
    let stop = false
    const tasks = Array.from({ length: 10 }, () => async () => {
      live++; peak = Math.max(peak, live)
      await new Promise((r) => setTimeout(r, 1))
      live--; done++
      if (done === 4) stop = true
    })
    await runLimited(tasks, 2, () => stop)
    expect(peak).toBe(2)
    expect(done).toBeLessThan(10)
  })
})
