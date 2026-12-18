import { useEffect, useState } from 'react'
import { loadPuzzles } from '../lib/puzzleData'
import BackgroundPieces from './BackgroundPieces'

// Shows the page straight away while the puzzle data downloads, then renders
// the app. Everything inside `children` can use the puzzle data synchronously.
export default function PuzzleLoader({ children }) {
  const [status, setStatus] = useState('loading') // loading | ready | error

  useEffect(() => {
    loadPuzzles().then(
      () => setStatus('ready'),
      () => setStatus('error')
    )
  }, [])

  if (status === 'ready') return children

  return (
    <div className="app">
      <BackgroundPieces />
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">squarerb</span>
          <span className="brand-tag">Lichess Puzzle Explorer</span>
        </div>
      </header>
      <div className="app-body">
        <div className="empty-state" style={{ gridColumn: '1 / -1' }} role="status">
          {status === 'loading' ? (
            <>
              <div className="empty-state-title">Loading puzzles…</div>
              <div>The first visit takes a little longer.</div>
            </>
          ) : (
            <>
              <div className="empty-state-title">Couldn't load the puzzles</div>
              <div>Check your connection and try again. Your progress is safe.</div>
              {/* A full reload also picks up the new file names after a deploy. */}
              <button className="btn" style={{ marginTop: 16 }} onClick={() => window.location.reload()} type="button">
                Reload
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
