// Pure helpers for the stats blob: its default shape, cleaning untrusted
// copies (imports, old saves, cloud data), and merging two copies.

export const HISTORY_CAP = 200
export const RATING_HISTORY_CAP = 730
export const RUSH_RUNS_CAP = 50

export function defaultStats() {
  return {
    solved: 0,
    failed: 0,
    currentStreak: 0,
    bestStreak: 0,
    rating: 1200,
    hintsUsed: 0,
    fastestSolveMs: null,
    byTheme: {}, // theme -> { solved, failed }
    history: [], // { id, themes, rating, result: 'solved'|'failed', ts, timeMs, hintUsed, ratingAfter }
    ratingHistory: [], // { d: 'YYYY-MM-DD', r } — end-of-day rating, one point per active day
    review: {}, // puzzleId -> { step, due, lapses } — see lib/review.js
    daily: {}, // 'YYYY-MM-DD' -> 'solved' | 'failed' (first attempt at that day's daily puzzle)
    themeRatings: {}, // theme -> Elo-style rating from unhinted attempts at puzzles with that theme
    byOpening: {}, // opening family (first openingTag) -> { solved, failed }
    rushBest: 0, // best Puzzle Rush score
    rushRuns: [], // { ts, score, attempted } — most recent first, capped
    resetAt: null, // when the stats were last reset or replaced by an import
  }
}

const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v)
const isCount = (v) => Number.isFinite(v) && v >= 0
const isResult = (v) => v === 'solved' || v === 'failed'

// An export always has these; anything else isn't a stats file.
export function looksLikeStats(raw) {
  return isObject(raw) && isCount(raw.solved) && isCount(raw.failed) && Array.isArray(raw.history)
}

// Returns a blob every screen can safely render: fields or entries of the
// wrong type are dropped in favour of the defaults.
export function cleanStats(raw) {
  const out = defaultStats()
  if (!isObject(raw)) return out

  for (const key of ['solved', 'failed', 'currentStreak', 'bestStreak', 'hintsUsed', 'rushBest']) {
    if (isCount(raw[key])) out[key] = raw[key]
  }
  for (const key of ['fastestSolveMs', 'resetAt']) {
    if (isCount(raw[key])) out[key] = raw[key]
  }
  if (Number.isFinite(raw.rating)) out.rating = Math.min(3000, Math.max(400, raw.rating))

  const list = (v, ok) => (Array.isArray(v) ? v.filter((e) => isObject(e) && ok(e)) : [])
  const map = (v, ok) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, e]) => ok(e))) : {})
  const isTally = (e) => isObject(e) && isCount(e.solved) && isCount(e.failed)

  out.history = list(
    raw.history,
    (h) =>
      typeof h.id === 'string' &&
      Array.isArray(h.themes) &&
      h.themes.every((t) => typeof t === 'string') &&
      Number.isFinite(h.rating) &&
      Number.isFinite(h.ts) &&
      isResult(h.result)
  ).slice(0, HISTORY_CAP)
  out.ratingHistory = list(raw.ratingHistory, (p) => typeof p.d === 'string' && Number.isFinite(p.r)).slice(
    -RATING_HISTORY_CAP
  )
  out.rushRuns = list(raw.rushRuns, (r) => Number.isFinite(r.ts) && isCount(r.score)).slice(0, RUSH_RUNS_CAP)
  out.byTheme = map(raw.byTheme, isTally)
  out.byOpening = map(raw.byOpening, isTally)
  out.themeRatings = map(raw.themeRatings, Number.isFinite)
  out.daily = map(raw.daily, isResult)
  out.review = map(raw.review, (e) => isObject(e) && isCount(e.step) && Number.isFinite(e.due))
  return out
}

function mergeTallies(a, b) {
  const out = { ...a }
  for (const [key, t] of Object.entries(b)) {
    const other = out[key]
    out[key] = other ? { solved: Math.max(t.solved, other.solved), failed: Math.max(t.failed, other.failed) } : t
  }
  return out
}

function unionBy(keyOf, ...lists) {
  const seen = new Map()
  for (const item of lists.flat()) if (!seen.has(keyOf(item))) seen.set(keyOf(item), item)
  return [...seen.values()]
}

const lastPlayed = (stats) => stats.history[0]?.ts ?? 0

// Newest attempt per puzzle. History is newest first, so the first one wins.
function lastAttempts(stats) {
  const out = new Map()
  for (const h of stats.history) if (!out.has(h.id)) out.set(h.id, h.ts)
  return out
}

// A puzzle missing from one queue may have been retired there, so whichever
// copy attempted it last decides, including deciding that it's gone.
function mergeReview(newer, older) {
  const newerAttempts = lastAttempts(newer)
  const olderAttempts = lastAttempts(older)
  const out = {}
  for (const id of new Set([...Object.keys(older.review), ...Object.keys(newer.review)])) {
    const a = newerAttempts.get(id) ?? 0
    const b = olderAttempts.get(id) ?? 0
    const entry = a === b ? (newer.review[id] ?? older.review[id]) : (a > b ? newer : older).review[id]
    if (entry) out[id] = entry
  }
  return out
}

// Combines this device's stats with the cloud copy. Both usually share most
// of their past, so totals take the higher value rather than the sum: that
// never loses counts already shown, but undercounts when both devices were
// used while out of sync. Expects cleaned blobs.
export function mergeStats(local, cloud) {
  // A reset or import replaces everything before it, so it isn't merged away.
  const localReset = local.resetAt ?? 0
  const cloudReset = cloud.resetAt ?? 0
  if (localReset !== cloudReset) return localReset > cloudReset ? local : cloud

  const [newer, older] = lastPlayed(local) >= lastPlayed(cloud) ? [local, cloud] : [cloud, local]
  const times = [local.fastestSolveMs, cloud.fastestSolveMs].filter((t) => t != null)
  const max = (key) => Math.max(local[key], cloud[key])

  const daily = { ...older.daily, ...newer.daily }
  for (const [day, result] of Object.entries(older.daily)) if (result === 'solved') daily[day] = 'solved'

  return {
    ...newer, // rating, current streak and resetAt follow the most recent play
    solved: max('solved'),
    failed: max('failed'),
    bestStreak: max('bestStreak'),
    hintsUsed: max('hintsUsed'),
    rushBest: max('rushBest'),
    fastestSolveMs: times.length > 0 ? Math.min(...times) : null,
    byTheme: mergeTallies(local.byTheme, cloud.byTheme),
    byOpening: mergeTallies(local.byOpening, cloud.byOpening),
    themeRatings: { ...older.themeRatings, ...newer.themeRatings },
    history: unionBy((h) => `${h.id}:${h.ts}`, newer.history, older.history)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, HISTORY_CAP),
    ratingHistory: unionBy((p) => p.d, newer.ratingHistory, older.ratingHistory)
      .sort((a, b) => (a.d < b.d ? -1 : 1))
      .slice(-RATING_HISTORY_CAP),
    rushRuns: unionBy((r) => r.ts, newer.rushRuns, older.rushRuns)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, RUSH_RUNS_CAP),
    review: mergeReview(newer, older),
    daily,
  }
}
