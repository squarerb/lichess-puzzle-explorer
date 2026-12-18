// Loads the sharded puzzle JSON and exposes simple filter helpers. Shards are
// produced by data-prep/build_dataset.py.

import { themeLabel } from './topics'

let allPuzzles = null
let loading = null

// Downloads the puzzle data, which is kept out of the main bundle so the page
// can show first and code changes don't make everyone download it again.
// PuzzleLoader waits for this before rendering the app.
export function loadPuzzles() {
  loading ??= import('./puzzleShards.js').then(({ default: shards }) => {
    allPuzzles = Object.values(shards).flat()
  })
  return loading
}

export function getAllPuzzles() {
  if (!allPuzzles) throw new Error('getAllPuzzles() was called before loadPuzzles() finished')
  return allPuzzles
}

export function filterPuzzles(puzzles, { themes = [], minRating = 0, maxRating = 4000, search = '', opening = '' } = {}) {
  const q = search.trim().toLowerCase()
  // Ideas can be found by the name shown on the site or by the Lichess tag.
  const found = q ? new Set([...getThemeCounts().keys()].filter((t) => `${t} ${themeLabel(t)}`.toLowerCase().includes(q))) : null
  return puzzles.filter((p) => {
    if (p.rating < minRating || p.rating > maxRating) return false
    if (opening && p.openingTags[0] !== opening) return false
    if (themes.length > 0 && !themes.some((t) => p.themes.includes(t))) return false
    if (q && !p.themes.some((t) => found.has(t))) {
      const hay = `${p.id} ${p.openingTags.join(' ')} ${p.openingTags.map(openingName).join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

let themeCounts = null

// theme -> how many puzzles have it
export function getThemeCounts() {
  if (themeCounts) return themeCounts
  themeCounts = new Map()
  for (const p of getAllPuzzles()) for (const t of p.themes) themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1)
  return themeCounts
}

// A fixed random number per puzzle, so the order below is mixed but stays put
// while the site is open.
let shuffle = null

// Everything, mixed up, with the puzzles closest to `rating` first.
export function getPuzzlesNear(rating) {
  const all = getAllPuzzles()
  shuffle ??= new Map(all.map((p) => [p, Math.random()]))
  const key = new Map(all.map((p) => [p, Math.floor(Math.abs(p.rating - rating) / 100) + shuffle.get(p)]))
  return [...all].sort((a, b) => key.get(a) - key.get(b))
}

export function pickRandom(puzzles) {
  if (puzzles.length === 0) return null
  return puzzles[Math.floor(Math.random() * puzzles.length)]
}

let byId = null

export function getPuzzleById(id) {
  if (!byId) byId = new Map(getAllPuzzles().map((p) => [p.id, p]))
  return byId.get(id) ?? null
}

// Picks a puzzle close to the player's rating: tries a narrow band first and
// widens until something matches, so a small filtered pool still yields a
// puzzle (the closest available) rather than nothing.
const RATING_BANDS = [100, 200, 350, 600]

export function pickNearRating(puzzles, rating) {
  for (const band of RATING_BANDS) {
    const near = puzzles.filter((p) => Math.abs(p.rating - rating) <= band)
    if (near.length > 0) return pickRandom(near)
  }
  if (puzzles.length === 0) return null
  // Nothing within the widest band: take the closest one.
  return puzzles.reduce((best, p) => (Math.abs(p.rating - rating) < Math.abs(best.rating - rating) ? p : best))
}

// 'Queens_Gambit_Declined' -> "Queen's Gambit Declined"-ish display name.
export function openingName(tag) {
  return tag
    .replace(/_/g, ' ')
    .replace(/\b(Queens|Kings|Bishops|Petrovs|Anderssens|Gedults)\b/g, (m) => m.slice(0, -1) + "'s")
    .replace(/\bVant\b/, "Van't")
}

// Opening families (first openingTag) with enough puzzles to be worth
// filtering by, most common first.
const MIN_OPENING_PUZZLES = 20
let openingFamilies = null

export function getOpeningFamilies() {
  if (openingFamilies) return openingFamilies
  const counts = new Map()
  for (const p of getAllPuzzles()) {
    const family = p.openingTags[0]
    if (family) counts.set(family, (counts.get(family) ?? 0) + 1)
  }
  openingFamilies = [...counts.entries()]
    .filter(([, n]) => n >= MIN_OPENING_PUZZLES)
    .sort((a, b) => b[1] - a[1])
    .map(([tag, count]) => ({ tag, count }))
  return openingFamilies
}
