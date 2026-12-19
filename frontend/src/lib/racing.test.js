import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import hillPuzzles from '../data/hill.json'
import puzzles from '../data/racing.json'
import counts from '../data/variantCounts.json'
import { GOALS, LEVELS, explainRacingMove, racingMoves, racingResult, studyUrl } from './racing'

const play = (game, uci) => {
  const legal = racingMoves(game).some((m) => m.from + m.to === uci)
  if (!legal) throw new Error(`${uci} isn't legal in ${game.fen()}`)
  game.move(uci)
}

describe('Racing Kings puzzles', () => {
  it('all play out by the rules', () => {
    const some = process.env.ALL ? puzzles : puzzles.filter((_, i) => i % 4 === 0)
    for (const p of some) {
      const game = new Chess(p.fen)
      p.moves.forEach((uci, i) => {
        if (uci) {
          if (i % 2 === 1) {
            const step = (i - 1) / 2
            const known = [uci, ...p.also[step], ...Object.keys(p.bad[step])].sort()
            expect(known, p.id).toEqual(racingMoves(game).map((m) => m.from + m.to).sort())
          }
          if (i % 2 === 1) game.move(uci)
          else play(game, uci)
        }
      })
      expect(p.moves.length % 2, p.id).toBe(0)
      for (const uci of p.rest) {
        game.move(uci)
        expect(game.isCheck(), p.id).toBe(false)
      }
    }
  }, 60000)

  it('can explain wrong moves', () => {
    const some = process.env.ALL ? puzzles : puzzles.filter((_, i) => i % 40 === 0) // ALL=1 npm test: every one, slowly
    for (const p of some) {
      const game = new Chess(p.fen)
      p.moves.forEach((uci, i) => {
        if (i % 2 === 1) {
          for (const [wrong, answer] of Object.entries(p.bad[(i - 1) / 2])) {
            const { text, reply } = explainRacingMove(game.fen(), wrong, p.goal, answer)
            expect(text, p.id).toBeTruthy()
            // Nothing to show only when the wrong move ended the game.
            if (answer.length > 1) expect(reply, `${p.id} ${wrong}`).toBeTruthy()
          }
        }
        if (uci) game.move(uci)
      })
    }
  }, 900000)

  it('are counted right on the Ideas page', () => {
    expect(counts).toEqual({ hill: hillPuzzles.length, racing: puzzles.length })
  })

  it('have their own ids, a goal, a level and a credit', () => {
    expect(new Set(puzzles.map((p) => p.id)).size).toBe(puzzles.length)
    for (const p of puzzles) {
      expect(GOALS[p.goal], p.id).toBeTruthy()
      expect(LEVELS[p.level], p.id).toBeTruthy()
      expect(studyUrl(p), p.id).toMatch(p.by ? /^https:\/\/lichess\.org\/study\/\w{8}$/ : /^https:\/\/lichess\.org\/game\//)
    }
  })
})

describe('racingResult', () => {
  it('lets Black follow White to the 8th rank', () => {
    expect(racingResult(new Chess('K7/7k/8/8/8/8/8/8 b - - 0 1'))).toBe(null)
    expect(racingResult(new Chess('K6k/8/8/8/8/8/8/8 w - - 0 1'))).toBe('draw')
  })
  it('gives White the win when Black is too far', () => {
    expect(racingResult(new Chess('K7/8/7k/8/8/8/8/8 b - - 0 1'))).toBe('w')
  })
  it('gives Black the win at once', () => {
    expect(racingResult(new Chess('7k/K7/8/8/8/8/8/8 w - - 0 1'))).toBe('b')
  })
})

describe('racingMoves', () => {
  it('leaves out moves that give check', () => {
    const to = racingMoves(new Chess('8/8/8/k7/8/8/7R/7K w - - 0 1'), 'h2').map((m) => m.to)
    expect(to).not.toContain('h5')
    expect(to).not.toContain('a2')
    expect(to).toContain('h3')
  })
})
