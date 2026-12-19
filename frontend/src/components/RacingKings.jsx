import { useEffect, useState } from 'react'
import { LEVELS, loadRacingSolved, saveRacingSolved } from '../lib/racing'
import { go } from '../lib/route'
import PuzzleBoard from './PuzzleBoard'

const atLevel = (puzzles, level) => puzzles.filter((p) => p.level === level)

// The next unsolved puzzle of this level after this one. Easier ones come first.
function pick(puzzles, level, solved, after) {
  const all = atLevel(puzzles, level)
  const at = all.findIndex((p) => p.id === after) + 1
  const order = [...all.slice(at), ...all.slice(0, at)]
  return order.find((p) => !solved.has(p.id) && p.id !== after) ?? order[0] ?? null
}

// id: a puzzle from a shared link, or undefined.
export default function RacingKings({ id }) {
  const [puzzles, setPuzzles] = useState(null) // null while loading
  const [failed, setFailed] = useState(false)
  const [solved, setSolved] = useState(loadRacingSolved)
  const [puzzle, setPuzzle] = useState(null)
  const [level, setLevel] = useState(0)

  useEffect(() => {
    import('../data/racing.json').then(
      (m) => setPuzzles(m.default),
      () => setFailed(true)
    )
  }, [])

  useEffect(() => {
    if (!puzzles || (puzzle && !id)) return
    const linked = puzzles.find((p) => p.id === id)
    if (linked) setLevel(linked.level)
    setPuzzle(linked ?? pick(puzzles, level, solved))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, id])

  function next(newLevel = level) {
    setLevel(newLevel)
    setPuzzle(pick(puzzles, newLevel, solved, newLevel === level ? puzzle?.id : undefined))
    if (id) go('racing')
  }

  function onResult(result) {
    if (result !== 'solved') return
    const ids = new Set(solved).add(puzzle.id)
    setSolved(ids)
    saveRacingSolved(ids)
  }

  return (
    <>
      <div className="page-head">
        <h1>Racing Kings</h1>
        <p>
          The first king to reach the 8th rank wins, and nobody is allowed to give check. Both sides run up the board. If White gets there first
          but Black can follow on the next move, it's a draw.
        </p>
      </div>
      {puzzles && (
        <div className="hill-levels" role="group" aria-label="Difficulty">
          {LEVELS.map(({ name, text }, i) => {
            const all = atLevel(puzzles, i)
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
        <PuzzleBoard racing puzzle={puzzle} onNext={() => next()} onResult={onResult} autoNext={false} />
      ) : (
        <div className="empty-state" role="status">
          {failed ? "Couldn't load these puzzles. Check your connection and reload the page." : 'Loading puzzles…'}
        </div>
      )}
    </>
  )
}
