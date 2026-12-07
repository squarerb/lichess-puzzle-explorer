// Personal solve stats, persisted to localStorage by default (per-browser).
// If signed in via Supabase, stats also sync to a hosted database so they
// carry across devices — see setSyncUser() / pullCloudStats() below.

import { supabase } from './supabaseClient'
import { dateKey, getDailyPuzzle } from './daily'
import { updateReview } from './review'
import { getPuzzleById } from './puzzleData'

export const STORAGE_KEY = 'squarerb:puzzle-stats:v1'

let syncUserId = null
let pushTimer = null

// Call this after sign-in/sign-out to start or stop cloud syncing.
export function setSyncUser(userId) {
  syncUserId = userId
}

// Tracks which user IDs have already been synced THIS SESSION — a plain
// module-level Set, not component state, so it survives components
// unmounting/remounting (e.g. switching tabs) rather than re-running the
// merge-conflict prompt every single time the sign-in UI happens to remount.
const syncedUserIds = new Set()

export function clearSyncedUsers() {
  syncedUserIds.clear()
}

// Runs once per signed-in session: pulls any existing cloud stats, resolves
// a conflict with local stats ONLY if they actually disagree, and pushes the
// result back up. Returns the resolved stats, or null if this user was
// already synced this session (a no-op, safe to call again without side
// effects) or if local/cloud already matched (nothing to resolve).
export async function syncStatsOnSignIn(userId) {
  setSyncUser(userId)
  if (syncedUserIds.has(userId)) return null
  syncedUserIds.add(userId)

  const cloud = await pullCloudStats(userId)
  const local = loadStats()
  const localHasProgress = local.solved + local.failed > 0
  const cloudHasProgress = cloud && cloud.solved + cloud.failed > 0

  // A real conflict only exists if both sides have progress AND they
  // actually disagree on the numbers — not just "both happen to have some
  // progress," which will always be true after the first successful sync,
  // since local and cloud end up holding identical data at that point.
  const numbersMatch = cloudHasProgress && cloud.solved === local.solved && cloud.failed === local.failed

  let finalStats
  if (cloudHasProgress && localHasProgress && !numbersMatch) {
    const useCloud = window.confirm(
      "You have puzzle stats saved both on this device and in the cloud.\n\n" +
        "Click OK to use your CLOUD stats (this device's local progress will be replaced).\n" +
        "Click Cancel to keep this device's LOCAL progress (the cloud copy will be replaced with it)."
    )
    finalStats = useCloud ? cloud : local
  } else if (cloudHasProgress) {
    finalStats = cloud
  } else {
    finalStats = local
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(finalStats))
  await pushCloudStats(userId, finalStats)
  return finalStats
}

export async function pushCloudStats(userId, stats) {
  const { error } = await supabase
    .from('user_stats')
    .upsert({ user_id: userId, data: stats, updated_at: new Date().toISOString() })
  if (error) throw error
}

export async function pullCloudStats(userId) {
  const { data, error } = await supabase.from('user_stats').select('data').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data ? data.data : null
}

// Debounced so rapid local saves (e.g. solving several puzzles quickly)
// don't fire a network request on every single one.
function scheduleCloudPush(stats) {
  if (!syncUserId) return
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushCloudStats(syncUserId, stats).catch(() => {
      // Offline or a transient error — the local copy is still safe and
      // correct, the next save will just try pushing again.
    })
  }, 800)
}

// Records a single solve/fail against the tamper-resistant server-side
// counters (see the `record_solve` Postgres function). This is what the
// community totals are actually computed from — separate from the flexible
// jsonb blob below, which the client could otherwise set to anything.
async function recordSolveOnServer(solved) {
  if (!syncUserId) return
  try {
    await supabase.rpc('record_solve', { p_solved: solved })
  } catch {
    // Offline or a transient error — this only affects the public
    // community totals, not the player's own local/synced stats.
  }
}

function defaultStats() {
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
  }
}

// Simplified Elo-style update — same idea Lichess itself uses for puzzle
// ratings: expected score is a logistic curve based on the rating gap,
// actual score is 1 (solved) or 0 (failed), K controls how fast it moves.
export function eloDelta(currentRating, puzzleRating, solved, k = 24) {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - currentRating) / 400))
  const score = solved ? 1 : 0
  return Math.round(k * (score - expected))
}

// Theme ratings move faster than the overall rating, since each theme sees
// far fewer attempts.
const THEME_K = 32

export function openingFamily(puzzle) {
  return puzzle.openingTags?.[0] ?? null
}

function applyThemeRatings(stats, themes, puzzleRating, solved) {
  for (const theme of themes) {
    // A theme starts from the player's overall rating, not a flat 1200, so
    // a strong player's first miss in a theme doesn't make it look weak.
    const current = stats.themeRatings[theme] ?? stats.rating
    const next = current + eloDelta(current, puzzleRating, solved, THEME_K)
    stats.themeRatings[theme] = Math.min(3000, Math.max(400, next))
  }
}

