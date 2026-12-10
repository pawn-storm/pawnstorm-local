import { useEffect, useState, useSyncExternalStore } from 'react'
import { Board } from './components/Board'
import { MoveList } from './components/MoveList'
import { ResignDialog } from './components/ResignDialog'
import { StartPositionDialog } from './components/StartPositionDialog'
import { useEngine } from './engine'
import {
  DEFAULT_STRENGTH_LEVEL,
  STRENGTH_LEVELS,
  strengthLabel,
} from './engine'
import type { EngineStatus } from './engine'
import { Game } from './game/game'
import { hintArrowFor, hintTextFor } from './game/hint'
import { gamePgn } from './game/pgn'
import { linkPositionFrom } from './game/position'
import { isMuted, muteToggleLabel, setMuted } from './sound/sound'
import { toggleLabel } from './theme/theme'
import { useTheme } from './theme/use-theme'

/**
 * Saves `text` as a `pawnstorm.pgn` file. The link is built in memory
 * and dropped after the click, so nothing is left behind.
 */
function savePgnFile(text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/x-chess-pgn' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'pawnstorm.pgn'
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * The link's position, read once when the page loads: the position to start
 * from, or a message saying a position the link asked for could not be
 * used. Playing moves never revisits the address.
 */
function linkPosition(): { fen?: string; message?: string } {
  const link = linkPositionFrom(window.location.search)
  if (link.ok) return { fen: link.fen }
  if (link.reason === 'missing') return {}
  return {
    message: 'The position in the link could not be used; starting a new game.',
  }
}

/**
 * The "Thinking…" indicator beside the board. The element is mounted
 * once, before the first search, and never remounted: only its text
 * changes, and the text only ever changes when a search starts or
 * ends. That is what keeps the live region stable, so a screen reader
 * hears the announcement once per move instead of on every render.
 */
function EngineThinking({ text }: { text: string }) {
  return (
    <div className="engine-thinking" data-testid="engine-thinking">
      <p role="status">{text}</p>
    </div>
  )
}

export default function App() {
  // The link's position is read once, at the first render, so a later
  // re-render never revisits the address.
  const [start] = useState(linkPosition)
  const [game, setGame] = useState(() => new Game(start.fen))
  // Bumped each time a new game starts, so the board's pending engine
  // reply can tell the game the player left from the one below.
  const [gameId, setGameId] = useState(0)
  // The number of moves played, read through the game's subscription so
  // the Take back control re-renders in step with the board.
  const moveCount = useSyncExternalStore(game.subscribe, () =>
    String(game.moveCount),
  )
  // The resignation confirmation stands until the player answers it. The
  // game ends on the player's decision, not on a move, so the position
  // does not change when it is confirmed; the page re-renders from this
  // state as the game ends.
  const [confirmingResign, setConfirmingResign] = useState(false)
  // The "Start from position" dialog stands while the player pastes a
  // FEN into it; the game changes only once a valid one is started from.
  const [pastingPosition, setPastingPosition] = useState(false)
  // What the Copy PGN control last said, or null before it was pressed:
  // "copied" once the clipboard holds the game, or "failed" when the
  // browser refused it.
  const [copyState, setCopyState] = useState<'copied' | 'failed' | null>(null)
  // The engine must not hold the page up: the board renders first, and the
  // hook hands out the engine once its effect has created it. `null` between
  // renders means "not created yet" or "being replaced"; both show "loading".
  const engine = useEngine()
  const [status, setStatus] = useState<EngineStatus>('loading')
  // The strength the engine plays at; the engine applies a new level from
  // its next search, so a running search keeps the level it started with.
  const [level, setLevel] = useState(DEFAULT_STRENGTH_LEVEL)
  // The hint is a change of the game in another way: a hint sought for
  // one position never survives any move or any other change, so the tag
  // carries the game identity and the level with the position, and the
  // hint goes when any of the three moves on.
  const [hint, setHint] = useState<{
    fen: string
    gameId: number
    level: number
    move: string | null
  } | null>(null)
  // A hint search is running: the button shows it is busy and refuses
  // another press, while the player is still free to move.
  const [hintBusy, setHintBusy] = useState(false)
  const { theme, toggleTheme } = useTheme()
  // The mute state lives in the sound module (it decides what plays);
  // the button re-renders on its own state and mirrors it here.
  const [mutedNow, setMutedNow] = useState(isMuted)
  const toggleMuted = () => {
    const next = !isMuted()
    setMuted(next)
    setMutedNow(next)
  }

  useEffect(() => {
    if (engine === null) return
    return engine.onStatusChange(setStatus)
  }, [engine])

  useEffect(() => {
    engine?.setStrengthLevel(level)
  }, [engine, level])

  // The engine searches while the player has just moved and the game
  // still goes on: the same condition that blocks the board's input
  // while the reply is being sought. A position with no engine, a
  // finished game, and a position the player is reviewing to look back
  // are never searched, so the indicator never shows for them. An
  // engine that reported itself unavailable cannot reply either: the
  // player's move stays played and the indicator goes with the report.
  const engineThinking =
    engine !== undefined &&
    status !== 'unavailable' &&
    game.turn !== 'white' &&
    !game.over
  // The text the live region announces: "Thinking…" while the engine
  // searches, nothing otherwise. The element itself is mounted once
  // and never remounted (see EngineThinking), so the region is asked
  // to speak only when its text changes: once when a search starts,
  // once when it ends, never on a plain re-render.
  const announced = engineThinking ? 'Thinking…' : ''

  // The arrow and the words are shown only while the hint's tag still
  // matches the game: the position, the game identity and the level must
  // all still hold. A move, New game, a take back or a strength change
  // leaves the game in a way the hint no longer belongs to, and the hint
  // goes away with it.
  const shownHint =
    hint !== null &&
    hint.fen === game.fen &&
    hint.gameId === gameId &&
    hint.level === level &&
    !game.over
      ? hint
      : null

  /**
   * Asks the engine for a hint about the position on the board. The hint
   * is tagged with the FEN it was sought for; when it arrives after the
   * game has moved on, the tag no longer matches and the hint is
   * dropped.
   */
  const askHint = async (): Promise<void> => {
    if (engine === null || hintBusy || game.turn !== 'white' || game.over)
      return
    const fen = game.fen
    const gameIdAtAsk = gameId
    const levelAtAsk = level
    setHintBusy(true)
    try {
      const move = await engine.hintMove(fen)
      // A hint that arrives after the game has moved on is dropped: the
      // player may still move while the hint is being worked out, and
      // the hint that lands after the move belongs to no position shown.
      if (game.fen === fen && gameId === gameIdAtAsk && level === levelAtAsk) {
        setHint({ fen, gameId: gameIdAtAsk, level: levelAtAsk, move })
      }
    } catch {
      // The engine failed to answer: no hint, and the button frees up.
    } finally {
      setHintBusy(false)
    }
  }

  /** The PGN of the game so far: its moves, its result, its start. */
  const currentPgn = (): string =>
    gamePgn(
      game.history.map((move) => move.san),
      game.result,
      game.startFen,
    )

  /** Saves the game so far as a `pawnstorm.pgn` file. */
  const downloadPgn = (): void => {
    savePgnFile(currentPgn())
  }

  /** Copies the game so far to the clipboard and says so. */
  const copyPgn = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(currentPgn())
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  /**
   * Starts a new game from the pasted position. A new game is held in
   * its own state, not the one being left: the page's record of which
   * game is played is bumped, so a pending engine reply from the game
   * being left is discarded, and when the position is Black to move
   * the board's own effect asks the engine to move first.
   */
  const startFromFen = (fen: string): void => {
    setPastingPosition(false)
    setGame(new Game(fen))
    setGameId((id) => id + 1)
  }

  const arrow =
    shownHint === null || shownHint.move === null
      ? null
      : hintArrowFor(shownHint.fen, shownHint.move)
  const hintWords =
    shownHint === null || shownHint.move === null
      ? null
      : hintTextFor(shownHint.fen, shownHint.move)

  return (
    <div className="app">
      <header className="app-header">
        <button
          type="button"
          className="header-button mute-toggle"
          data-testid="mute-toggle"
          aria-pressed={mutedNow}
          aria-label={muteToggleLabel(mutedNow)}
          onClick={toggleMuted}
        >
          {muteToggleLabel(mutedNow)}
        </button>
        <div className="app-title">
          <h1>Pawnstorm</h1>
          <p className="tagline">
            Play chess against an engine, right in your browser.
          </p>
        </div>
        <button
          type="button"
          className="header-button"
          data-testid="theme-toggle"
          aria-label={toggleLabel(theme)}
          onClick={toggleTheme}
        >
          {toggleLabel(theme)}
        </button>
      </header>
      <main className="app-main">
        <div className="game-area">
          <div className="board-wrap">
            <Board
              game={game}
              engine={engine ?? undefined}
              gameId={gameId}
              hint={
                hintWords !== null && arrow !== null
                  ? { arrow, text: hintWords }
                  : null
              }
              onNewGame={() => setGameId((id) => id + 1)}
            />
            <EngineThinking text={announced} />
          </div>
          <MoveList game={game} />
        </div>
        {start.message !== undefined && (
          <p className="fen-message" data-testid="fen-message" role="status">
            {start.message}
          </p>
        )}
        {copyState !== null && (
          <p className="copy-message" data-testid="copy-message" role="status">
            {copyState === 'copied'
              ? 'The game is copied to the clipboard.'
              : 'The game could not be copied.'}
          </p>
        )}
      </main>
      <div className="strength-bar">
        <div className="game-controls">
          <button
            type="button"
            data-testid="resign-button"
            disabled={game.over}
            onClick={() => setConfirmingResign(true)}
          >
            Resign
          </button>
          <button
            type="button"
            data-testid="new-game-button"
            onClick={() => {
              game.newGame()
              setGameId((id) => id + 1)
            }}
          >
            New game
          </button>
          <button
            type="button"
            data-testid="take-back-button"
            disabled={moveCount === '0'}
            onClick={() => game.takeBack()}
          >
            Take back
          </button>
          <button
            type="button"
            data-testid="hint-button"
            disabled={hintBusy || game.turn !== 'white' || game.over}
            onClick={() => void askHint()}
          >
            {hintBusy ? 'Hint…' : 'Hint'}
          </button>
          <button
            type="button"
            data-testid="download-pgn-button"
            onClick={downloadPgn}
          >
            Download PGN
          </button>
          <button
            type="button"
            data-testid="copy-pgn-button"
            onClick={() => void copyPgn()}
          >
            Copy PGN
          </button>
          <button
            type="button"
            data-testid="start-position-button"
            onClick={() => setPastingPosition(true)}
          >
            Start from position
          </button>
        </div>
        <label className="strength-control">
          <span className="strength-label">Engine strength</span>
          <select
            data-testid="strength-select"
            value={level}
            onChange={(event) => setLevel(Number(event.target.value))}
          >
            {STRENGTH_LEVELS.map((entry) => (
              <option key={entry.level} value={entry.level}>
                {strengthLabel(entry.level)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {confirmingResign && (
        <ResignDialog
          onResign={() => {
            setConfirmingResign(false)
            game.resign()
          }}
          onCancel={() => setConfirmingResign(false)}
        />
      )}
      {pastingPosition && (
        <StartPositionDialog
          initialFen={start.fen}
          onStart={startFromFen}
          onCancel={() => setPastingPosition(false)}
        />
      )}
      <footer className="app-footer">
        <span data-testid="engine-status">
          {status === 'ready'
            ? 'Engine ready'
            : status === 'unavailable'
              ? 'Engine unavailable'
              : 'Engine loading'}
          {status !== 'unavailable' && (
            <span className="engine-level"> · level {level}</span>
          )}
        </span>{' '}
        {status !== 'unavailable' && '· '}
        {status === 'unavailable' && (
          <span data-testid="engine-message">
            Engine cannot reply; your move is still played.{' '}
          </span>
        )}
        <a href="https://github.com/pawn-storm/pawnstorm-local">
          Source on GitHub
        </a>{' '}
        · GPL-3.0 · <span data-testid="app-version">v{__APP_VERSION__}</span>
      </footer>
    </div>
  )
}
