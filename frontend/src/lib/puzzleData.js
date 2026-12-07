// Loads all sharded puzzle JSON files at build time and exposes
// simple filter helpers. Shards are produced by data-prep/build_dataset.py
// (or the hand-built sample fixtures for local dev).

const shardModules = import.meta.glob('../data/puzzles/*.json', { eager: true })

let allPuzzles = null

export function getAllPuzzles() {
  if (allPuzzles) return allPuzzles
  const combined = []
  for (const path in shardModules) {
    const mod = shardModules[path]
    const puzzles = mod.default || mod
    combined.push(...puzzles)
  }
  allPuzzles = combined
  return combined
}

export function getMeta() {
  // meta.json is imported directly where needed since it's a single file,
  // not a shard — see src/data/meta.json
  return null
}

export function filterPuzzles(puzzles, { themes = [], minRating = 0, maxRating = 4000, search = '', opening = '' } = {}) {
  return puzzles.filter((p) => {
    if (p.rating < minRating || p.rating > maxRating) return false
    if (opening && p.openingTags[0] !== opening) return false
    if (themes.length > 0 && !themes.some((t) => p.themes.includes(t))) return false
    if (search) {
      const q = search.toLowerCase()
      const hay = (p.id + ' ' + p.themes.join(' ') + ' ' + p.openingTags.join(' ')).toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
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
  return tag.replace(/_/g, ' ').replace(/\b(Queens|Kings)\b/g, (m) => m.slice(0, -1) + "'s")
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
