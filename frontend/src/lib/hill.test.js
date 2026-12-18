import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import puzzles from '../data/hill.json'
import { LEVELS, explainHillMove, levelOf, reachesHill } from './hill'

const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

describe('King of the Hill puzzles', () => {
  it('all play out legally, and only the last move wins', () => {
    for (const p of puzzles) {
      const game = new Chess(p.fen)
      const wins = p.moves.map((uci) => {
        const move = game.move(toMove(uci))
        return reachesHill(move) || game.isCheckmate()
      })
      expect(wins.indexOf(true), p.id).toBe(p.moves.length - 1)
      expect(p.moves.length % 2, p.id).toBe(0)
    }
  })

  it('have their own ids and a spread of levels', () => {
    expect(new Set(puzzles.map((p) => p.id)).size).toBe(puzzles.length)
    for (const level of LEVELS.keys()) expect(puzzles.filter((p) => levelOf(p) === level).length).toBeGreaterThan(100)
  })
})

describe('explainHillMove', () => {
  it('notices the other king climbing', () => {
    const { text, reply } = explainHillMove('8/8/3k4/8/8/8/8/K7 w - - 0 1', 'a1a2')
    expect(text).toBe("This lets Black's king reach the hill.")
    expect(reply.to).toMatch(/^[de]5$/)
  })
  it('says nothing when it cannot tell', () => {
    expect(explainHillMove('k7/8/8/8/8/8/8/K7 w - - 0 1', 'a1a2')).toBe(null)
  })
})
