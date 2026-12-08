import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  isMuted,
  muteToggleLabel,
  playSound,
  setAudioContextForTests,
  setMuted,
} from './sound'

/** The sound the page last announced, or null when there is none. */
function lastSound(): string | null {
  return document.documentElement.getAttribute('data-last-sound')
}

/**
 * A stand-in for the browser's AudioContext that records the waveforms
 * it was asked to play. jsdom has no Web Audio API, so the unit tests
 * play their sounds through this.
 */
class FakeAudioContext {
  readonly waveforms: string[] = []

  createOscillator(): unknown {
    const waveforms = this.waveforms
    return {
      set type(wave: OscillatorType) {
        waveforms.push(wave)
      },
      frequency: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
      start: () => {},
      stop: () => {},
    }
  }

  createGain(): unknown {
    return {
      gain: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
    }
  }

  get destination(): unknown {
    return {}
  }

  get currentTime(): number {
    return 0
  }
}

let context: FakeAudioContext

beforeEach(() => {
  context = new FakeAudioContext()
  setAudioContextForTests(function () {
    return context as unknown as AudioContext
  } as unknown as typeof AudioContext)
})

afterEach(() => {
  setAudioContextForTests(null)
  setMuted(false)
  localStorage.clear()
  document.documentElement.removeAttribute('data-last-sound')
})

describe('playSound', () => {
  it('plays a move sound and stamps data-last-sound as move', () => {
    playSound('move')
    expect(lastSound()).toBe('move')
    expect(context.waveforms).toEqual(['sine'])
  })

  it('plays a capture sound and stamps data-last-sound as capture', () => {
    playSound('capture')
    expect(lastSound()).toBe('capture')
    expect(context.waveforms).toEqual(['triangle'])
  })

  it('creates no AudioContext until the first sound is asked for', () => {
    // A page load stays silent: no context is built before a sound is
    // really asked for. The context the tests install is only built
    // when the first playSound call arrives.
    let built = 0
    setAudioContextForTests(function CountingContext() {
      built += 1
      return context as unknown as AudioContext
    } as unknown as typeof AudioContext)
    expect(built).toBe(0)
    playSound('move')
    expect(built).toBe(1)
    // The second sound reuses the context built for the first.
    playSound('capture')
    expect(built).toBe(1)
  })

  it('stamps the sound only once it has really started', () => {
    // A blocked AudioContext must leave the game playing on silently.
    setAudioContextForTests(function () {
      throw new Error('no audio here')
    } as unknown as typeof AudioContext)
    expect(() => playSound('move')).not.toThrow()
    expect(lastSound()).toBeNull()
  })

  it('plays nothing and leaves data-last-sound alone while muted', () => {
    playSound('move')
    expect(lastSound()).toBe('move')
    setMuted(true)
    playSound('capture')
    // The attribute still names the last sound that actually played.
    expect(lastSound()).toBe('move')
  })

  it('plays again once unmuted', () => {
    setMuted(true)
    playSound('move')
    expect(lastSound()).toBeNull()
    setMuted(false)
    playSound('move')
    expect(lastSound()).toBe('move')
  })
})

describe('mute choice', () => {
  it('starts unmuted with no saved choice', () => {
    expect(isMuted()).toBe(false)
  })

  it('remembers the mute choice in localStorage', () => {
    setMuted(true)
    expect(localStorage.getItem('pawnstorm-muted')).toBe('true')
    setMuted(false)
    expect(localStorage.getItem('pawnstorm-muted')).toBe('false')
  })

  it('keeps playing when storage is blocked, forgetting the choice', () => {
    const getItem = Storage.prototype.getItem
    const setItem = Storage.prototype.setItem
    Storage.prototype.getItem = () => {
      throw new Error('blocked')
    }
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
    try {
      expect(() => {
        setMuted(true)
        // Muted now: the module silenced the sounds, but the blocked
        // store did not break them.
        expect(isMuted()).toBe(true)
        playSound('move')
      }).not.toThrow()
    } finally {
      Storage.prototype.getItem = getItem
      Storage.prototype.setItem = setItem
    }
    // While muted the page stays silent, as it always does.
    expect(lastSound()).toBeNull()
  })
})

describe('muteToggleLabel', () => {
  it('names what pressing the button does in each state', () => {
    expect(muteToggleLabel(false)).toBe('Mute sounds')
    expect(muteToggleLabel(true)).toBe('Unmute sounds')
  })
})
