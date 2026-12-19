import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import Board from './Board'
import { recordResult } from '../lib/stats'
import { getAllPuzzles } from '../lib/puzzleData'
import { themeDescription } from '../lib/themeGlossary'
import { playSound, preloadSounds } from '../lib/sound'
import { analyse } from '../lib/engine'
import { explainMove } from '../lib/explain'
import { HILL, LEVELS, explainHillMove, levelOf, reachesHill } from '../lib/hill'
import { GOALS, LEVELS as RACING_LEVELS, explainRacingMove, racingMoves, racingResult, studyUrl } from '../lib/racing'
import { difficultyName, themeLabel } from '../lib/topics'

// How long a wrong move stays on the board (cross + shake) before the
// puzzle automatically resets to its starting position.
const WRONG_MOVE_RESET_MS = 1000
// After a miss the engine looks for the reply that shows what's wrong with the
// move. If it has nothing by then (a slow phone, no connection), the puzzle
// just resets.
const ENGINE_THINK_MS = 500
const EXPLAIN_TIMEOUT_MS = 8000
// Pause on a solved rush puzzle before the next one loads.
const RUSH_SOLVED_PAUSE_MS = 450

// Delay before the opponent's automatic reply, long enough for the
// correct-move tick to register.
const REPLY_DELAY_MS = 500

// Time between moves when "Show solution" plays the line out.
const PLAYBACK_MS = 900

const PROMOTIONS = [
  ['q', 'Queen'],
  ['r', 'Rook'],
  ['b', 'Bishop'],
  ['n', 'Knight'],
]

const LAST_MOVE_STYLE = { backgroundColor: 'rgba(247, 206, 70, 0.6)' }
// Blue, as gold already means the last move and the King of the Hill centre.
const EIGHTH_RANK = [...'abcdefgh'].map((file) => `${file}8`)
const HINT_STYLE = { backgroundColor: '#5b9be6' }

function isPromotionMove(game, from, to) {
  if (!game) return false
  return game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion)
}

function sampleWithoutReplacement(arr, n) {
  const pool = [...arr]
  const picked = []
  while (pool.length > 0 && picked.length < n) {
    const i = Math.floor(Math.random() * pool.length)
    picked.push(pool.splice(i, 1)[0])
  }
  return picked
}

function uciToMoveObj(uci) {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci.slice(4) : 'q',
  }
}

function playMoveSound(move) {
  playSound(move.captured ? 'capture' : 'move')
}

const lichessUser = (name) => (
  <a href={`https://lichess.org/@/${name}`} target="_blank" rel="noreferrer">
    {name}
  </a>
)

function moveToUci(move) {
  return move.from + move.to + (move.promotion ? move.promotion : '')
}

