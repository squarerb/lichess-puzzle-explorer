import { useEffect, useState } from 'react'
import { difficultyName, themeLabel } from '../lib/topics'

const PAGE_SIZE = 60

export default function PuzzleList({ puzzles, onSelect }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  // Reset back to the first page whenever the filtered result set changes
  // (new search/theme/rating filter) rather than keeping a stale, possibly
  // out-of-range count.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [puzzles])

  if (puzzles.length === 0) {
    return (
      <div className="empty-state">
        <h2 className="empty-state-title">No puzzles match that</h2>
        <div>Try widening the rating range or clearing an idea.</div>
      </div>
    )
  }

  const visible = puzzles.slice(0, visibleCount)
  const hasMore = visibleCount < puzzles.length

  return (
    <div>
      <div className="puzzle-grid">
        {visible.map((p) => (
          <button key={p.id} className="puzzle-card" onClick={() => onSelect(p)} type="button">
            <span className="puzzle-card-top">
              <span className="puzzle-card-rating">{p.rating}</span> <span>{difficultyName(p.rating)}</span>
            </span>
            <span className="puzzle-card-themes">
              {p.themes.slice(0, 3).map((t) => (
                <span key={t} className="puzzle-card-theme">
                  {themeLabel(t)}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>

      {hasMore && (
        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <button className="btn btn-secondary" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)} type="button">
            Show more ({puzzles.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  )
}
