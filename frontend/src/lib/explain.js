import { Chess } from 'chess.js'

// Says in a sentence why a wrong move is wrong. Only claims what the engine's
// line shows on the board; anything subtler gets a plain verdict.

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }
const WINNING = 200 // in hundredths of a pawn
const LEVEL = 80
const MATE = 100000

const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
const colourName = (c) => (c === 'w' ? 'White' : 'Black')

// One number for the player, from the engine's view of the opponent's turn.
const forPlayer = ({ score, mate }) => (mate != null ? (mate > 0 ? -MATE + mate : MATE + mate) : -score)

// What the player loses for good in the engine's line, or null if it isn't
// clear-cut: { lost: [...], won: [...] } as piece letters, evenly traded ones
// left out.
export function materialLost(game, wrong, pv) {
  const board = new Chess(game.fen())
  const me = wrong.color
  const line = []
  for (const uci of pv.slice(0, 12)) {
    try {
      line.push(board.move(toMove(uci)))
    } catch {
      break
    }
  }
  // It has to start with the reply or the move after, or it isn't this
  // move's fault in any way a person would see.
  const first = line.findIndex((m) => m.color !== me && m.captured)
  if (first < 0 || first > 2) return null

  const lost = []
  const won = wrong.captured ? [wrong.captured] : []
  let settled = false
  for (let i = 0; i < line.length; i++) {
    const m = line[i]
    if (m.promotion) return null
    if (m.captured) (m.color === me ? won : lost).push(m.captured)
    const next = line[i + 1]
    if (i >= first && next && !next.captured && !next.promotion && !/[+#]/.test(next.san) && !/[+#]/.test(m.san)) {
      settled = true
      break
    }
  }
  if (!settled) return null

  for (const piece of [...lost]) {
    const i = won.findIndex((w) => VALUE[w] === VALUE[piece])
    if (i < 0) continue
    won.splice(i, 1)
    lost.splice(lost.indexOf(piece), 1)
  }
  const sum = (pieces) => pieces.reduce((n, p) => n + VALUE[p], 0)
  return sum(lost) - sum(won) >= 2 ? { lost, won } : null
}

function lossText({ lost, won }) {
  if (lost.length === 1 && won.length === 0) return `your ${NAME[lost[0]]}`
  if (lost.length === 1 && won.length === 1) return `your ${NAME[lost[0]]} for a ${NAME[won[0]]}`
  if (lost.length === 2 && won.length === 0 && lost[0] !== lost[1]) return `your ${NAME[lost[0]]} and a ${NAME[lost[1]]}`
  return 'several pieces'
}

// fen: the position the player was in. wrong, right: moves like 'e2e4'.
// analyse(fen): the engine. Returns { text, reply }, where reply is the
// opponent's answer as a chess.js move, or null if the game is already over, and
// fine means the move wasn't really a mistake.
export async function explainMove(fen, wrong, right, analyse) {
  const game = new Chess(fen)
  const move = game.move(toMove(wrong))
  if (game.isStalemate()) return { text: "That's stalemate, so the game ends in a draw.", reply: null }
  if (game.isInsufficientMaterial()) return { text: "That's a draw. Nobody has enough pieces left to checkmate.", reply: null }

  const after = await analyse(game.fen())
  const replied = new Chess(game.fen())
  const reply = replied.move(toMove(after.pv[0]))
  const them = colourName(reply.color)
  const now = forPlayer(after)
  const say = (text) => ({ text, reply, fine: false })
  const fine = (text) => ({ text, reply, fine: true })

  if (reply.san.endsWith('#')) return say(`This allows checkmate with ${reply.san}`.replace('#', '.'))
  if (after.mate > 0) return say(`After ${reply.san}, ${them} can force checkmate.`)

  const loss = materialLost(game, move, after.pv)
  if (loss) {
    const what = lossText(loss)
    const start = reply.captured && loss.lost.includes(reply.captured) ? `This loses ${what}.` : `After ${reply.san}, you lose ${what}.`
    return say(now >= WINNING ? `${start} You're still winning, but there's better.` : start)
  }

  if (after.mate < 0) return fine("This still leads to checkmate, but there's a better way.")
  if (now >= WINNING) return fine("Good move, but there's a stronger one.")
  if (now <= -WINNING) return say(`After ${reply.san}, ${them} is winning.`)
  if (now < -LEVEL) return say(`After ${reply.san}, ${them} is doing better.`)

  const solution = new Chess(fen)
  solution.move(toMove(right))
  const best = solution.isGameOver() ? MATE : forPlayer(await analyse(solution.fen()))
  if (best - now < 100) return fine("Not a bad move, but there's a stronger one.")
  if (now <= LEVEL) return say(`After ${reply.san}, the game is about even. You can do better.`)
  return fine('Not a bad move, but it misses something much stronger.')
}
