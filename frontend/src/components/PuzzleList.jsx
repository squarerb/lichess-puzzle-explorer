import { useEffect, useState } from 'react'
import { difficultyName, themeLabel } from '../lib/topics'
import MiniBoard from './MiniBoard'

const PAGE_SIZE = 60
const POPUP_SIZE = 264
const GAP = 10

// Beside the card, on whichever side has room, and never off the screen.
function popupPlace(card) {
  const box = card.getBoundingClientRect()
  const right = box.right + GAP
  const left = right + POPUP_SIZE + GAP <= window.innerWidth ? right : Math.max(GAP, box.left - GAP - POPUP_SIZE)
  const top = box.top + box.height / 2 - POPUP_SIZE / 2
  return { left, top: Math.max(GAP, Math.min(top, window.innerHeight - POPUP_SIZE - GAP)) }
}

export default function PuzzleList({ puzzles, solvedIds, onSelect }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  // The board that pops up for the card under the mouse (or keyboard focus).
  const [popup, setPopup] = useState(null) // { puzzle, left, top }
  const show = (puzzle, e) => setPopup({ puzzle, ...popupPlace(e.currentTarget) })
  const hide = () => setPopup(null)

  // Reset back to the first page whenever the filtered result set changes
  // (new search/theme/rating filter) rather than keeping a stale, possibly
  // out-of-range count.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
    setPopup(null)
  }, [puzzles])

  useEffect(() => {
    if (!popup) return
    const onKeyDown = (e) => e.key === 'Escape' && hide()
    window.addEventListener('scroll', hide, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('scroll', hide)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [popup])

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
          <button
            key={p.id}
            className="puzzle-card"
            onClick={() => onSelect(p)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && show(p, e)}
            onPointerLeave={hide}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && show(p, e)}
            onBlur={hide}
            type="button"
          >
            <span className="puzzle-card-top">
              <span className="puzzle-card-rating">{p.rating}</span> <span>{difficultyName(p.rating)}</span>
              {solvedIds.has(p.id) && <strong>Solved</strong>}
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

      {popup && (
        <div className="board-popup" style={{ left: popup.left, top: popup.top, width: POPUP_SIZE }} aria-hidden="true">
          <MiniBoard puzzle={popup.puzzle} />
        </div>
      )}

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
