import { beforeEach, describe, expect, it, vi } from 'vitest'

// In-memory stand-in for the Supabase `user_stats` table.
const server = vi.hoisted(() => ({ rows: {}, failPull: false, failPush: false, pushes: 0, duringPull: null }))
vi.mock('./supabaseClient', () => ({
  supabase: {
    rpc: async () => ({ data: null, error: null }),
    from: () => ({
      select: () => ({
        eq: (_col, id) => ({
          maybeSingle: async () => {
            server.duringPull?.()
            if (server.failPull) return { data: null, error: new Error('offline') }
            return { data: server.rows[id] ? { data: structuredClone(server.rows[id]) } : null, error: null }
          },
        }),
      }),
      upsert: async ({ user_id, data }) => {
        if (server.failPush) return { error: new Error('offline') }
        server.pushes += 1
        server.rows[user_id] = structuredClone(data)
        return { error: null }
      },
    }),
  },
}))

import { getAllPuzzles, loadPuzzles } from './puzzleData'
import { STORAGE_KEY, importStats, loadStats, recordResult, resetStats, setSyncUser, syncNow } from './stats'
import { cleanStats, defaultStats, mergeStats } from './statsMerge'

await loadPuzzles()
const puzzles = getAllPuzzles()
const entry = (id, ts, result = 'solved') => ({ id, ts, result, themes: ['fork'], rating: 1500 })
const blob = (over) => ({ ...defaultStats(), ...over })

beforeEach(() => {
  // Every reading is a second later than the last. On the real clock, solves in
  // a fast test can share a millisecond, leaving no way to tell which is newer.
  let clock = Date.UTC(2026, 0, 1, 12)
  vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000))

  const store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  })
  vi.stubGlobal(
    'FileReader',
    class {
      readAsText(text) {
        this.result = text
        this.onload()
      }
    }
  )
  Object.assign(server, { rows: {}, failPull: false, failPush: false, pushes: 0, duringPull: null })
  setSyncUser(null)
})

describe('mergeStats', () => {
  it('changes nothing when one copy is just an older version of the other', () => {
    for (let i = 0; i < 5; i++) recordResult(puzzles[i], i % 2 ? 'solved' : 'failed')
    const older = loadStats()
    for (let i = 5; i < 12; i++) recordResult(puzzles[i], i % 2 ? 'solved' : 'failed')
    const newer = loadStats()
    expect(mergeStats(newer, older)).toEqual(newer)
    expect(mergeStats(older, newer)).toEqual(newer)
  })

  it('keeps progress from both devices, with the rating from the latest play', () => {
    const a = blob({ solved: 10, failed: 2, rating: 1300, history: [entry('a', 100)], daily: { '2026-01-01': 'solved' } })
    const b = blob({ solved: 8, failed: 5, rating: 1250, history: [entry('b', 200)], daily: { '2026-01-02': 'failed' } })
    const m = mergeStats(a, b)
    expect(m).toMatchObject({ solved: 10, failed: 5, rating: 1250 })
    expect(m.history.map((h) => h.id)).toEqual(['b', 'a'])
    expect(Object.keys(m.daily)).toHaveLength(2)
  })

  it('does not bring back a review puzzle that was retired later', () => {
    const queued = blob({ history: [entry('a', 100, 'failed')], review: { a: { step: 0, due: 1, lapses: 1 } } })
    const retired = blob({ history: [entry('a', 200), entry('a', 100, 'failed')] })
    expect(mergeStats(queued, retired).review).toEqual({})
    expect(mergeStats(retired, queued).review).toEqual({})
  })

  it('lets a later reset win', () => {
    const reset = blob({ resetAt: 500 })
    expect(mergeStats(blob({ solved: 9 }), reset)).toEqual(reset)
  })
})

describe('sync', () => {
  it('never pushes after a failed pull, and recovers on the next sync', async () => {
    server.rows.u1 = blob({ solved: 500, history: [entry('c', 1)] })
    server.failPull = true
    const listener = vi.fn()
    setSyncUser('u1', listener)
    await syncNow()
    recordResult(puzzles[0], 'solved')
    await syncNow()
    expect(server.pushes).toBe(0)
    expect(server.rows.u1.solved).toBe(500)
    expect(listener.mock.lastCall[0].ok).toBe(false)

    server.failPull = false
    await syncNow()
    expect(listener.mock.lastCall[0].ok).toBe(true)
    expect(server.rows.u1.solved).toBe(500)
    expect(server.rows.u1.history).toHaveLength(2)
    expect(loadStats()).toEqual(server.rows.u1)
  })

  it('keeps a solve made while the pull is in flight', async () => {
    server.rows.u1 = blob({ history: [entry('c', 1)], solved: 1 })
    server.duringPull = () => recordResult(puzzles[0], 'solved')
    setSyncUser('u1')
    await syncNow()
    expect(server.rows.u1.history.map((h) => h.id)).toEqual([puzzles[0].id, 'c'])
  })

  it('keeps two accounts on one browser apart', async () => {
    setSyncUser('u1')
    await syncNow()
    server.failPush = true
    recordResult(puzzles[0], 'solved') // never reaches u1's cloud copy
    await syncNow()
    server.failPush = false

    setSyncUser('u2')
    await syncNow()
    expect(server.rows.u2.solved).toBe(0)

    setSyncUser('u1')
    await syncNow()
    expect(server.rows.u1.solved).toBe(1)
  })

  it('resets the account when signed in, but not from an earlier guest reset', async () => {
    server.rows.u1 = blob({ solved: 50, history: [entry('c', 1)] })
    resetStats()
    setSyncUser('u1')
    await syncNow()
    expect(loadStats().solved).toBe(50)

    resetStats()
    await syncNow()
    expect(server.rows.u1.solved).toBe(0)
  })

  it('adds guest progress to an account that was reset before', async () => {
    server.rows.u1 = blob({ resetAt: 5 })
    recordResult(puzzles[0], 'solved')
    setSyncUser('u1')
    await syncNow()
    expect(server.rows.u1.solved).toBe(1)
  })
})

describe('import and damaged data', () => {
  it.each(['{}', '[]', 'null', '42', '{"solved":1}', 'not json'])('rejects %s and keeps current stats', async (text) => {
    recordResult(puzzles[0], 'solved')
    await expect(importStats(text)).rejects.toThrow()
    expect(loadStats().solved).toBe(1)
  })

  it('round-trips a real export', async () => {
    recordResult(puzzles[0], 'failed')
    const exported = loadStats()
    resetStats()
    const imported = await importStats(JSON.stringify(exported))
    expect({ ...imported, resetAt: null }).toEqual(exported)
  })

  it('loads a damaged save without crashing', () => {
    localStorage.setItem(STORAGE_KEY, '{"history":null,"themeRatings":{},"byOpening":{},"review":{"x":null},"solved":3}')
    expect(loadStats()).toMatchObject({ solved: 3, history: [], review: {} })
    expect(cleanStats({ history: [null, { id: 1 }, entry('a', 1)] }).history).toHaveLength(1)
  })

  it('rebuilds theme ratings for saves from before they existed', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ solved: 1, failed: 0, history: [entry('a', 1)] }))
    expect(loadStats().themeRatings.fork).toBeGreaterThan(1200)
  })
})
