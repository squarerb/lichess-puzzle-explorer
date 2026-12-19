import { Chess } from 'chess.js'

// Racing Kings: the first king to reach the 8th rank wins, and nobody may give
// check. White moves first, so if White's king gets there and Black's can
// follow with the very next move, it's a draw. chess.js doesn't know any of
// this, so it is checked here. Progress is kept apart from the normal stats.

// Levels are estimates, set by data-prep/racing-kings/set_levels.py.
export const LEVELS = [
  { name: 'Easy', text: 'Mostly one clear move.' },
  { name: 'Medium', text: 'The right move takes a closer look.' },
  { name: 'Hard', text: 'The right move is easy to miss.' },
  { name: 'Expert', text: 'Hidden moves and longer lines.' },
]

// The Lichess study a puzzle comes from: its address without the chapter.
export const studyUrl = (puzzle) => puzzle.url.split('/').slice(0, 5).join('/')

export const GOALS = { win: 'Find the winning move', draw: 'Hold the draw', best: 'Find the best move' }

const isHome = (piece) => piece.type === 'k' && piece.square[1] === '8'

// The legal moves, without the ones that give check.
export function racingMoves(game, square) {
  return game.moves({ verbose: true, ...(square && { square }) }).filter((move) => !new Chess(move.after).isCheck())
}

// How the game stands: 'w' or 'b' has won, 'draw', or null while it goes on.
export function racingResult(game) {
  const home = game.board().flat().filter((piece) => piece && isHome(piece))
  if (home.length === 2) return 'draw'
  if (home.length === 1) {
    const { color } = home[0]
    const canFollow = color === 'w' && game.turn() === 'b' && racingMoves(game).some(reachesEighth)
    return canFollow ? null : color
  }
  return racingMoves(game).length === 0 ? 'draw' : null
}

export const reachesEighth = (move) => move.piece === 'k' && move.to[1] === '8'

// What a wrong move allows. `answer` comes from the puzzle data: the engine's
// reply, then L if the move loses or D if it only spoils the result.
export function explainRacingMove(fen, wrong, goal, answer) {
  const game = new Chess(fen)
  const us = game.turn()
  game.move(wrong)
  const them = us === 'w' ? 'Black' : 'White'
  const reply = racingMoves(game).find((m) => m.from + m.to === answer?.slice(0, -1))
  const loses = answer?.endsWith('L')
  if (!reply) {
    if (racingResult(game) === 'draw') return { text: 'This is only a draw.' }
    return { text: loses ? `This loses to ${them}.` : 'There is a better move.' }
  }
  const after = new Chess(reply.after)
  const result = racingResult(after)
  if (result === 'draw') return { text: `After ${reply.san} it's only a draw.`, reply }
  if (result) return { text: `This lets ${them}'s king reach the 8th rank.`, reply }
  if (loses) return { text: `${them} answers ${reply.san} and is winning.`, reply }
  return { text: goal === 'win' ? `${them} answers ${reply.san} and the win is gone.` : `${them} answers ${reply.san}. There was a better move.`, reply }
}

const KEY = 'squarerb:racing-solved:v1'

export function loadRacingSolved() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY))
    return new Set(Array.isArray(ids) ? ids : [])
  } catch {
    return new Set()
  }
}

export function saveRacingSolved(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]))
  } catch {
    // localStorage unavailable, so it just won't be remembered
  }
}
