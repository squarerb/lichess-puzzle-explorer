import { useEffect, useRef, useState } from 'react'
import PuzzleBoard from './PuzzleBoard'
import { getAllPuzzles, pickNearRating } from '../lib/puzzleData'
import { recordRushRun } from '../lib/stats'
import { themeLabel } from '../lib/topics'

const RUSH_MS = 3 * 60 * 1000
const LIVES = 3
// Difficulty climbs with every puzzle attempted, starting easy.
const START_RATING = 700
const RATING_STEP = 60

function pickRushPuzzle(index, seen) {
  const pool = getAllPuzzles().filter((p) => !seen.has(p.id))
  return pickNearRating(pool, START_RATING + index * RATING_STEP)
}

function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// Puzzle Rush: as many puzzles as possible in 3 minutes, getting harder each
// time; three misses end the run early. Runs don't touch ratings or streaks.
export default function PuzzleRush({ stats, onStatsChange, onOpenPuzzle }) {
  const [phase, setPhase] = useState('ready') // ready | running | over
  const [puzzle, setPuzzle] = useState(null)
  const [results, setResults] = useState([]) // { puzzle, solved }
  const [remaining, setRemaining] = useState(RUSH_MS)
  const [newBest, setNewBest] = useState(false)
  const [endReason, setEndReason] = useState(null) // time | lives
  const endsAtRef = useRef(0)
  // The board calls onPuzzleEnd from a timeout, so read live values via refs.
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const seenRef = useRef(new Set())

  const score = results.filter((r) => r.solved).length
  const misses = results.length - score

  function start() {
    seenRef.current = new Set()
    const first = pickRushPuzzle(0, seenRef.current)
    seenRef.current.add(first.id)
    setResults([])
    setPuzzle(first)
    setNewBest(false)
    endsAtRef.current = Date.now() + RUSH_MS
    setRemaining(RUSH_MS)
    setPhase('running')
  }

  function finish(finalResults, reason) {
    setEndReason(reason)
    const finalScore = finalResults.filter((r) => r.solved).length
    setNewBest(finalScore > (stats.rushBest ?? 0))
    onStatsChange(recordRushRun(finalScore, finalResults.length))
    setPhase('over')
  }

  // Clock: ticks while running, ends the run at zero.
  const resultsRef = useRef(results)
  resultsRef.current = results
  useEffect(() => {
    if (phase !== 'running') return
    const id = setInterval(() => {
      const left = endsAtRef.current - Date.now()
      setRemaining(left)
      if (left <= 0) {
        clearInterval(id)
        finish(resultsRef.current, 'time')
      }
    }, 200)
    return () => clearInterval(id)
  }, [phase])

  function onPuzzleEnd(result) {
    if (phaseRef.current !== 'running') return
    const next = [...resultsRef.current, { puzzle, solved: result === 'solved' }]
    setResults(next)
    if (next.length - next.filter((r) => r.solved).length >= LIVES) {
      finish(next, 'lives')
      return
    }
    const p = pickRushPuzzle(next.length, seenRef.current)
    seenRef.current.add(p.id)
    setPuzzle(p)
  }

  if (phase === 'ready') {
    return (
      <div className="rush-card">
        <h1 className="rush-title">Puzzle Rush</h1>
        <p className="rush-text">
          Solve as many puzzles as you can in 3 minutes. They start easy and get harder each time. Three misses and the run
          is over. Rush runs don't affect your rating or streaks.
        </p>
        {stats.rushBest > 0 && <p className="rush-text">Your best: <strong>{stats.rushBest}</strong></p>}
        <button className="btn" type="button" onClick={start}>
          Start
        </button>
      </div>
    )
  }

  if (phase === 'over') {
    return (
      <div className="rush-card">
        <h1 className="rush-title">{newBest ? 'New best!' : endReason === 'lives' ? 'Out of lives' : 'Time!'}</h1>
        <div className="rush-score">{score}</div>
        <p className="rush-text">
          {score} solved · {misses} missed · best {stats.rushBest}
        </p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          <button className="btn" type="button" onClick={start}>
            Play again
          </button>
        </div>
        {results.length > 0 && (
          <>
            <div className="filter-section-label" style={{ marginTop: 20 }}>
              This run (open any to study it)
            </div>
            <div className="rush-results">
              {results.map(({ puzzle: p, solved }, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={`rush-result ${solved ? 'solved' : 'failed'}`}
                  onClick={() => onOpenPuzzle(p)}
                  title={p.themes.slice(0, 3).map(themeLabel).join(', ')}
                  aria-label={`Puzzle ${i + 1}, rated ${p.rating}, ${solved ? 'solved' : 'missed'}`}
                >
                  <span>{i + 1}</span>
                  <span className="rush-result-rating">{p.rating}</span>
                  <span>{solved ? '✓' : '✗'}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <>
    <h1 className="sr-only">Puzzle Rush</h1>
    <PuzzleBoard puzzle={puzzle} rush onPuzzleEnd={onPuzzleEnd}>
      <div className="rush-hud">
        <div>
          <div className="rush-hud-value">{formatClock(remaining)}</div>
          <div className="stat-label">Time</div>
        </div>
        <div>
          <div className="rush-hud-value">{score}</div>
          <div className="stat-label">Score</div>
        </div>
        <div>
          <div className="rush-hud-value rush-lives" role="img" aria-label={`${LIVES - misses} lives left`}>
            {Array.from({ length: LIVES }, (_, i) => (
              <span key={i} className={i < LIVES - misses ? 'life' : 'life lost'} />
            ))}
          </div>
          <div className="stat-label">Lives</div>
        </div>
      </div>
    </PuzzleBoard>
    </>
  )
}
