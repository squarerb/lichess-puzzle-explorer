import { useState } from 'react'

// A category needs a few attempts before its numbers say anything.
const MIN_ATTEMPTS = 3
const COLLAPSED_COUNT = 8

// Per-category results (themes or openings) with a Practice button on each.
// With `ratings`, "weakest" ranks by the category's own rating, which allows
// for how hard the puzzles were; without, by accuracy.
export default function BreakdownStats({ title, counts, ratings, overallRating, label = (k) => k, describe, onPractice }) {
  const [sort, setSort] = useState('weakest')
  const [expanded, setExpanded] = useState(false)

  const entries = Object.entries(counts ?? {}).map(([key, v]) => {
    const total = v.solved + v.failed
    return { key, solved: v.solved, total, accuracy: total > 0 ? v.solved / total : 0, rating: ratings?.[key] ?? null }
  })
  if (entries.length === 0) return null

  const strength = (e) => (e.rating != null ? e.rating : e.accuracy * 1000)
  const weakestFirst = (a, b) => strength(a) - strength(b) || b.total - a.total
  const enough = entries.filter((e) => e.total >= MIN_ATTEMPTS).sort(weakestFirst)
  const sorted =
    sort === 'weakest'
      ? [
          ...enough,
          ...entries.filter((e) => e.total < MIN_ATTEMPTS).sort((a, b) => b.total - a.total),
        ]
      : entries.slice().sort((a, b) => b.total - a.total)
  const visible = expanded ? sorted : sorted.slice(0, COLLAPSED_COUNT)
  const weakest = enough[0] ?? null
  const showFocus =
    weakest && (weakest.rating != null ? weakest.rating < overallRating : weakest.accuracy < 1)

  return (
    <div className="theme-stats">
      <div className="chart-header">
        <h2 className="filter-section-label" style={{ marginBottom: 0 }}>
          {title}
        </h2>
        <div className="segmented" role="group" aria-label={`Sort ${title.toLowerCase()}`}>
          <button type="button" className={sort === 'weakest' ? 'active' : ''} aria-pressed={sort === 'weakest'} onClick={() => setSort('weakest')}>
            Weakest
          </button>
          <button type="button" className={sort === 'played' ? 'active' : ''} aria-pressed={sort === 'played'} onClick={() => setSort('played')}>
            Most played
          </button>
        </div>
      </div>

      {showFocus && (
        <div className="focus-card">
          <div>
            <div className="focus-card-label">Suggested focus</div>
            <div className="focus-card-theme">
              {label(weakest.key)} ·{' '}
              {weakest.rating != null
                ? `rated ${weakest.rating} (${weakest.rating - overallRating} vs overall)`
                : `${Math.round(weakest.accuracy * 100)}% over ${weakest.total} attempts`}
            </div>
          </div>
          <button className="btn" type="button" onClick={() => onPractice(weakest.key)}>
            Practice
          </button>
        </div>
      )}

      <div className="theme-breakdown">
        {visible.map((e) => {
          const delta = e.rating != null ? e.rating - overallRating : null
          return (
            <div className={`theme-row${ratings ? ' with-rating' : ''}`} key={e.key}>
              <span className="theme-row-name" title={describe?.(e.key) ?? label(e.key)}>
                {label(e.key)}
              </span>
              <div className="theme-bar-track">
                <div className="theme-bar-fill" style={{ width: `${e.accuracy * 100}%` }} />
              </div>
              <span className="theme-row-count">
                {e.total >= MIN_ATTEMPTS ? `${Math.round(e.accuracy * 100)}%` : '—'} · {e.solved}/{e.total}
              </span>
              {ratings && (
                <span className="theme-row-rating" title="Rating for this theme (unhinted attempts)">
                  {e.rating ?? '—'}
                  {delta != null && e.total >= MIN_ATTEMPTS && (
                    <span className={`theme-row-delta ${delta >= 0 ? 'up' : 'down'}`}>
                      {delta >= 0 ? '+' : '−'}
                      {Math.abs(delta)}
                    </span>
                  )}
                </span>
              )}
              <button className="theme-row-practice" type="button" aria-label={`Practice ${label(e.key)}`} onClick={() => onPractice(e.key)}>
                Practice
              </button>
            </div>
          )
        })}
      </div>

      {sorted.length > COLLAPSED_COUNT && (
        <button type="button" className="auth-link" style={{ marginTop: 10 }} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Show fewer' : `Show all ${sorted.length}`}
        </button>
      )}
      {sort === 'weakest' && entries.some((e) => e.total < MIN_ATTEMPTS) && (
        <p className="theme-stats-note">Anything with fewer than {MIN_ATTEMPTS} attempts is listed last.</p>
      )}
    </div>
  )
}
