import { useState } from 'react'

const DISMISS_KEY = 'squarerb:welcome-dismissed'

export default function WelcomeBanner() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  if (dismissed) return null

  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // localStorage unavailable — banner just won't stay dismissed across reloads, harmless
    }
  }

  return (
    <div className="welcome-banner" style={{ gridColumn: '1 / -1' }}>
      <button className="welcome-banner-close" onClick={dismiss} type="button" aria-label="Dismiss">
        ×
      </button>
      <div className="welcome-banner-title">New here? Start with this 👋</div>
      <p className="welcome-banner-text">
        This is a chess tactics trainer built on real Lichess puzzles. If you're new to chess or just want
        easier puzzles, click <strong>Beginner</strong> under Difficulty on the left, then pick any puzzle
        card. To solve one, drag a piece to its target square — or click the piece, then click where it
        should go. Stuck? There's a Hint button once you're solving.
      </p>
    </div>
  )
}
