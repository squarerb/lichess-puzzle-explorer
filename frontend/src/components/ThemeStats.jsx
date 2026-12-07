import { useState } from 'react'
import { themeDescription } from '../lib/themeGlossary'

// Themes need a few attempts before their accuracy says anything.
const MIN_ATTEMPTS = 3
const COLLAPSED_COUNT = 8

export default function ThemeStats({ byTheme, onPractice }) {
  const [sort, setSort] = useState('weakest')
  const [expanded, setExpanded] = useState(false)

  const entries = Object.entries(byTheme).map(([theme, v]) => {
    const total = v.solved + v.failed
    return { theme, solved: v.solved, total, accuracy: total > 0 ? v.solved / total : 0 }
  })
  if (entries.length === 0) return null

  const enough = entries.filter((e) => e.total >= MIN_ATTEMPTS)
  const sorted =
    sort === 'weakest'
      ? [
          ...enough.sort((a, b) => a.accuracy - b.accuracy || b.total - a.total),
          ...entries.filter((e) => e.total < MIN_ATTEMPTS).sort((a, b) => b.total - a.total),
        ]
      : entries.slice().sort((a, b) => b.total - a.total)
  const visible = expanded ? sorted : sorted.slice(0, COLLAPSED_COUNT)
  const weakest = enough.length > 0 ? enough.slice().sort((a, b) => a.accuracy - b.accuracy)[0] : null

  return (
    <div className="theme-stats">
      <div className="chart-header">
        <div className="filter-section-label" style={{ marginBottom: 0 }}>
          By theme
        </div>
        <div className="segmented" role="group" aria-label="Sort themes">
          <button type="button" className={sort === 'weakest' ? 'active' : ''} onClick={() => setSort('weakest')}>
            Weakest
          </button>
          <button type="button" className={sort === 'played' ? 'active' : ''} onClick={() => setSort('played')}>
            Most played
          </button>
        </div>
      </div>

      {weakest && weakest.accuracy < 1 && (
        <div className="focus-card">
          <div>
            <div className="focus-card-label">Suggested focus</div>
            <div className="focus-card-theme">
              {weakest.theme} · {Math.round(weakest.accuracy * 100)}% over {weakest.total} attempts
            </div>
          </div>
          <button className="btn" type="button" onClick={() => onPractice(weakest.theme)}>
            Practice
          </button>
        </div>
      )}

      <div className="theme-breakdown">
        {visible.map(({ theme, solved, total, accuracy }) => (
          <div className="theme-row" key={theme}>
            <span className="theme-row-name" title={themeDescription(theme)}>
              {theme}
            </span>
            <div className="theme-bar-track">
              <div className="theme-bar-fill" style={{ width: `${accuracy * 100}%` }} />
            </div>
            <span className="theme-row-count">
              {total >= MIN_ATTEMPTS ? `${Math.round(accuracy * 100)}%` : '—'} · {solved}/{total}
            </span>
            <button className="theme-row-practice" type="button" onClick={() => onPractice(theme)}>
              Practice
            </button>
          </div>
        ))}
      </div>

      {sorted.length > COLLAPSED_COUNT && (
        <button type="button" className="auth-link" style={{ marginTop: 10 }} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Show fewer' : `Show all ${sorted.length} themes`}
        </button>
      )}
      {sort === 'weakest' && entries.some((e) => e.total < MIN_ATTEMPTS) && (
        <p className="theme-stats-note">Themes with fewer than {MIN_ATTEMPTS} attempts are listed last.</p>
      )}
    </div>
  )
}
