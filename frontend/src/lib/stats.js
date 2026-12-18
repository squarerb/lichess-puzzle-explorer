// Personal solve stats, persisted to localStorage by default (per-browser).
// If signed in via Supabase, stats also sync to a hosted database so they
// carry across devices — see setSyncUser() / syncNow() below.

import { supabase } from './supabaseClient'
import { dateKey, getDailyPuzzle } from './daily'
import { updateReview } from './review'
import { getPuzzleById } from './puzzleData'
import { cleanStats, defaultStats, looksLikeStats, mergeStats } from './statsMerge'

export const STORAGE_KEY = 'squarerb:puzzle-stats:v1'
// The account the saved stats were last synced with; absent for a guest.
export const OWNER_KEY = 'squarerb:stats-owner'
const stashKey = (userId) => `${STORAGE_KEY}:${userId}`

let syncUserId = null
let onSync = null
let pushTimer = null
let syncQueue = Promise.resolve()

function readKey(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeKey(key, value) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // localStorage unavailable (private browsing, quota, etc.) — fail silently,
    // the session still works, it just won't persist.
  }
}

// Starts cloud syncing for an account, or stops it with null. `listener` is
// called after every sync attempt with { ok, stats }.
export function setSyncUser(userId, listener = null) {
  clearTimeout(pushTimer)
  syncUserId = userId
  onSync = listener
  if (userId) claimLocalStats(userId)
}

// On a shared browser, the saved stats may belong to a different account.
// Set those aside for their owner instead of mixing them into this one.
function claimLocalStats(userId) {
  const owner = readKey(OWNER_KEY)
  if (owner === userId) return
  const stashed = readKey(stashKey(userId))
  const mine = stashed ? parseStats(stashed).stats : null

  if (owner) {
    writeKey(stashKey(owner), JSON.stringify(loadStats()))
    writeLocal(mine ?? defaultStats())
  } else if (mine) {
    writeLocal(mergeStats({ ...loadStats(), resetAt: mine.resetAt }, mine))
  }
  writeKey(stashKey(userId), null)
  writeKey(OWNER_KEY, mine ? userId : null)
}

// Pulls the cloud copy, merges it with this device's, and saves the result to
// both. Nothing is ever pushed without a successful pull first, so a failed
// download can't lead to the cloud copy being overwritten. Syncs run one at a
// time. Never rejects; the outcome goes to the setSyncUser listener.
export function syncNow() {
  const userId = syncUserId
  if (!userId) return Promise.resolve()
  syncQueue = syncQueue.then(async () => {
    if (syncUserId !== userId) return
    let ok = true
    try {
      const cloud = await pullCloudStats(userId)
      if (syncUserId !== userId) return
      let local = loadStats()
      if (cloud) {
        // Stats from before this account was used here are added to it; a
        // reset made as a guest must not wipe the account.
        if (readKey(OWNER_KEY) !== userId) local = { ...local, resetAt: cloud.resetAt }
        local = mergeStats(local, cloud)
        writeLocal(local)
      }
      writeKey(OWNER_KEY, userId)
      await pushCloudStats(userId, local)
    } catch {
      // Offline or a transient error — the local copy is still safe, and the
      // next save (or coming back online) tries again.
      ok = false
    }
    if (syncUserId === userId) onSync?.({ ok, stats: loadStats() })
  })
  return syncQueue
}

async function pushCloudStats(userId, stats) {
  const { error } = await supabase
    .from('user_stats')
    .upsert({ user_id: userId, data: stats, updated_at: new Date().toISOString() })
  if (error) throw error
}

async function pullCloudStats(userId) {
  const { data, error } = await supabase.from('user_stats').select('data').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data?.data ? normalizeStats(data.data).stats : null
}

// Debounced so rapid local saves (e.g. solving several puzzles quickly)
// don't fire a network request on every single one.
function scheduleSync() {
  if (!syncUserId) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(syncNow, 800)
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

function normalizeStats(raw) {
  const stats = cleanStats(raw)
  const migrated = migrate(stats, raw ?? {})
  return { stats, migrated }
}

function parseStats(json) {
  try {
    return normalizeStats(JSON.parse(json))
  } catch {
    return { stats: defaultStats(), migrated: false }
  }
}

export function loadStats() {
  const json = readKey(STORAGE_KEY)
  if (!json) return defaultStats()
  const { stats, migrated } = parseStats(json)
  // Local only: the next real save pushes the migrated blob to the cloud.
  if (migrated) writeLocal(stats)
  return stats
}

function writeLocal(stats) {
  writeKey(STORAGE_KEY, JSON.stringify(stats))
}

function saveStats(stats) {
  writeLocal(stats)
  scheduleSync()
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

// What a new player said about their level. Ignored once they've played.
export function setStartingRating(rating) {
  const stats = loadStats()
  if (stats.history.length > 0) return
  saveStats({ ...stats, rating })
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
  // resetAt makes the reset win over older copies on other devices.
  const fresh = { ...defaultStats(), resetAt: Date.now() }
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
        if (!looksLikeStats(parsed)) throw new Error('Not a stats export')
        // An import replaces the current stats, like a reset does.
        saveStats({ ...normalizeStats(parsed).stats, resetAt: Date.now() })
        resolve(loadStats())
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = reject
    reader.readAsText(file)
  })
}
