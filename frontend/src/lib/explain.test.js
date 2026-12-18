import { describe, expect, it } from 'vitest'
import { explainMove } from './explain'
import { parseInfo } from './engine'

// Stands in for Stockfish: the given answers, in order.
const engine = (...answers) => async () => answers.shift()
const cp = (score, ...pv) => ({ score, mate: null, pv })
const mate = (n, ...pv) => ({ score: null, mate: n, pv })

describe('explainMove', () => {
  it('names a piece that is simply taken', async () => {
    // Qxd5 runs into exd5.
    const fen = '4k3/8/4p3/3p4/8/8/3Q4/4K3 w - - 0 1'
    const { text, reply } = await explainMove(fen, 'd2d5', 'd2d4', engine(cp(300, 'e6d5', 'e1d2', 'e8d7')))
    expect(text).toBe('This loses your queen for a pawn.')
    expect(reply.san).toBe('exd5')
  })

  it('does not call an even trade a loss', async () => {
    // Rxd8+ Rxd8 swaps rooks.
    const fen = 'r2r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
    const { text } = await explainMove(fen, 'd1d8', 'g2g3', engine(cp(500, 'a8d8', 'g2g3', 'g7g6')))
    expect(text).toBe('After Rxd8, Black is winning.')
  })

  it('spots checkmate', async () => {
    // The rook leaves the back rank.
    const fen = '3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
    const { text } = await explainMove(fen, 'd1a1', 'd1d8', engine(mate(1, 'd8d1')))
    expect(text).not.toContain('allows checkmate') // Ra1 still guards d1, so Rd1 isn't mate
    const open = '3r2k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1'
    expect((await explainMove(open, 'a2a3', 'a2a8', engine(mate(1, 'd8d1')))).text).toBe('This allows checkmate with Rd1.')
  })

  it('recognises stalemate without the engine', async () => {
    const fen = '7k/8/5K2/8/8/8/6Q1/8 w - - 0 1'
    const { text, reply } = await explainMove(fen, 'g2g6', 'g2g7', engine())
    expect(text).toContain('stalemate')
    expect(reply).toBe(null)
  })

  it('does not pretend a good move was a blunder', async () => {
    const fen = '4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1'
    expect((await explainMove(fen, 'd2d4', 'd2d5', engine(cp(-900, 'e8e7')))).text).toBe("Good move, but there's a stronger one.")
  })
})

describe('parseInfo', () => {
  it('reads scores and moves', () => {
    expect(parseInfo('info depth 9 seldepth 12 multipv 1 score cp -31 nodes 5 pv e7e5 g1f3')).toEqual(cp(-31, 'e7e5', 'g1f3'))
    expect(parseInfo('info depth 9 score mate 2 nodes 5 pv d8d1')).toEqual(mate(2, 'd8d1'))
  })
  it('ignores lines that are not a settled score', () => {
    expect(parseInfo('info depth 9 score cp 20 lowerbound nodes 5 pv e7e5')).toBe(null)
    expect(parseInfo('info string hello')).toBe(null)
  })
})
