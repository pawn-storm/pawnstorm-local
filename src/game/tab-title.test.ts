import { describe, expect, it } from 'vitest'
import { tabTitleFor } from './tab-title'

describe('tabTitleFor', () => {
  it('says it is the player’s move while the game goes on', () => {
    expect(
      tabTitleFor({ over: false, playerTurn: true, engineThinking: false }),
    ).toBe('Your move · Pawnstorm')
  })

  it('says the engine is thinking while it searches for its reply', () => {
    expect(
      tabTitleFor({ over: false, playerTurn: false, engineThinking: true }),
    ).toBe('Thinking… · Pawnstorm')
  })

  it('falls back to the app name when the engine cannot reply', () => {
    expect(
      tabTitleFor({ over: false, playerTurn: false, engineThinking: false }),
    ).toBe('Pawnstorm')
  })

  it('says the game is over, whatever the turn was when it ended', () => {
    expect(
      tabTitleFor({ over: true, playerTurn: true, engineThinking: false }),
    ).toBe('Game over · Pawnstorm')
    expect(
      tabTitleFor({ over: true, playerTurn: false, engineThinking: false }),
    ).toBe('Game over · Pawnstorm')
  })
})
