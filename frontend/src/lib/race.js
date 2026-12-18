// Puzzle races. Every Rush run comes from a seed, which always gives the same
// puzzles in the same order. A race link holds the seed and somebody's run, so
// a friend can race it at any time and nothing has to be stored on a server.

export const RUN_MS = 3 * 60 * 1000
export const LIVES = 3
// Difficulty climbs with every puzzle attempted, starting easy.
const START_RATING = 700
const RATING_STEP = 60
const LENGTH = 60 // more than anyone can solve in the time
const BANDS = [100, 200, 350, 600, Infinity]
const VERSION = '1'
const MAX_NAME = 20

export const newSeed = () => Math.floor(Math.random() * 2 ** 32)

// A small seeded random number generator (mulberry32).
function randomFrom(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

export function raceCourse(puzzles, seed) {
  const random = randomFrom(seed)
  const sorted = [...puzzles].sort((a, b) => (a.id < b.id ? -1 : 1))
  const used = new Set()
  const course = []
  for (let i = 0; i < Math.min(LENGTH, sorted.length); i++) {
    const rating = START_RATING + i * RATING_STEP
    let near = []
    for (const band of BANDS) {
      near = sorted.filter((p) => !used.has(p.id) && Math.abs(p.rating - rating) <= band)
      if (near.length > 0) break
    }
    const puzzle = near[Math.floor(random() * near.length)]
    used.add(puzzle.id)
    course.push(puzzle)
  }
  return course
}

// Changes if the puzzles do, so an old link is noticed instead of quietly
// giving the two players different puzzles.
function fingerprint(course) {
  let h = 0x811c9dc5
  for (const c of course.map((p) => p.id).join()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return (h >>> 0).toString(36)
}

const toText = (name) => btoa(String.fromCharCode(...new TextEncoder().encode(name))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const fromText = (text) =>
  new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))

// A run is [{ solved, at }], where `at` is the time since the start in ms.
// In a link it's S or M (solved, missed) and the tenths of a second it took.
export function encodeRun(run) {
  let before = 0
  return run
    .map(({ solved, at }) => {
      const now = Math.round(at / 100)
      const took = now - before
      before = now
      return (solved ? 'S' : 'M') + took.toString(36)
    })
    .join('')
}

function decodeRun(text) {
  if (!/^([SM][0-9a-z]{1,3})*$/.test(text)) return null
  let at = 0
  const run = [...text.matchAll(/([SM])([0-9a-z]+)/g)].map(([, kind, took]) => {
    at += parseInt(took, 36) * 100
    return { solved: kind === 'S', at }
  })
  const ok = run.length <= LENGTH && at <= RUN_MS + 2000 && missesOf(run) <= LIVES
  return ok ? run : null
}

export function encodeRace({ seed, course, name, run }) {
  return [VERSION, seed.toString(36), fingerprint(course), toText(name.trim().slice(0, MAX_NAME)), `R${encodeRun(run)}`].join('.')
}

// { seed, course, name, run }, or null if the link is broken or too old.
export function decodeRace(code, puzzles) {
  try {
    const [version, seedText, print, nameText, runText, ...rest] = code.split('.')
    if (version !== VERSION || rest.length > 0 || !/^[0-9a-z]{1,7}$/.test(seedText) || runText[0] !== 'R') return null
    const seed = parseInt(seedText, 36)
    const run = decodeRun(runText.slice(1))
    const course = raceCourse(puzzles, seed)
    if (!run || fingerprint(course) !== print) return null
    return { seed, course, run, name: fromText(nameText).trim().slice(0, MAX_NAME) || 'Your friend' }
  } catch {
    return null
  }
}

export const scoreOf = (run) => run.filter((r) => r.solved).length
const missesOf = (run) => run.length - scoreOf(run)
// How a run stood this long after its start.
export const scoreAt = (run, ms) => scoreOf(run.filter((r) => r.at <= ms))
export const isOutAt = (run, ms) => missesOf(run.filter((r) => r.at <= ms)) >= LIVES

// Above 0 if a beats b. With the same score, whoever got there first wins.
export function compareRuns(a, b) {
  const last = (run) => run.filter((r) => r.solved).at(-1)?.at ?? 0
  return scoreOf(a) - scoreOf(b) || Math.round(last(b) / 100) - Math.round(last(a) / 100)
}

// ---- Runs played in this browser, so a friend's answer can be compared
// straight away and nobody races the same puzzles twice.
const RUNS_KEY = 'squarerb:race-runs:v1'
const NAME_KEY = 'squarerb:race-name'
const KEPT = 30

function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // localStorage unavailable: it just won't be remembered
  }
}

function savedRuns() {
  try {
    const runs = JSON.parse(read(RUNS_KEY))
    return Array.isArray(runs) ? runs : []
  } catch {
    return []
  }
}

export function loadRun(seed) {
  const saved = savedRuns().find((r) => r?.seed === seed)
  return typeof saved?.run === 'string' ? decodeRun(saved.run) : null
}

export function saveRun(seed, run) {
  const others = savedRuns().filter((r) => r?.seed !== seed)
  write(RUNS_KEY, JSON.stringify([{ seed, run: encodeRun(run) }, ...others].slice(0, KEPT)))
}

export const loadName = () => read(NAME_KEY) ?? ''
export const saveName = (name) => write(NAME_KEY, name)
