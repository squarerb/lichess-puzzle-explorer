import { useEffect, useMemo, useRef, useState } from 'react'
import PuzzleBoard from './PuzzleBoard'
import RaceShare from './RaceShare'
import { getAllPuzzles } from '../lib/puzzleData'
import { LIVES, RUN_MS, compareRuns, decodeRace, encodeRun, isOutAt, loadRun, newSeed, raceCourse, saveRun, scoreAt, scoreOf } from '../lib/race'
import { recordRushRun } from '../lib/stats'

function formatClock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// Puzzle Rush: as many puzzles as possible in 3 minutes, getting harder each
// time; three misses end the run early. Runs don't touch ratings or streaks.
// code: a race link. The puzzles are then the ones in the link, and the run in
// it is played back alongside.
export default function PuzzleRush({ code, stats, onStatsChange }) {
  const race = useMemo(() => (code ? decodeRace(code, getAllPuzzles()) : null), [code])
  const [seed, setSeed] = useState(() => race?.seed ?? newSeed())
  const course = useMemo(() => race?.course ?? raceCourse(getAllPuzzles(), seed), [race, seed])
  // Already raced here: go straight to the comparison.
  const [results, setResults] = useState(() => (race && loadRun(race.seed)) || []) // { solved, at }, see lib/race.js
  const [phase, setPhase] = useState(() => (race && loadRun(race.seed) ? 'over' : 'ready')) // ready | running | over
  const [elapsed, setElapsed] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const startedAtRef = useRef(0)
  // The board calls onPuzzleEnd from a timeout, so read live values via refs.
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const resultsRef = useRef(results)
  resultsRef.current = results

  const score = scoreOf(results)
  const misses = results.length - score

  function start() {
    setResults([])
    setNewBest(false)
    setElapsed(0)
    startedAtRef.current = Date.now()
    setPhase('running')
  }

  function playAgain() {
    setSeed(newSeed())
    start()
  }

  function finish(run) {
    setNewBest(scoreOf(run) > (stats.rushBest ?? 0))
    onStatsChange(recordRushRun(scoreOf(run), run.length))
    saveRun(seed, run)
    setPhase('over')
  }

  // Clock: ticks while running, ends the run at zero.
  useEffect(() => {
    if (phase !== 'running') return
    const id = setInterval(() => {
      const gone = Date.now() - startedAtRef.current
      setElapsed(gone)
      if (gone >= RUN_MS) {
        clearInterval(id)
        finish(resultsRef.current)
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function onPuzzleEnd(result) {
    if (phaseRef.current !== 'running') return
    const at = Math.min(Date.now() - startedAtRef.current, RUN_MS)
    const next = [...resultsRef.current, { solved: result === 'solved', at }]
    setResults(next)
    if (next.length - scoreOf(next) >= LIVES || next.length >= course.length) finish(next)
  }

  if (code && !race) {
    return (
      <div className="rush-card">
        <h1 className="rush-title">This race link doesn't work</h1>
        <p className="rush-text">Part of it may be missing, or the puzzles have changed since it was made. Ask your friend for a new one, or start a race yourself.</p>
        <a className="btn" href="#/rush">
          Start a race
        </a>
      </div>
    )
  }

  if (phase === 'ready') {
    return (
      <div className="rush-card">
        <h1 className="rush-title">{race ? `${race.name} wants to race you` : 'Puzzle Rush'}</h1>
        {race ? (
          <p className="rush-text">
            {race.name} solved <strong>{scoreOf(race.run)}</strong> in 3 minutes. You get the same puzzles in the same order, and
            you'll see how far {race.name} was as you play. Three misses and your run is over.
          </p>
        ) : (
          <>
            <p className="rush-text">
              Solve as many puzzles as you can in 3 minutes. They start easy and get harder each time. Three misses and the
              run is over. Rush runs don't affect your rating or streaks.
            </p>
            <p className="rush-text">Afterwards you can send your run to a friend, who gets the same puzzles and races you.</p>
            {stats.rushBest > 0 && <p className="rush-text">Your best: <strong>{stats.rushBest}</strong></p>}
          </>
        )}
        <button className="btn" type="button" onClick={start}>
          Start
        </button>
      </div>
    )
  }

  if (phase === 'over') {
    const own = race && encodeRun(race.run) === encodeRun(results) // opened their own link
    const rival = race && !own ? race : null
    const won = rival ? compareRuns(results, rival.run) : 0
    const title = rival
      ? won > 0
        ? `You beat ${rival.name}!`
        : won < 0
          ? `${rival.name} won this one`
          : "It's a draw"
      : newBest
        ? 'New best!'
        : own
          ? 'Your run'
          : misses >= LIVES
            ? 'Out of lives'
            : 'Time!'
    const rows = course.slice(0, Math.max(results.length, rival?.run.length ?? 0))
    return (
      <div className="rush-card">
        <h1 className="rush-title">{title}</h1>
        {rival ? (
          <div className="race-scores">
            <div>
              <div className="rush-score">{score}</div>
              You
            </div>
            <div>
              <div className="rush-score">{scoreOf(rival.run)}</div>
              {rival.name}
            </div>
          </div>
        ) : (
          <div className="rush-score">{score}</div>
        )}
        <p className="rush-text">
          {rival
            ? score === scoreOf(rival.run) && won !== 0
              ? `You solved the same number, but ${won > 0 ? 'you' : rival.name} got there first.`
              : `You missed ${misses}, ${rival.name} missed ${rival.run.length - scoreOf(rival.run)}.`
            : `${score} solved, ${misses} missed. Your best is ${stats.rushBest}.`}
        </p>
        <RaceShare
          seed={seed}
          course={course}
          run={results}
          title={rival ? `Send your run to ${rival.name}` : 'Race a friend'}
          text={
            rival
              ? "They'll see how you compare, puzzle by puzzle."
              : 'Send them this link. They get the same puzzles and race your run, whenever they like.'
          }
        />
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          {race ? (
            <a className="btn btn-secondary" href="#/rush">
              New race
            </a>
          ) : (
            <button className="btn btn-secondary" type="button" onClick={playAgain}>
              Play again
            </button>
          )}
        </div>
        {rows.length > 0 && (
          <table className="race-table">
            <caption>Pick any puzzle to study it.</caption>
            <thead>
              <tr>
                <th scope="col">Puzzle</th>
                <th scope="col">Rating</th>
                <th scope="col">You</th>
                {rival && <th scope="col">{rival.name}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <a href={`#/puzzle/${p.id}`} aria-label={`Puzzle ${i + 1}`}>
                      {i + 1}
                    </a>
                  </td>
                  <td>{p.rating}</td>
                  <Result run={results} i={i} />
                  {rival && <Result run={rival.run} i={i} />}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  return (
    <>
      <h1 className="sr-only">{race ? `Race against ${race.name}` : 'Puzzle Rush'}</h1>
      <PuzzleBoard puzzle={course[results.length]} rush onPuzzleEnd={onPuzzleEnd}>
        <div className="rush-hud">
          <div>
            <div className="rush-hud-value">{formatClock(RUN_MS - elapsed)}</div>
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
          {race && (
            <div className="race-lanes">
              <Lane name="You" score={score} full={Math.max(scoreOf(race.run), score, 1)} you />
              <Lane
                name={race.name}
                score={scoreAt(race.run, elapsed)}
                full={Math.max(scoreOf(race.run), score, 1)}
                out={isOutAt(race.run, elapsed)}
              />
            </div>
          )}
        </div>
      </PuzzleBoard>
    </>
  )
}

function Lane({ name, score, full, you = false, out = false }) {
  return (
    <div className={`race-lane${you ? ' you' : ''}`}>
      <span className="race-lane-name">{name}</span>
      <span className="race-lane-track" aria-hidden="true">
        <span style={{ width: `${(score / full) * 100}%` }} />
      </span>
      <span className="race-lane-score">
        {score}
        {out && <span className="race-lane-out"> out</span>}
      </span>
    </div>
  )
}

function Result({ run, i }) {
  const r = run[i]
  if (!r) return <td className="race-none">not reached</td>
  const seconds = ((r.at - (run[i - 1]?.at ?? 0)) / 1000).toFixed(1)
  return (
    <td className={r.solved ? 'race-solved' : 'race-missed'}>
      {r.solved ? 'Solved' : 'Missed'} <span>{seconds}s</span>
    </td>
  )
}
