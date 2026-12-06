import { describe, expect, it } from 'vitest'
import { parseBestmove, positionCommand } from './uci'

describe('parseBestmove', () => {
  it('reads the move from a bestmove line', () => {
    expect(parseBestmove('bestmove e2e4')).toBe('e2e4')
  })

  it('reads a promotion move', () => {
    expect(parseBestmove('bestmove e7e8q ponder e7e5')).toBe('e7e8q')
  })

  it('returns null when the engine has no move', () => {
    expect(parseBestmove('bestmove (none)')).toBeNull()
  })

  it('ignores other UCI lines', () => {
    expect(parseBestmove('info depth 5 score cp 32')).toBeNull()
    expect(parseBestmove('readyok')).toBeNull()
  })
})

describe('positionCommand', () => {
  it('formats a position command from a FEN', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
    expect(positionCommand(fen)).toBe(`position fen ${fen}`)
  })

  it('appends moves in algebraic notation', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
    expect(positionCommand(fen, ['e5', 'Nf3'])).toBe(
      `position fen ${fen} moves e5 Nf3`,
    )
  })
})
