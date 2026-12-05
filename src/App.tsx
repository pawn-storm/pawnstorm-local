import { Board } from './components/Board'
import { START_FEN } from './game/position'

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Pawnstorm</h1>
        <p className="tagline">
          Play chess against an engine, right in your browser.
        </p>
      </header>
      <main className="app-main">
        <Board fen={START_FEN} />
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
