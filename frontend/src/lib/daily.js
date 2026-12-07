import { getAllPuzzles } from './puzzleData'

// Local calendar date as YYYY-MM-DD, the key used for the daily puzzle and
// for the per-day rating history.
export function dateKey(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// FNV-1a: a tiny, stable string hash so every visitor gets the same puzzle
// for the same date without any server.
function hash(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

let dailyPool = null

// Well-liked, mid-difficulty puzzles make the best daily. Sorted by id so the
// pick doesn't depend on the order shard files happen to load in.
function getDailyPool() {
  if (dailyPool) return dailyPool
  const all = getAllPuzzles()
  const good = all.filter((p) => p.popularity >= 90 && p.nbPlays >= 500 && p.rating >= 1200 && p.rating <= 2000)
  dailyPool = (good.length > 0 ? good : all).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return dailyPool
}

export function getDailyPuzzle(key = dateKey()) {
  const pool = getDailyPool()
  if (pool.length === 0) return null
  return pool[hash(key) % pool.length]
}

// Consecutive days with the daily puzzle solved, counting back from today.
// If today's isn't done yet the streak is still alive from yesterday.
export function dailyStreak(daily = {}) {
  const d = new Date()
  if (daily[dateKey(d)] !== 'solved') d.setDate(d.getDate() - 1)
  let streak = 0
  while (daily[dateKey(d)] === 'solved') {
    streak += 1
    d.setDate(d.getDate() - 1)
  }
  return streak
}
