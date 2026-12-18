import { memo } from 'react'
import { Chess } from 'chess.js'

const SPRITE = `${import.meta.env.BASE_URL}pieces.svg`

// A small picture of the position the player will face: after the opponent's
// opening move, from the player's side. Far lighter than a real board, so a
// page can show dozens.
export default memo(function MiniBoard({ puzzle }) {
  const game = new Chess(puzzle.fen)
  const setup = puzzle.moves[0]
  game.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] })
  const flipped = game.turn() === 'b'
  const at = (square) => {
    const file = square.charCodeAt(0) - 97
    const rank = Number(square[1]) - 1
    return flipped ? { x: 7 - file, y: rank } : { x: file, y: 7 - rank }
  }

  return (
    <svg className="mini-board" viewBox="0 0 8 8" aria-hidden="true">
      <path className="mini-board-light" d="M0 0h8v8H0z" />
      <path
        className="mini-board-dark"
        d={Array.from({ length: 32 }, (_, i) => {
          const y = Math.floor(i / 4)
          return `M${(i % 4) * 2 + ((y + 1) % 2)} ${y}h1v1h-1z`
        }).join('')}
      />
      {[setup.slice(0, 2), setup.slice(2, 4)].map((square) => (
        <rect key={square} className="mini-board-last" {...at(square)} width="1" height="1" />
      ))}
      {game
        .board()
        .flat()
        .filter(Boolean)
        .map(({ square, color, type }) => (
          <use key={square} href={`${SPRITE}#${color}${type.toUpperCase()}`} {...at(square)} width="1" height="1" />
        ))}
    </svg>
  )
})
