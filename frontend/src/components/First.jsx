import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { loadPuzzles } from '../lib/puzzleData'
import { playSound, preloadSounds } from '../lib/sound'
import { go } from '../lib/route'
import Board from './Board'
import { Brand } from './Nav'

// White plays Re8, checkmate.
const FEN = '6k1/p4ppp/8/8/8/2P5/1r3PPP/4R1K1 w - - 0 1'
const WRONG_MOVE_MS = 900

// What a new visitor sees before anything else: one easy puzzle, which
// doesn't count. The real puzzles download while they're busy with it.
// onDone(startingRating): null when they'd rather skip.
export default function First({ onDone }) {
  const game = useRef(new Chess(FEN))
  const [fen, setFen] = useState(FEN)
  const [selected, setSelected] = useState(null)
  const [mark, setMark] = useState(null)
  const [tries, setTries] = useState(0)
  const [solved, setSolved] = useState(false)
  const resetTimer = useRef(null)
  const choices = useRef(null)

  useEffect(() => {
    preloadSounds()
    loadPuzzles().catch(() => {}) // the next page shows the error if it still fails
    return () => clearTimeout(resetTimer.current)
  }, [])

  useEffect(() => {
    if (!solved) return
    choices.current?.focus({ preventScroll: true })
    choices.current?.parentElement.lastElementChild.scrollIntoView({ block: 'nearest' })
  }, [solved])

  function play(from, to) {
    if (solved || resetTimer.current) return false
    let move
    try {
      move = game.current.move({ from, to })
    } catch {
      return false
    }
    setFen(game.current.fen())
    setSelected(null)
    if (game.current.isCheckmate()) {
      playSound('move')
      playSound('solved')
      setMark({ square: to, kind: 'correct' })
      setSolved(true)
      return true
    }
    playSound('wrong')
    setMark({ square: move.to, kind: 'wrong' })
    setTries((n) => n + 1)
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null
      game.current = new Chess(FEN)
      setFen(FEN)
      setMark(null)
    }, WRONG_MOVE_MS)
    return true
  }

  function onSquareClick(square) {
    if (solved || resetTimer.current) return
    if (game.current.get(square)?.color === 'w') setSelected(square === selected ? null : square)
    else if (selected && !play(selected, square)) setSelected(null)
  }

  function leave(page, rating = null) {
    onDone(rating)
    go(page)
  }

  return (
    <div className="first">
      <main className={`first-main first-play${solved ? ' solved' : ''}`}>
        <Brand />
        <div className="first-text">
          <h1>
            {solved ? (
              <>
                Checkmate. <em>You found it.</em>
              </>
            ) : (
              <>
                White can end the game in one move. <em>Find it.</em>
              </>
            )}
          </h1>
          {!solved && <p className="first-hint">Drag a piece, or click it and then click where it goes.</p>}
        </div>
        <div className="first-board">
          <Board
            position={fen}
            orientation="white"
            interactive={!solved}
            selected={selected}
            mark={mark}
            onSquareClick={onSquareClick}
            onPieceDrop={play}
            customSquareStyles={selected ? { [selected]: { backgroundColor: 'rgba(40, 150, 105, 0.6)' } } : undefined}
          />
        </div>
        <div className="first-say">
          <p className={`first-verdict ${solved ? 'good' : 'wrong'}`} role="status">
            {solved
              ? 'The king was stuck behind its own pawns.'
              : tries > 1
                ? 'Not yet. What could the rook do?'
                : tries === 1 && 'Not that one. Look at where the black king can go.'}
          </p>
          {solved ? (
            <>
              <h2 ref={choices} tabIndex={-1}>
                How much chess do you play?
              </h2>
              <div className="first-choices">
                <button type="button" onClick={() => leave('play/mateIn1', 800)}>
                  <strong>I'm new to this</strong>
                  <span>Start with easy checkmates, one move each.</span>
                </button>
                <button type="button" onClick={() => leave('daily', 1200)}>
                  <strong>I know the basics</strong>
                  <span>Try today's puzzle, then play at your level.</span>
                </button>
                <button type="button" onClick={() => leave('play', 1700)}>
                  <strong>I play a lot</strong>
                  <span>Go straight to harder puzzles.</span>
                </button>
              </div>
            </>
          ) : (
            <button className="text-link" type="button" onClick={() => leave('browse')}>
              Skip
            </button>
          )}
        </div>
      </main>
    </div>
  )
}
