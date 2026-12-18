import { useEffect, useState } from 'react'
import { LEVELS, levelOf, loadHillSolved, saveHillSolved } from '../lib/hill'
import { go } from '../lib/route'
import PuzzleBoard from './PuzzleBoard'

// A puzzle of this level, unsolved if there are any left, and not `not`.
function pick(puzzles, level, solved, not) {
  const pool = puzzles.filter((p) => levelOf(p) === level && p.id !== not)
  const fresh = pool.filter((p) => !solved.has(p.id))
  const from = fresh.length > 0 ? fresh : pool
  return from[Math.floor(Math.random() * from.length)] ?? null
}

// id: a puzzle from a shared link, or undefined.
export default function KingOfTheHill({ id }) {
  const [puzzles, setPuzzles] = useState(null) // null while loading
  const [failed, setFailed] = useState(false)
  const [solved, setSolved] = useState(loadHillSolved)
  const [puzzle, setPuzzle] = useState(null)
  const [level, setLevel] = useState(0)

  useEffect(() => {
    import('../data/hill.json').then(
      (m) => setPuzzles(m.default),
      () => setFailed(true)
    )
  }, [])

  useEffect(() => {
    if (!puzzles) return
    const linked = puzzles.find((p) => p.id === id)
    if (linked) setLevel(levelOf(linked))
    setPuzzle(linked ?? pick(puzzles, level, loadHillSolved()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, id])

  function next(newLevel = level) {
    setLevel(newLevel)
    setPuzzle(pick(puzzles, newLevel, solved, puzzle?.id))
    if (id) go('hill')
  }

  function onResult(result) {
    if (result !== 'solved') return
    const ids = new Set(solved).add(puzzle.id)
    setSolved(ids)
    saveHillSolved(ids)
  }

  return (
    <>
      <div className="page-head">
        <h1>King of the Hill</h1>
        <p>Normal chess with one more way to win. Get your king to one of the four marked squares in the centre (d4, e4, d5 or e5). Checkmate still wins too.</p>
      </div>
      {puzzles && (
        <div className="hill-levels" role="group" aria-label="Difficulty">
          {LEVELS.map(({ name, text }, i) => {
            const all = puzzles.filter((p) => levelOf(p) === i)
            return (
              <button key={name} type="button" aria-pressed={i === level} onClick={() => next(i)}>
                <strong>{name}</strong>
                <span>{text}</span>
                <span>
                  {all.filter((p) => solved.has(p.id)).length} of {all.length} solved
                </span>
              </button>
            )
          })}
        </div>
      )}
      {puzzle ? (
        <PuzzleBoard hill puzzle={puzzle} onNext={() => next()} onResult={onResult} />
      ) : (
        <div className="empty-state" role="status">
          {failed ? "Couldn't load these puzzles. Check your connection and reload the page." : 'Loading puzzles…'}
        </div>
      )}
    </>
  )
}
