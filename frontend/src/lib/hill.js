import { Chess } from 'chess.js'

// King of the Hill: normal chess, except that a king reaching one of the four
// centre squares also wins. Its puzzles and progress are kept apart from
// everything else, because they have no real ratings.

export const HILL = ['d4', 'e4', 'd5', 'e5']
export const LEVELS = [
  { name: 'Easy', text: 'One move wins.' },
  { name: 'Medium', text: 'It takes two moves.' },
  { name: 'Hard', text: 'It takes three moves or more.' },
]

// The player's moves are every second one, after the opponent's first.
export const levelOf = (puzzle) => Math.min(Math.floor(puzzle.moves.length / 2), 3) - 1

export const reachesHill = (move) => move.piece === 'k' && HILL.includes(move.to)

// Whether the opponent can win on the spot after a wrong move. That's the one
// thing that can be said without an engine that knows the variant.
export function explainHillMove(fen, wrong) {
  const game = new Chess(fen)
  game.move(wrong)
  const replies = game.moves({ verbose: true })
  const them = game.turn() === 'w' ? 'White' : 'Black'
  const climb = replies.find(reachesHill)
  if (climb) return { text: `This lets ${them}'s king reach the hill.`, reply: climb }
  const mate = replies.find((m) => m.san.endsWith('#'))
  if (mate) return { text: `This allows checkmate with ${mate.san.slice(0, -1)}.`, reply: mate }
  return null
}

const KEY = 'squarerb:hill-solved:v1'

export function loadHillSolved() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY))
    return new Set(Array.isArray(ids) ? ids : [])
  } catch {
    return new Set()
  }
}

export function saveHillSolved(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]))
  } catch {
    // localStorage unavailable — it just won't be remembered
  }
}
