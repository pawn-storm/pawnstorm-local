import { useEffect, useState, useSyncExternalStore } from 'react'
import { Board } from './components/Board'
import { MoveList } from './components/MoveList'
import { ResignDialog } from './components/ResignDialog'
import { useEngine } from './engine'
import {
  DEFAULT_STRENGTH_LEVEL,
  STRENGTH_LEVELS,
  strengthLabel,
} from './engine'
import type { EngineStatus } from './engine'
import { Game } from './game/game'
import { linkPositionFrom } from './game/position'
import { isMuted, muteToggleLabel, setMuted } from './sound/sound'
import { toggleLabel } from './theme/theme'
import { useTheme } from './theme/use-theme'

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
  const [game] = useState(() => new Game(start.fen))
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
  // The engine must not hold the page up: the board renders first, and the
  // hook hands out the engine once its effect has created it. `null` between
  // renders means "not created yet" or "being replaced"; both show "loading".
  const engine = useEngine()
  const [status, setStatus] = useState<EngineStatus>('loading')
  // The strength the engine plays at; the engine applies a new level from
  // its next search, so a running search keeps the level it started with.
  const [level, setLevel] = useState(DEFAULT_STRENGTH_LEVEL)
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
