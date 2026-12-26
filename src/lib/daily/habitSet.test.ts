import { describe, expect, it } from 'vitest'
import { FIRST_GARDEN, type Garden } from '@/lib/home/garden'
import { dailySetGrid, dailySetSummary, stripTodayPrefix, sunflowerGrid } from './habitSet'

describe('habitSet', () => {
  it('computes 0/4 for fresh first visit', () => {
    const s = dailySetSummary(FIRST_GARDEN, false)
    expect(s.completed).toBe(0)
    expect(s.total).toBe(4)
    expect(s.allDone).toBe(false)
    expect(dailySetGrid(s)).toBe('🌱🌱🌱🌱')
  })

  it('tracks Fence Garden + 3 garden originals accurately', () => {
    const garden: Garden = {
      state: 'in-progress',
      slots: [
        { slug: 'slime-slide', status: 'bloomed' },
        { slug: 'plop-landing', status: 'unplayed' },
        { slug: 'acorn-hop', status: 'bloomed' },
      ],
    }
    const s = dailySetSummary(garden, true)
    expect(s.completed).toBe(3)
    expect(s.total).toBe(4)
    expect(s.allDone).toBe(false)
    expect(dailySetGrid(s)).toBe('🌻🌻🌱🌻')

    const full: Garden = {
      state: 'complete',
      slots: [
        { slug: 'slime-slide', status: 'bloomed' },
        { slug: 'plop-landing', status: 'bloomed' },
        { slug: 'acorn-hop', status: 'bloomed' },
      ],
    }
    const done = dailySetSummary(full, true)
    expect(done.allDone).toBe(true)
    expect(dailySetGrid(done)).toBe('🌻🌻🌻🌻')
  })

  it('builds spoiler-free Sunflower Drop 5-garden emoji strip', () => {
    expect(sunflowerGrid([1, 2, 0, 0, 0])).toBe('🌻🌼🌱🌱🌱')
    expect(sunflowerGrid([0, 0, 0, 0, 0], 0, 1)).toBe('🌻🌱🌱🌱🌱')
    expect(sunflowerGrid([2, 1, 3, 1, 1], 0, 1)).toBe('🌻🌻🌼🌻🌻')
  })

  it('strips duplicate Today’s / Today\'s prefixes cleanly', () => {
    expect(stripTodayPrefix('Today’s Fence Garden')).toBe('Fence Garden')
    expect(stripTodayPrefix("Today's Unblock")).toBe('Unblock')
    expect(stripTodayPrefix('Snake')).toBe('Snake')
  })
})