// Lichess puzzle convention: `fen` is the position BEFORE moves[0].
// moves[0] is auto-played as the "setup" move, then the player must find
// moves[1], the opponent auto-replies with moves[2], and so on.
// rush: Puzzle Rush mode. Results aren't recorded to stats, there's no hint
// or retry, and the puzzle ends after one miss: onPuzzleEnd('solved' |
// 'failed') fires once the feedback has shown. `children` renders at the top
// of the side column (the rush HUD).
// hill: a King of the Hill puzzle. Nothing goes into the stats either; onResult
// gets 'solved' or 'failed' instead.
// racing: a Racing Kings puzzle, with no stats either. Most start with the
// player's move, so moves[0] is null. `also` and `bad` list the other moves
// that work and the answers to those that don't, for each move to find, and
// `rest` is how the game goes on, to look through afterwards.
export default function PuzzleBoard({
  puzzle,
  onNext,
  onSelectPuzzle,
  onResult,
  nextLabel = 'Next puzzle',
  autoNext = true, // move on by itself after a solve, unless the player stays
  rush = false,
  hill = false,
  racing = false,
  onPuzzleEnd,
  children,
}) {
  const variant = hill || racing
  const firstView = puzzle?.moves[0] ? 1 : 0 // where stepping back through the moves ends
  const gameRef = useRef(null)
  const [fen, setFen] = useState('')
  const [moveIndex, setMoveIndex] = useState(1)
  const [status, setStatus] = useState('thinking') // thinking | correct | incorrect
  const [solver, setSolver] = useState('white')
  // Both kings run up the board in Racing Kings, so it is never turned round.
  const orientation = racing ? 'white' : solver
  const [gaveCheck, setGaveCheck] = useState(false) // tried a check, which Racing Kings forbids
  const [otherWay, setOtherWay] = useState(false) // solved with a move that isn't the main line's
  const [resultRecorded, setResultRecorded] = useState(false)
  const [hintSquare, setHintSquare] = useState(null)
  const [hintShownThisMove, setHintShownThisMove] = useState(false)
  const [hintUsedThisPuzzle, setHintUsedThisPuzzle] = useState(false)
  const [moveHistory, setMoveHistory] = useState([]) // chess.js verbose moves, each with its position in `after`
  const [lastMove, setLastMove] = useState(null)
  // Once the puzzle is over: how many moves of moveHistory the board shows.
  // Null while it's still being solved.
  const [viewed, setViewed] = useState(null)
  const [playing, setPlaying] = useState(false) // the solution is playing out by itself
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [moveMark, setMoveMark] = useState(null)
  const [pendingPromotion, setPendingPromotion] = useState(null) // { from, to, keyboard } for click-to-move
  const [copied, setCopied] = useState(false)
  const [missed, setMissed] = useState(false) // missed at least once on this puzzle
  const [solveTimeMs, setSolveTimeMs] = useState(null)
  const startTimeRef = useRef(0)
  const resetTimerRef = useRef(null)
  const replyTimerRef = useRef(null)
  // Why the last wrong move was wrong: null, 'looking' or { text, fine }.
  const [why, setWhy] = useState(null)
  const [stay, setStay] = useState(false) // don't take the wrong move back, or go to the next puzzle, by itself
  const explainRef = useRef(0) // goes up to cancel an explanation still on its way

  // Cancels the pending wrong-move auto-reset, explanation and opponent reply,
  // so none can fire into a puzzle that has since been reset or replaced.
  function clearTimers() {
    explainRef.current += 1
    clearTimeout(resetTimerRef.current)
    clearTimeout(replyTimerRef.current)
    resetTimerRef.current = null
    replyTimerRef.current = null
  }

  useEffect(() => {
    preloadSounds()
    return clearTimers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function viewMove(count) {
    const next = Math.min(Math.max(count, firstView), moveHistory.length)
    if (next === viewed) return
    setMoveMark(null)
    setViewed(next)
    if (next > 0) playMoveSound(moveHistory[next - 1])
  }

  function stepTo(count) {
    setPlaying(false)
    setStay(true)
    viewMove(count)
  }

  useEffect(() => {
    if (!playing) return
    if (viewed >= moveHistory.length) {
      setPlaying(false)
      return
    }
    const id = setTimeout(() => viewMove(viewed + 1), PLAYBACK_MS)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, viewed, moveHistory])

  // Left and right arrow keys step through a finished puzzle.
  useEffect(() => {
    if (viewed == null || rush) return
    function onKeyDown(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, select, textarea, .modal-dialog, .nav')) return
      if (e.key === 'ArrowLeft') stepTo(viewed - 1)
      else if (e.key === 'ArrowRight') stepTo(viewed + 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Puts the board at the start of the puzzle, with the opponent's first move
  // already played.
  function setUpBoard() {
    clearTimers()
    setMoveMark(null)
    setWhy(null)
    setPendingPromotion(null)
    const game = new Chess(puzzle.fen)
    setLastMove(puzzle.moves[0] ? game.move(uciToMoveObj(puzzle.moves[0])) : null)
    gameRef.current = game
    setFen(game.fen())
    setMoveHistory(game.history({ verbose: true }))
    setMoveIndex(1)
    setStatus('thinking')
    setHintSquare(null)
    setHintShownThisMove(false)
    setHintUsedThisPuzzle(false)
    setSelectedSquare(null)
    setViewed(null)
    setPlaying(false)
    setGaveCheck(false)
    setOtherWay(false)
    return game
  }

  useEffect(() => {
    if (!puzzle) return
    const game = setUpBoard()
    setResultRecorded(false)
    setSolver(game.turn() === 'w' ? 'white' : 'black')
    setMissed(false)
    setSolveTimeMs(null)
    setCopied(false)
    startTimeRef.current = Date.now()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle])

  const totalPlayerMoves = useMemo(() => {
    if (!puzzle) return 0
    // player moves are odd indices: 1, 3, 5, ...
    return Math.ceil((puzzle.moves.length - 1) / 2)
  }, [puzzle])

  const playerMovesSoFar = Math.floor(moveIndex / 2)

  const similarPuzzles = useMemo(() => {
    if (!puzzle || variant) return []
    const topTheme = puzzle.themes[0]
    const candidates = getAllPuzzles().filter((p) => p.id !== puzzle.id && p.themes.includes(topTheme))
    return sampleWithoutReplacement(candidates, 4)
  }, [puzzle])

  // Only the first result on a puzzle counts, and its time runs from when the
  // puzzle appeared.
  function record(result) {
    if (variant) onResult?.(result)
    if (resultRecorded || rush || variant) return
    const timeMs = Date.now() - startTimeRef.current
    const updated = recordResult(puzzle, result, { hintUsed: hintUsedThisPuzzle, timeMs })
    setResultRecorded(true)
    onResult?.(updated)
  }

  function finishSolved() {
    setStatus('correct')
    setStay(false)
    playSound('solved')
    setViewed(gameRef.current.history().length)
    if (!resultRecorded && !missed) setSolveTimeMs(Date.now() - startTimeRef.current)
    record('solved')
    if (rush) replyTimerRef.current = setTimeout(() => onPuzzleEnd?.('solved'), RUSH_SOLVED_PAUSE_MS)
  }

  function finishFailed() {
    setStatus('incorrect')
    setMissed(true)
    record('failed')
  }

  // Shared by both drag-and-drop and click-to-move — attempts the move,
  // checks it against the puzzle's solution, and advances/fails the puzzle
  // accordingly. Returns true if a move was accepted as a legal chess move
  // (right OR wrong for the puzzle), false if it was illegal and rejected.
  function attemptMove(sourceSquare, targetSquare, promotion = 'q') {
    if (status !== 'thinking' || !gameRef.current || replyTimerRef.current) return false
    const game = gameRef.current
    const expected = puzzle.moves[moveIndex]

    let move
    try {
      move = game.move({ from: sourceSquare, to: targetSquare, promotion })
    } catch {
      return false
    }
    if (!move) return false
    if (racing && game.isCheck()) {
      game.undo()
      setGaveCheck(true)
      return false
    }
    setGaveCheck(false)

    // Exact UCI match, so promoting to the wrong piece counts as a miss. The
    // exception is checkmate: the data stores only one solution, but any move
    // that mates (or climbs the hill) is just as good (Lichess accepts these too).
    const isWin = game.isCheckmate() || (hill && reachesHill(move)) || (racing && racingResult(game) === move.color)
    const isOther = racing && puzzle.also[(moveIndex - 1) / 2].includes(moveToUci(move))
    if (moveToUci(move) !== expected && !isWin && !isOther) {
      // Wrong solution move: leave it on the board briefly so the cross and
      // shake show on the square it landed on, mark the attempt failed, then
      // show the reply that punishes it.
      setFen(game.fen())
      setLastMove(move)
      playSound('wrong')
      setMoveMark({ square: move.to, kind: 'wrong' })
      setHintSquare(null)
      finishFailed()
      clearTimers()
      if (rush) resetTimerRef.current = setTimeout(() => onPuzzleEnd?.('failed'), WRONG_MOVE_RESET_MS * 0.7)
      else explain(move, expected)
      return true
    }

    setFen(game.fen())
    setLastMove(move)
    playMoveSound(move)
    setMoveHistory(game.history({ verbose: true }))
    setMoveMark({ square: move.to, kind: 'correct' })
    setHintSquare(null) // clear any hint highlight once a move is played
    setHintShownThisMove(false) // and re-enable the hint button for the next move in this puzzle
    const nextIndex = moveIndex + 1

    if (isWin || isOther || nextIndex >= puzzle.moves.length) {
      setMoveIndex(puzzle.moves.length)
      setOtherWay(isOther)
      finishSolved()
      if (racing && moveToUci(move) === expected) addRest(game)
      return true
    }

    // opponent's automatic reply
    replyTimerRef.current = setTimeout(() => {
      replyTimerRef.current = null
      const reply = puzzle.moves[nextIndex]
      const replyMove = game.move(uciToMoveObj(reply))
      setFen(game.fen())
      setLastMove(replyMove)
      playMoveSound(replyMove)
      setMoveHistory(game.history({ verbose: true }))
      setMoveIndex(nextIndex + 1)
      setMoveMark(null)
    }, REPLY_DELAY_MS)

    return true
  }

  // Adds the moves after the puzzle's end to the list, without showing them yet.
  function addRest(game) {
    for (const uci of puzzle.rest) game.move(uciToMoveObj(uci))
    setMoveHistory(game.history({ verbose: true }))
  }

  // Plays the opponent's best answer to a wrong move and says what it does.
  // A bar then counts down (its length is in the CSS) to taking the move back.
  async function explain(move, expected) {
    const id = explainRef.current
    setWhy('looking')
    setStay(false)
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const [result] = await Promise.all([
      Promise.race([
        hill
          ? explainHillMove(move.before, moveToUci(move))
          : racing
            ? explainRacingMove(move.before, moveToUci(move), puzzle.goal, puzzle.bad[(moveIndex - 1) / 2][moveToUci(move)])
            : explainMove(move.before, moveToUci(move), expected, (position) => analyse(position, ENGINE_THINK_MS)),
        pause(EXPLAIN_TIMEOUT_MS),
      ]).catch(() => null),
      pause(WRONG_MOVE_RESET_MS),
    ])
    if (id !== explainRef.current) return
    if (!result) {
      takeBack()
      return
    }
    if (result.reply) {
      setMoveMark(null)
      setFen(result.reply.after)
      setLastMove(result.reply)
      playMoveSound(result.reply)
    }
    setWhy(result)
  }

  function onPieceDrop(sourceSquare, targetSquare) {
    const accepted = attemptMove(sourceSquare, targetSquare)
    if (accepted) setSelectedSquare(null)
    return accepted
  }

  // Drag-and-drop promotions open react-chessboard's piece picker on their
  // own; click-to-move promotions open it through pendingPromotion.
  function onPromotionCheck(sourceSquare, targetSquare) {
    return status === 'thinking' && isPromotionMove(gameRef.current, sourceSquare, targetSquare)
  }

  // piece is e.g. 'wN', or undefined when the picker is dismissed.
  function onPromotionPieceSelect(piece, from, to) {
    const source = from ?? pendingPromotion?.from
    const target = to ?? pendingPromotion?.to
    setPendingPromotion(null)
    setSelectedSquare(null)
    if (!piece || !source || !target) return false
    return attemptMove(source, target, piece[1].toLowerCase())
  }

  function pieceColorAt(square) {
    const piece = gameRef.current?.get(square)
    return piece ? piece.color : null
  }

  // Click-to-move: click a piece to select it (highlighted), then click a
  // destination square to move there. Click the same square again to
  // deselect, or click a different one of your own pieces to switch
  // selection instead of attempting an illegal move.
  function onSquareClick(square, keyboard = false) {
    if (status !== 'thinking' || !gameRef.current) return
    const turnColor = gameRef.current.turn()

    if (!selectedSquare) {
      if (pieceColorAt(square) === turnColor) {
        setSelectedSquare(square)
      }
      return
    }

    if (square === selectedSquare) {
      setSelectedSquare(null)
      return
    }

    if (pieceColorAt(square) === turnColor) {
      setSelectedSquare(square)
      return
    }

    if (isPromotionMove(gameRef.current, selectedSquare, square)) {
      setPendingPromotion({ from: selectedSquare, to: square, keyboard })
      return
    }

    attemptMove(selectedSquare, square)
    setSelectedSquare(null)
  }

  // Reveals only the source square of the solution move — enough to nudge
  // you toward the right idea without just handing over the answer.
  function showHint() {
    if (status !== 'thinking') return
    const expected = puzzle.moves[moveIndex]
    setHintSquare(expected.slice(0, 2))
    setHintShownThisMove(true)
    setHintUsedThisPuzzle(true)
  }

  // Goes back to the start of the puzzle and plays the solution out.
  function showSolution() {
    if (!gameRef.current || !puzzle) return
    clearTimers()
    setWhy(null)
    setMoveMark(null)
    setPendingPromotion(null)
    const game = new Chess(puzzle.fen)
    for (const uci of puzzle.moves) {
      if (uci) game.move(uciToMoveObj(uci))
    }
    gameRef.current = game
    if (racing) addRest(game)
    setFen(game.fen())
    setMoveHistory(game.history({ verbose: true }))
    setMoveIndex(puzzle.moves.length)
    setHintSquare(null)
    setSelectedSquare(null)
    setViewed(firstView)
    setPlaying(true)
    finishFailed()
  }

  async function copyLink() {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}#/${hill ? 'hill' : racing ? 'racing' : 'puzzle'}/${puzzle.id}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  // Takes back a wrong move, so the player can try again from where it was made.
  function takeBack() {
    clearTimers()
    const game = gameRef.current
    if (game.history().length + 1 - firstView > moveIndex) game.undo()
    setMoveMark(null)
    setWhy(null)
    setSelectedSquare(null)
    setHintShownThisMove(false)
    setFen(game.fen())
    setLastMove(game.history({ verbose: true }).at(-1) ?? null)
    setStatus('thinking')
  }

  // Once the solution has been shown, trying again means the whole puzzle.
  function retry() {
    if (viewed == null) takeBack()
    else setUpBoard()
  }

  if (!puzzle) {
    return (
      <div className="empty-state">
        <h2 className="empty-state-title">No puzzle here</h2>
        <div>Pick one from the Browse page.</div>
      </div>
    )
  }

  // Looking at the moves or the details of a puzzle means the player isn't done.
  const staysOnUse = {
    onClick: () => setStay(true),
    onFocus: (e) => e.target.matches(':focus-visible') && setStay(true),
  }
  const movingOn = status === 'correct' && autoNext && !rush && !stay
  const countingDown = movingOn || (why?.text && !stay)

  const viewedMove = viewed != null ? moveHistory[viewed - 1] : null
  const boardFen = viewed === 0 ? puzzle.fen : (viewedMove?.after ?? fen)
  const highlighted = viewed === 0 ? null : (viewedMove ?? lastMove)
  // What the puzzle is about would give it away, so that waits until the end.
  const over = viewed != null
  const solutionShown = viewed != null && status === 'incorrect'

  // Side to move comes straight from the FEN, so it also flips during the
  // opponent's automatic reply. The player is always `solver`.
  const sideToMove = boardFen.split(' ')[1] === 'b' ? 'black' : 'white'
  const sideLabel = (c) => (c === 'white' ? 'White' : 'Black')

  function racingEnding() {
    if (otherWay) return '. Your move works too.'
    const result = lastMove && racingResult(new Chess(lastMove.after))
    if (result === solver[0]) return '. Your king won the race.'
    if (result === 'draw') return ". It's a draw."
    if (puzzle.goal === 'best') return '. That was the best move.'
    return puzzle.goal === 'win' ? `. ${sideLabel(solver)} is winning from here.` : '. The draw is safe from here.'
  }

  // Racing Kings: the moves after the puzzle's end are only there to look at.
  const solvedAt = racing && moveHistory.length > puzzle.moves.length - 1 + firstView ? puzzle.moves.length - 1 + firstView : moveHistory.length
  const hasRest = solvedAt < moveHistory.length
  const inRest = viewed != null && viewed > solvedAt

  const timeText = solveTimeMs != null ? ` in ${(solveTimeMs / 1000).toFixed(1)}s` : ''
  const statusText =
    status === 'correct'
      ? missed
        ? `Solved on a retry${racing ? racingEnding() : '.'}`
        : `Solved${timeText}${hintUsedThisPuzzle ? ' (hint used)' : ''}${racing ? racingEnding() : !hill ? ' — nice tactic.' : lastMove && reachesHill(lastMove) ? '. Your king is on the hill.' : '. Checkmate.'}`
      : status === 'incorrect'
        ? rush
          ? 'Missed.'
          : solutionShown
            ? 'Here is the solution.'
            : why?.text
              ? why.text
              : 'Not the move. Looking at why…'
        : gaveCheck
          ? "That gives check, which isn't allowed in Racing Kings. Try something else."
        : missed
          ? `Not quite. Have another go for ${sideLabel(solver)}, or see the solution.`
          : racing
            ? `${GOALS[puzzle.goal]} for ${sideLabel(solver)}.`
            : `Find the ${hill ? 'winning' : 'best'} move for ${sideLabel(solver)}.`

  // For screen readers: the move now on the board, unless it's the player's own.
  const spoken = highlighted && (viewed != null || highlighted.color !== solver[0]) ? highlighted : null
  const spokenMove = spoken ? `${sideLabel(spoken.color === 'w' ? 'white' : 'black')} played ${spoken.san}, from ${spoken.from} to ${spoken.to}.` : ''

  const squareStyles = {}
  if (highlighted) {
    squareStyles[highlighted.from] = LAST_MOVE_STYLE
    squareStyles[highlighted.to] = LAST_MOVE_STYLE
  }
  if (hintSquare) {
    squareStyles[hintSquare] = HINT_STYLE
  }
  if (selectedSquare) {
    squareStyles[selectedSquare] = {
      ...(squareStyles[selectedSquare] || {}),
      backgroundColor: 'rgba(40, 150, 105, 0.6)',
    }
  }
  if (hill) {
    for (const square of HILL) {
      squareStyles[square] = { boxShadow: 'inset 0 0 0 4px #f7c862', ...squareStyles[square] }
    }
  }
  if (racing) {
    for (const square of EIGHTH_RANK) {
      squareStyles[square] = { boxShadow: 'inset 0 5px 0 #f7c862', ...squareStyles[square] }
    }
  }
  const finalSquareStyles = Object.keys(squareStyles).length > 0 ? squareStyles : undefined

  return (
    <div className="solve-layout">
      <div className="board-wrap">
        <Board
          position={boardFen}
          orientation={orientation}
          interactive={status === 'thinking'}
          selected={selectedSquare}
          movesFrom={racing ? racingMoves : undefined}
          mark={moveMark}
          onSquareClick={onSquareClick}
          onPieceDrop={onPieceDrop}
          customSquareStyles={finalSquareStyles}
          onPromotionCheck={onPromotionCheck}
          onPromotionPieceSelect={onPromotionPieceSelect}
          showPromotionDialog={pendingPromotion != null && !pendingPromotion.keyboard}
          promotionToSquare={pendingPromotion?.to ?? null}
        />
      </div>

      <div className="solve-side">
        {children}
        <div className={`solve-status ${why?.fine ? 'fine' : status}`} role="status">
          {statusText}
        </div>
        {countingDown && (
          <div className="countdown">
            <span>{movingOn ? 'Next puzzle coming up…' : 'Taking your move back…'}</span>
            <button className="btn btn-secondary btn-small" onClick={() => setStay(true)} type="button">
              Stay here
            </button>
            <span className="countdown-track" aria-hidden="true">
              <span className="countdown-bar" onAnimationEnd={movingOn ? onNext : retry} />
            </span>
          </div>
        )}
        <div className="sr-only" role="status">
          {spokenMove}
        </div>
        {pendingPromotion?.keyboard && (
          <div className="btn-row" role="group" aria-label="Promote the pawn to">
            {PROMOTIONS.map(([piece, name], i) => (
              <button
                key={piece}
                className="btn btn-secondary"
                autoFocus={i === 0}
                onClick={() => onPromotionPieceSelect(`w${piece.toUpperCase()}`)}
                type="button"
              >
                {name}
              </button>
            ))}
          </div>
        )}

        <div className="solve-meta">
          <span className="turn-indicator">
            <span className={`turn-swatch ${sideToMove}`} aria-hidden="true" />
            {sideLabel(sideToMove)} to move
          </span>
          <span>
            {hill ? LEVELS[levelOf(puzzle)].name : racing ? RACING_LEVELS[puzzle.level].name : `${difficultyName(puzzle.rating)}, ${puzzle.rating}`}
          </span>
          <span>
            move {playerMovesSoFar} / {totalPlayerMoves}
          </span>
        </div>

        {!rush && !variant && (
        <div className="theme-tag-list">
          {!over && <span className="theme-tag-note">The idea behind it shows once you're done.</span>}
          {over && puzzle.themes.map((t) => (
            <span key={t} className="theme-tag" title={themeDescription(t)}>
              {themeLabel(t)}
            </span>
          ))}
        </div>
        )}

        {!rush && (
        <div className="btn-row">
          {status === 'thinking' && (
            <button className="btn btn-secondary" onClick={showHint} type="button" disabled={hintShownThisMove}>
              {hintShownThisMove ? 'Hint shown' : 'Hint'}
            </button>
          )}
          {/* After a miss the board resets itself, but the solution stays one click away. */}
          {status === 'thinking' && missed && (
            <button className="btn btn-secondary" onClick={showSolution} type="button">
              Show solution
            </button>
          )}
          {status === 'incorrect' && (
            <>
              <button className="btn btn-secondary" onClick={retry} type="button">
                Try again
              </button>
              {!solutionShown && (
                <button className="btn btn-secondary" onClick={showSolution} type="button">
                  Show solution
                </button>
              )}
            </>
          )}
          {status === 'correct' && hasRest && (
            <button
              className="btn btn-secondary"
              onClick={() => {
                setViewed(solvedAt)
                setPlaying(true)
              }}
              disabled={playing}
              type="button"
            >
              Watch how it ends
            </button>
          )}
          <button className="btn" onClick={onNext} type="button">
            {nextLabel}
          </button>
        </div>
        )}

        {!rush && viewed != null && (
          <div className="step-controls" role="group" aria-label="Step through the moves" {...staysOnUse}>
            <button className="btn btn-secondary" onClick={() => stepTo(firstView)} disabled={viewed <= firstView} aria-label="First move" type="button">
              «
            </button>
            <button className="btn btn-secondary" onClick={() => stepTo(viewed - 1)} disabled={viewed <= firstView} aria-label="Previous move" type="button">
              ‹
            </button>
            <span className="step-count">
              {inRest ? `${viewed - solvedAt} / ${moveHistory.length - solvedAt}` : `${viewed} / ${solvedAt}`}
            </span>
            <button className="btn btn-secondary" onClick={() => stepTo(viewed + 1)} disabled={viewed >= moveHistory.length} aria-label="Next move" type="button">
              ›
            </button>
            <button className="btn btn-secondary" onClick={() => stepTo(moveHistory.length)} disabled={viewed >= moveHistory.length} aria-label="Last move" type="button">
              »
            </button>
          </div>
        )}

        {!rush && (
        <div className="info-grid" {...staysOnUse}>
          <div className="side-card">
            <h2 className="filter-section-label">Moves</h2>
            {moveHistory.length === 0 ? (
              <div className="moves-empty">—</div>
            ) : (
              <ol className="moves-list">
                {moveHistory.map((move, i) => (
                  <Fragment key={i}>
                  {hasRest && i === solvedAt && <li className="moves-after-label">The puzzle ends here. How the game could go on:</li>}
                  <li className={i >= solvedAt ? 'move-after' : undefined}>
                    {i % 2 === 0 && <span className="move-number">{Math.floor(i / 2) + 1}.</span>}
                    {viewed != null ? (
                      <button
                        className={`move-san move-jump${viewed === i + 1 ? ' active' : ''}`}
                        aria-current={viewed === i + 1 ? 'step' : undefined}
                        onClick={() => stepTo(i + 1)}
                        type="button"
                      >
                        {move.san}
                      </button>
                    ) : (
                      <span className="move-san">{move.san}</span>
                    )}
                  </li>
                  </Fragment>
                ))}
              </ol>
            )}
          </div>

          <div className="side-card">
            <h2 className="filter-section-label">About this puzzle</h2>
            {racing && puzzle.by && (
              <p className="racing-credit">
                {puzzle.composer ? 'Composed by ' : 'Made by '}
                {lichessUser(puzzle.composer ?? puzzle.by)}
                {puzzle.composer ? ', from ' : ' for '}
                <a href={studyUrl(puzzle)} target="_blank" rel="noreferrer">
                  a Lichess study
                </a>
                {puzzle.composer && <> by {lichessUser(puzzle.by)}</>}.{puzzle.ours && ' The solution was worked out with a chess engine.'}
              </p>
            )}
            {!variant && (
            <div className="puzzle-info-grid">
              <span>Rating</span>
              <span>{puzzle.rating}</span>
              <span>Popularity</span>
              <span>{puzzle.popularity}%</span>
              <span>Times played</span>
              <span>{puzzle.nbPlays.toLocaleString()}</span>
            </div>
            )}
            <button className="auth-link copy-link" onClick={copyLink} type="button">
              {copied ? 'Link copied' : 'Copy a link to this puzzle'}
            </button>
            {racing && (
              <a className="source-game-link" href={puzzle.url} target="_blank" rel="noreferrer">
                View the original {puzzle.by ? 'puzzle' : 'game'} on Lichess ↗
              </a>
            )}
            {puzzle.gameUrl && (
              <a className="source-game-link" href={puzzle.gameUrl} target="_blank" rel="noreferrer">
                View original game on Lichess ↗
              </a>
            )}
          </div>

          {over && !variant && (
          <div className="side-card">
            <h2 className="filter-section-label">Ideas explained</h2>
            <dl className="theme-glossary-list" tabIndex={0} aria-label="Ideas explained">
              {puzzle.themes.map((t) => (
                <div key={t} className="theme-glossary-entry">
                  <dt>{themeLabel(t)}</dt>
                  <dd>{themeDescription(t)}</dd>
                </div>
              ))}
            </dl>
          </div>
          )}

          {over && similarPuzzles.length > 0 && (
            <div className="side-card">
              <h2 className="filter-section-label">Similar puzzles ({themeLabel(puzzle.themes[0])})</h2>
              <div className="similar-puzzle-list">
                {similarPuzzles.map((p) => (
                  <button
                    key={p.id}
                    className="similar-puzzle-item"
                    onClick={() => onSelectPuzzle?.(p)}
                    type="button"
                  >
                    <span className="similar-puzzle-rating">{p.rating}</span>
                    <span className="similar-puzzle-themes">{p.themes.slice(0, 3).map(themeLabel).join(', ')}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  )
}
