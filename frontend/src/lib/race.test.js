import { describe, expect, it } from 'vitest'
import { compareRuns, decodeRace, encodeRace, encodeRun, isOutAt, raceCourse, scoreAt } from './race'

const puzzles = Array.from({ length: 3000 }, (_, i) => ({ id: `p${String(i).padStart(4, '0')}`, rating: 500 + ((i * 37) % 2600) }))
const run = [
  { solved: true, at: 4200 },
  { solved: false, at: 11000 },
  { solved: true, at: 179900 },
]
const link = (over = {}) => encodeRace({ seed: 12345, course: raceCourse(puzzles, 12345), name: 'Zoë 🐴', run, ...over })

describe('raceCourse', () => {
  it('is the same for the same seed, whatever order the puzzles are in', () => {
    expect(raceCourse([...puzzles].reverse(), 7)).toEqual(raceCourse(puzzles, 7))
    expect(raceCourse(puzzles, 8)).not.toEqual(raceCourse(puzzles, 7))
  })
  it('gets harder and never repeats', () => {
    const course = raceCourse(puzzles, 7)
    expect(new Set(course.map((p) => p.id)).size).toBe(60)
    expect(course[0].rating).toBeLessThan(850)
    expect(course[30].rating).toBeGreaterThan(2300)
  })
})

describe('race links', () => {
  it('carry the puzzles, the name and the run', () => {
    const race = decodeRace(link(), puzzles)
    expect(race.name).toBe('Zoë 🐴')
    expect(race.run).toEqual(run)
    expect(race.course).toEqual(raceCourse(puzzles, 12345))
  })
  it('stay safe to paste anywhere, and work without a name or a solve', () => {
    expect(link()).toMatch(/^[\w.-]+\w$/)
    expect(link({ name: '', run: [] })).toMatch(/^[\w.-]+\w$/)
    expect(decodeRace(link({ name: '', run: [] }), puzzles)).toMatchObject({ name: 'Your friend', run: [] })
  })
  it('are refused when broken, cheeky or from other puzzles', () => {
    for (const bad of ['', 'x', undefined, link().slice(0, -9) + '!', link() + '.x', link().replace(/^1/, '2')]) expect(decodeRace(bad, puzzles)).toBe(null)
    expect(decodeRace(link({ run: Array(61).fill({ solved: true, at: 100 }) }), puzzles)).toBe(null)
    expect(decodeRace(link({ run: [{ solved: true, at: 999000 }] }), puzzles)).toBe(null)
    expect(decodeRace(link(), puzzles.slice(0, 900))).toBe(null)
  })
})

describe('comparing runs', () => {
  it('counts solves first, then who got there sooner', () => {
    const quick = [{ solved: true, at: 1000 }]
    const slow = [{ solved: true, at: 2000 }]
    expect(compareRuns(run, quick)).toBeGreaterThan(0)
    expect(compareRuns(slow, quick)).toBeLessThan(0)
    expect(compareRuns(quick, quick)).toBe(0)
  })
  it('knows how a run stood along the way', () => {
    expect([0, 4200, 20000, 180000].map((ms) => scoreAt(run, ms))).toEqual([0, 1, 1, 2])
    expect(isOutAt(run, 180000)).toBe(false)
  })
  it('stores tenths of a second', () => {
    expect(encodeRun(run)).toBe('S16M1wS1ax')
  })
})
