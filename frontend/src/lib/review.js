// Spaced repetition for missed puzzles. A miss schedules the puzzle for a
// first review shortly after; each later clean solve (no hint) once it is due
// pushes it further out, and solving at the last step retires it. Missing it
// again starts over.

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
export const REVIEW_STEPS_MS = [10 * MINUTE, 1 * DAY, 3 * DAY, 7 * DAY, 21 * DAY]

// Returns the updated review map (a new object) after a result.
export function updateReview(review = {}, puzzleId, solved, hintUsed, now = Date.now()) {
  const next = { ...review }
  const entry = next[puzzleId]
  if (!solved) {
    next[puzzleId] = { step: 0, due: now + REVIEW_STEPS_MS[0], lapses: (entry?.lapses ?? 0) + 1 }
  } else if (entry && !hintUsed && now >= entry.due) {
    const step = entry.step + 1
    if (step >= REVIEW_STEPS_MS.length) delete next[puzzleId]
    else next[puzzleId] = { ...entry, step, due: now + REVIEW_STEPS_MS[step] }
  }
  return next
}

// Ids due now, most overdue first.
export function dueReviewIds(review = {}, now = Date.now()) {
  return Object.entries(review)
    .filter(([, e]) => e.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id)
}

export function nextReviewDue(review = {}) {
  const dues = Object.values(review).map((e) => e.due)
  return dues.length > 0 ? Math.min(...dues) : null
}

export function formatDueIn(ts, now = Date.now()) {
  const ms = Math.max(0, ts - now)
  const mins = Math.ceil(ms / MINUTE)
  if (mins < 60) return `${mins} min`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}
