/**
 * The move sounds, generated in code with the Web Audio API — no audio
 * files. `playSound` plays one sound and stamps `data-last-sound` on the
 * `<html>` element so the page (and the end-to-end tests, which cannot
 * hear) can tell what sounded; while the player is muted nothing plays
 * and the attribute is left alone. No AudioContext is created before the
 * first sound is asked for, so a page load stays silent.
 */

/** The two sounds the page makes, and the value each stamps. */
export type SoundName = 'move' | 'capture'

const STORAGE_KEY = 'pawnstorm-muted'

/**
 * One oscillator envelope per sound: a short higher blip for a move, a
 * lower descending thump for a capture.
 */
const ENVELOPES: Record<
  SoundName,
  { wave: OscillatorType; from: number; to: number; gain: number }
> = {
  move: { wave: 'sine', from: 440, to: 440, gain: 0.12 },
  capture: { wave: 'triangle', from: 220, to: 110, gain: 0.2 },
}

const DURATION = 0.12

/**
 * The AudioContext constructor the sounds run on. Overridable so unit
 * tests can stand in for the browser's real one, which jsdom lacks.
 */
let audioContextConstructor: typeof AudioContext | null = null

/**
 * The AudioContext the sounds share, created with the first sound and
 * reused afterwards.
 */
let audioContext: AudioContext | null = null

/** Whether the sounds are muted. */
let muted = getSavedMuted()

/**
 * Installs an AudioContext stand-in for tests; pass `null` to restore the
 * browser's own. The next sound after the swap builds on the new one.
 */
export function setAudioContextForTests(
  constructor: typeof AudioContext | null,
): void {
  audioContextConstructor = constructor
  audioContext = null
}

/**
 * The saved mute choice, or `false` when the player has never chosen
 * one or storage is not available (private browsing, blocked cookies).
 */
function getSavedMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

/** Remembers the mute choice so the next page load uses it. */
function saveMuted(value: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(value))
  } catch {
    // Storage is unavailable; the choice simply is not remembered.
  }
}

/** Whether the sounds are muted. */
export function isMuted(): boolean {
  return muted
}

/** Mutes or unmutes the sounds and remembers the choice. */
export function setMuted(value: boolean): void {
  muted = value
  saveMuted(value)
}

/** The accessible name of the mute button in the given state. */
export function muteToggleLabel(isMutedNow: boolean): string {
  return isMutedNow ? 'Unmute sounds' : 'Mute sounds'
}

/**
 * Plays the sound and stamps `data-last-sound` on the `<html>` element.
 * While muted nothing plays and the attribute is not touched; a sound
 * that cannot start (no Web Audio API, or the context refuses) leaves the
 * game to play on.
 */
export function playSound(name: SoundName): void {
  if (muted) return
  try {
    const Ctor = audioContextConstructor ?? AudioContext
    if (typeof Ctor !== 'function') return
    if (audioContext === null) audioContext = new Ctor()
    const context = audioContext
    const { wave, from, to, gain } = ENVELOPES[name]
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    const start = context.currentTime
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + DURATION)
    envelope.gain.setValueAtTime(gain, start)
    envelope.gain.exponentialRampToValueAtTime(0.001, start + DURATION)
    oscillator.connect(envelope)
    envelope.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + DURATION)
    // Only a sound that actually started is announced on the page.
    document.documentElement.setAttribute('data-last-sound', name)
  } catch {
    // No audio available; the game plays silently.
  }
}
