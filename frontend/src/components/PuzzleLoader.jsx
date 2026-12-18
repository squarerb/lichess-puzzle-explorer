import { useEffect, useState } from 'react'
import { loadPuzzles } from '../lib/puzzleData'
import BackgroundPieces from './BackgroundPieces'
import { Brand } from './Nav'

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
    <div className="first">
      <BackgroundPieces count={14} />
      <main className="first-main">
        <Brand />
        <div className="empty-state" role="status">
          {status === 'loading' ? (
            <>
              <h1 className="empty-state-title">Loading puzzles…</h1>
              <div>The first visit takes a little longer.</div>
            </>
          ) : (
            <>
              <h1 className="empty-state-title">Couldn't load the puzzles</h1>
              <div>Check your connection and try again. Your progress is safe.</div>
              {/* A full reload also picks up the new file names after a deploy. */}
              <button className="btn" style={{ marginTop: 16 }} onClick={() => window.location.reload()} type="button">
                Reload
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
