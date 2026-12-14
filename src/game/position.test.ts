import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  START_FEN,
  linkColorFrom,
  linkPositionFrom,
  pastedPositionFrom,
} from './position'

describe('linkColorFrom', () => {
  it('plays Black when the link asks for it, beside other parameters', () => {
    expect(linkColorFrom('?color=black')).toBe('black')
    expect(linkColorFrom('?engine=test&color=black&fen=x')).toBe('black')
  })

  it('plays White without the parameter or with any other value', () => {
    expect(linkColorFrom('')).toBe('white')
    expect(linkColorFrom('?color=white')).toBe('white')
    expect(linkColorFrom('?color=')).toBe('white')
    expect(linkColorFrom('?color=BLACK')).toBe('white')
    expect(linkColorFrom('?color=red')).toBe('white')
  })
})

describe('START_FEN', () => {
  it('is the standard starting position with white to move', () => {
    const game = new Chess(START_FEN)
    expect(game.turn()).toBe('w')
    expect(game.moves()).toHaveLength(20)
  })
})

describe('linkPositionFrom', () => {
  it('reports a missing parameter as nothing to do', () => {
    expect(linkPositionFrom('')).toEqual({ ok: false, reason: 'missing' })
    expect(linkPositionFrom('?engine=test')).toEqual({
      ok: false,
      reason: 'missing',
    })
  })

  it('reports an empty parameter as nothing to do', () => {
    expect(linkPositionFrom('?fen=')).toEqual({ ok: false, reason: 'missing' })
  })

  it('takes a position from the parameter, next to other parameters', () => {
    const fen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
    expect(
      linkPositionFrom(`?engine=test&fen=${encodeURIComponent(fen)}`),
    ).toEqual({ ok: true, fen })
  })

  it('reports a FEN chess.js refuses as invalid', () => {
    expect(linkPositionFrom('?fen=nonsense')).toEqual({
      ok: false,
      reason: 'invalid',
    })
    expect(
      linkPositionFrom(
        '?fen=' +
          encodeURIComponent(
            'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w - - 0 1',
          ),
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
  })

  it('keeps a position with black to move as it is', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(linkPositionFrom(`?fen=${encodeURIComponent(fen)}`)).toEqual({
      ok: true,
      fen,
    })
  })
})

describe('pastedPositionFrom', () => {
  it('reports nothing but whitespace as nothing to do', () => {
    expect(pastedPositionFrom('')).toEqual({ ok: false, reason: 'missing' })
    expect(pastedPositionFrom('   \n\t ')).toEqual({
      ok: false,
      reason: 'missing',
    })
  })

  it('takes a valid FEN, ignoring whitespace around it', () => {
    const fen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1'
    expect(pastedPositionFrom(fen)).toEqual({ ok: true, fen })
    expect(pastedPositionFrom(`  ${fen} \n`)).toEqual({ ok: true, fen })
  })

  it('reports a FEN chess.js refuses as invalid', () => {
    expect(pastedPositionFrom('nonsense')).toEqual({
      ok: false,
      reason: 'invalid',
    })
    expect(
      pastedPositionFrom(
        'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w - - 0 1',
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
  })

  it('keeps a position with black to move as it is', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(pastedPositionFrom(fen)).toEqual({ ok: true, fen })
  })
})
