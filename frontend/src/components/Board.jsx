import { createContext, forwardRef, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'

const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const STEPS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

// 'e4' -> 'white knight' for every occupied square of a FEN.
function piecesOf(fen) {
  const out = {}
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let file = 0
      for (const c of row) {
        if (c >= '1' && c <= '8') {
          file += Number(c)
          continue
        }
        const colour = c === c.toLowerCase() ? 'black' : 'white'
        out['abcdefgh'[file] + (8 - r)] = `${colour} ${PIECES[c.toLowerCase()]}`
        file += 1
      }
    })
  return out
}

// The squares the piece on this square can legally move to.
function targetsOf(fen, square, movesFrom) {
  try {
    return new Set(movesFrom(new Chess(fen), square).map((m) => m.to))
  } catch {
    return new Set()
  }
}

const normalMoves = (game, square) => game.moves({ square, verbose: true })

// What each square needs to know, read through context so BoardSquare can
// stay a stable module-level component (if it were redefined on every render,
// react-chessboard would remount every square).
const BoardContext = createContext(null)

const BoardSquare = forwardRef(function BoardSquare({ children, square, style }, ref) {
  const { mark, pieces, targets, selected, current, interactive, onFocus, onKeyDown } = useContext(BoardContext)
  const kind = mark?.square === square ? mark.kind : null
  const canMoveHere = targets.has(square)
  return (
    <div
      ref={ref}
      style={style}
      className={`board-square${kind ? ` square-${kind}` : ''}`}
      role="button"
      tabIndex={square === current ? 0 : -1}
      aria-label={`${square}, ${pieces[square] ?? 'empty'}${canMoveHere ? ', can move here' : ''}`}
      aria-pressed={square === selected}
      aria-disabled={!interactive}
      onFocus={() => onFocus(square)}
      onKeyDown={(e) => onKeyDown(e, square)}
    >
      {/* The label above says it all, so skip the edge letters and piece images. */}
      <div aria-hidden="true" style={{ display: 'contents' }}>
        {children}
      </div>
      {canMoveHere && <span className={`move-target${pieces[square] ? ' move-target-capture' : ''}`} aria-hidden="true" />}
      {kind && <span className={`move-mark move-mark-${kind}`} aria-hidden="true" />}
    </div>
  )
})

// The chess board, playable by dragging, clicking or keyboard: Tab to reach
// it, arrow keys to move around, Enter to pick up a piece and put it down.
// movesFrom(game, square): the legal moves, for games with other rules.
// mark: { square, kind: 'correct' | 'wrong' }, where the last move landed.
export default function Board({ position, orientation, interactive, selected, mark = null, movesFrom = normalMoves, onSquareClick, ...rest }) {
  const boxRef = useRef(null)
  const [current, setCurrent] = useState(null)
  const pieces = useMemo(() => piecesOf(position), [position])
  const [dragged, setDragged] = useState(null)
  useEffect(() => setDragged(null), [position])
  const picked = interactive ? (dragged ?? selected) : null
  const targets = useMemo(() => (picked ? targetsOf(position, picked, movesFrom) : new Set()), [position, picked, movesFrom])
  const start = orientation === 'white' ? 'e2' : 'e7'

  function onKeyDown(e, square) {
    if (!interactive || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSquareClick(square, true)
      return
    }
    const step = STEPS[e.key]
    if (!step) return
    e.preventDefault()
    const flip = orientation === 'white' ? 1 : -1
    const file = 'abcdefgh'.indexOf(square[0]) + step[0] * flip
    const rank = Number(square[1]) + step[1] * flip
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return
    boxRef.current?.querySelector(`.board-square[aria-label^="${'abcdefgh'[file]}${rank},"]`)?.focus()
  }

  return (
    <div
      ref={boxRef}
      className="board"
      role="group"
      aria-label={`Chess board, ${orientation} at the bottom. Use the arrow keys to move around and Enter to pick up and place a piece.`}
    >
      <BoardContext.Provider
        value={{ mark, pieces, targets, selected, current: current ?? start, interactive, onFocus: setCurrent, onKeyDown }}
      >
        <Chessboard
          position={position}
          boardOrientation={orientation}
          arePiecesDraggable={interactive}
          onPieceDragBegin={(_piece, square) => setDragged(square)}
          onPieceDragEnd={() => setDragged(null)}
          onSquareClick={(square) => onSquareClick(square, false)}
          customDarkSquareStyle={{ backgroundColor: '#a56f49' }}
          customLightSquareStyle={{ backgroundColor: '#f3dfbd' }}
          customBoardStyle={{ borderRadius: '6px' }}
          customSquare={BoardSquare}
          {...rest}
        />
      </BoardContext.Provider>
    </div>
  )
}