// Blobs saved before theme ratings and opening counts existed get them
// rebuilt from the (capped) history, so returning players see them at once.
function migrate(stats, raw) {
  let changed = false
  const chronological = stats.history.slice().reverse()
  if (raw.themeRatings === undefined) {
    stats.themeRatings = {}
    for (const h of chronological) {
      if (!h.hintUsed) applyThemeRatings(stats, h.themes, h.rating, h.result === 'solved')
    }
    changed = true
  }
  if (raw.byOpening === undefined) {
    stats.byOpening = {}
    for (const h of chronological) {
      const puzzle = getPuzzleById(h.id)
      const family = puzzle && openingFamily(puzzle)
      if (!family) continue
      if (!stats.byOpening[family]) stats.byOpening[family] = { solved: 0, failed: 0 }
      stats.byOpening[family][h.result === 'solved' ? 'solved' : 'failed'] += 1
    }
    changed = true
  }
  return changed
}

export function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultStats()
    const parsed = JSON.parse(raw)
    const stats = { ...defaultStats(), ...parsed }
    if (migrate(stats, parsed)) {
      // Local only: the next real save pushes the migrated blob to the cloud.
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
    }
    return stats
  } catch {
    return defaultStats()
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
  } catch {
    // localStorage unavailable (private browsing, quota, etc.) — fail silently,
    // the session still works, it just won't persist.
  }
  scheduleCloudPush(stats)
}

export function recordResult(puzzle, result, { hintUsed = false, timeMs = null } = {}) {
  const stats = loadStats()
  const solved = result === 'solved'

  if (solved) {
    stats.solved += 1
    stats.currentStreak += 1
    stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak)
    if (!hintUsed && timeMs != null && (stats.fastestSolveMs == null || timeMs < stats.fastestSolveMs)) {
      stats.fastestSolveMs = timeMs
    }
  } else {
    stats.failed += 1
    stats.currentStreak = 0
  }

  if (hintUsed) {
    stats.hintsUsed += 1
  } else {
    // Hinted solves don't move the rating estimate — you were assisted,
    // so it wouldn't be an honest signal of your own solving strength.
    applyThemeRatings(stats, puzzle.themes, puzzle.rating, solved)
    stats.rating += eloDelta(stats.rating, puzzle.rating, solved)
    stats.rating = Math.min(3000, Math.max(400, stats.rating))
  }

  for (const theme of puzzle.themes) {
    if (!stats.byTheme[theme]) stats.byTheme[theme] = { solved: 0, failed: 0 }
    stats.byTheme[theme][result === 'solved' ? 'solved' : 'failed'] += 1
  }

  const family = openingFamily(puzzle)
  if (family) {
    if (!stats.byOpening[family]) stats.byOpening[family] = { solved: 0, failed: 0 }
    stats.byOpening[family][solved ? 'solved' : 'failed'] += 1
  }

  stats.history.unshift({
    id: puzzle.id,
    themes: puzzle.themes,
    rating: puzzle.rating,
    result,
    ts: Date.now(),
    timeMs,
    hintUsed,
    ratingAfter: stats.rating,
  })
  stats.history = stats.history.slice(0, 200) // cap history length

  // One rating point per active day, so the long-term chart isn't limited by
  // the 200-entry history cap.
  const today = dateKey()
  const last = stats.ratingHistory[stats.ratingHistory.length - 1]
  if (last && last.d === today) last.r = stats.rating
  else stats.ratingHistory.push({ d: today, r: stats.rating })
  stats.ratingHistory = stats.ratingHistory.slice(-730)

  stats.review = updateReview(stats.review, puzzle.id, solved, hintUsed)

  if (getDailyPuzzle(today)?.id === puzzle.id && !stats.daily[today]) {
    stats.daily = { ...stats.daily, [today]: result }
  }

  saveStats(stats)
  recordSolveOnServer(solved)
  return stats
}

// Puzzle Rush runs are kept apart from the regular stats: they don't move
// ratings, streaks or the review queue.
export function recordRushRun(score, attempted) {
  const stats = loadStats()
  stats.rushBest = Math.max(stats.rushBest, score)
  stats.rushRuns = [{ ts: Date.now(), score, attempted }, ...stats.rushRuns].slice(0, 50)
  saveStats(stats)
  return stats
}

export function resetStats() {
  const fresh = defaultStats()
  saveStats(fresh)
  return fresh
}

export function exportStats() {
  const stats = loadStats()
  const blob = new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `squarerb-stats-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function importStats(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result)
        saveStats({ ...defaultStats(), ...parsed })
        resolve(loadStats())
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = reject
    reader.readAsText(file)
  })
}
