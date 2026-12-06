import { useState } from 'react'
import { Board } from './components/Board'
import { Game } from './game/game'

export default function App() {
  const [game] = useState(() => new Game())
  return (
    <div className="app">
      <header className="app-header">
        <h1>Pawnstorm</h1>
        <p className="tagline">
          Play chess against an engine, right in your browser.
        </p>
      </header>
      <main className="app-main">
        <Board game={game} />
      </main>
      <footer className="app-footer">
        <a href="https://github.com/pawn-storm/pawnstorm-local">
          Source on GitHub
        </a>{' '}
        · GPL-3.0 · <span data-testid="app-version">v{__APP_VERSION__}</span>
      </footer>
    </div>
  )
}
