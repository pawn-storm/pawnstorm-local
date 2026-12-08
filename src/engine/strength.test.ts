/**
 * Unit tests for the engine strength table (PSL-17): the level-to-settings
 * table, the labels the control shows, and the UCI commands they produce.
 */

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STRENGTH_LEVEL,
  STRENGTH_LEVELS,
  goCommand,
  skillCommand,
  strengthForLevel,
  strengthLabel,
} from './strength'

describe('STRENGTH_LEVELS', () => {
  it('offers levels 1 to 8, weakest first', () => {
    expect(STRENGTH_LEVELS.map((entry) => entry.level)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ])
  })

  it('steps the skill and the depth up evenly from level 1 to level 8', () => {
    const skills = STRENGTH_LEVELS.map((entry) => entry.skill)
    const depths = STRENGTH_LEVELS.map((entry) => entry.depth)
    for (let i = 1; i < STRENGTH_LEVELS.length; i++) {
      expect(skills[i]).toBeGreaterThan(skills[i - 1])
      expect(depths[i]).toBeGreaterThanOrEqual(depths[i - 1])
    }
  })

  it('has level 8 at full strength and the depth the engine has always searched', () => {
    expect(strengthForLevel(8)).toEqual({ level: 8, skill: 20, depth: 12 })
  })

  it('has level 1 at the lowest skill setting, searched shallowly', () => {
    const level1 = strengthForLevel(1)
    expect(level1.skill).toBe(Math.min(...STRENGTH_LEVELS.map((l) => l.skill)))
    expect(level1.skill).toBe(0)
    // A shallow depth keeps the level-1 reply inside a second.
    expect(level1.depth).toBeLessThanOrEqual(4)
  })

  it('defaults to level 3', () => {
    expect(DEFAULT_STRENGTH_LEVEL).toBe(3)
  })
})

describe('strengthForLevel', () => {
  it('returns the settings listed for the level', () => {
    expect(strengthForLevel(5)).toEqual(STRENGTH_LEVELS[4])
  })

  it('falls back to the default level for a level outside 1 to 8', () => {
    expect(strengthForLevel(0)).toEqual(
      strengthForLevel(DEFAULT_STRENGTH_LEVEL),
    )
    expect(strengthForLevel(9)).toEqual(
      strengthForLevel(DEFAULT_STRENGTH_LEVEL),
    )
    expect(strengthForLevel(-3)).toEqual(
      strengthForLevel(DEFAULT_STRENGTH_LEVEL),
    )
  })
})

describe('strengthLabel', () => {
  it('names level 1 beginner and level 8 strongest', () => {
    expect(strengthLabel(1)).toBe('1, beginner')
    expect(strengthLabel(8)).toBe('8, strongest')
  })

  it('shows the plain level number in between', () => {
    expect(strengthLabel(2)).toBe('2')
    expect(strengthLabel(7)).toBe('7')
  })
})

describe('skillCommand', () => {
  it('sets the level Stockfish skill for the level', () => {
    expect(skillCommand(1)).toBe('setoption name Skill Level value 0')
    expect(skillCommand(3)).toBe('setoption name Skill Level value 6')
    expect(skillCommand(8)).toBe('setoption name Skill Level value 20')
  })
})

describe('goCommand', () => {
  it('searches the depth listed for the level', () => {
    expect(goCommand(1)).toBe('go depth 2')
    expect(goCommand(8)).toBe('go depth 12')
  })
})
