import { useEffect, useState } from 'react'
import { Board } from './components/Board'
import { useEngine } from './engine'
import type { EngineStatus } from './engine'
import { Game } from './game/game'
import { toggleLabel } from './theme/theme'
import { useTheme } from './theme/use-theme'

export default function App() {
  const [game] = useState(() => new Game())
  // The engine must not hold the page up: the board renders first, and the
  // hook hands out the engine once its effect has created it. `null` between
  // renders means "not created yet" or "being replaced"; both show "loading".
  const engine = useEngine()
  const [status, setStatus] = useState<EngineStatus>('loading')
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    if (engine === null) return
    return engine.onStatusChange(setStatus)
  }, [engine])

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          <h1>Pawnstorm</h1>
          <p className="tagline">
            Play chess against an engine, right in your browser.
          </p>
        </div>
        <button
          type="button"
          className="theme-toggle"
          data-testid="theme-toggle"
          aria-label={toggleLabel(theme)}
          onClick={toggleTheme}
        >
          {toggleLabel(theme)}
        </button>
      </header>
      <main className="app-main">
        <Board game={game} engine={engine ?? undefined} />
      </main>
      <footer className="app-footer">
        <span data-testid="engine-status">
          {status === 'ready'
            ? 'Engine ready'
            : status === 'unavailable'
              ? 'Engine unavailable'
              : 'Engine loading'}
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
