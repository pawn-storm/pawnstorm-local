import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Board } from './components/Board'
import { BoardColourPicker } from './components/BoardColourPicker'
import { ColorPicker } from './components/ColorPicker'
import { MoreMenu } from './components/MoreMenu'
import { MoveList } from './components/MoveList'
import { PositionDialog } from './components/PositionDialog'
import { ResignDialog } from './components/ResignDialog'
import { useEngine } from './engine'
import {
  DEFAULT_STRENGTH_LEVEL,
  STRENGTH_LEVELS,
  strengthLabel,
} from './engine'
import type { EngineStatus } from './engine'
import { Game } from './game/game'
import { hintArrowFor, hintTextFor } from './game/hint'
import { pgnFor } from './game/pgn'
import { tabTitleFor } from './game/tab-title'
import { linkColorFrom, linkPositionFrom } from './game/position'
import { clearSavedGame, restoredGame, saveGame } from './game/saved-game'
import { isMuted, muteToggleLabel, setMuted } from './sound/sound'
import { getSavedBoardColours, saveBoardColours } from './theme/board-colours'
import { toggleLabel } from './theme/theme'
import { useTheme } from './theme/use-theme'

/** How long the PGN note (copied or not) stays on screen, in milliseconds. */
const PGN_NOTE_MS = 4000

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
 * What the page opens with, read once at the first render (PSL-20): the
 * game to play — the saved game restored from storage, a `?fen=` link's
 * position, or a normal new game — with the player's colour, the board's
 * orientation and the engine level as they were saved. A link's position
 * wins over the save: a link asks for one position, and the save is
 * forgotten so a later reload shows the linked game rather than the game
 * the save carried before the link was followed.
 */
function opening(): {
  game: Game
  color: 'white' | 'black'
  orientation: 'white' | 'black'
  level: number
  message?: string
} {
  const link = linkPosition()
  const color = linkColorFrom(window.location.search)
  if (link.fen !== undefined) {
    clearSavedGame()
    return {
      game: new Game(link.fen),
      color,
      orientation: color,
      level: DEFAULT_STRENGTH_LEVEL,
    }
  }
  const restored = restoredGame()
  if (restored !== null) return restored
  if (link.message !== undefined) {
    return {
      game: new Game(),
      color,
      orientation: color,
      level: DEFAULT_STRENGTH_LEVEL,
      message: link.message,
    }
  }
  return {
    game: new Game(),
    color,
    orientation: color,
    level: DEFAULT_STRENGTH_LEVEL,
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
  // The opening is read once, at the first render (PSL-20): the saved
  // game when one was restored, the link's position when there is one,
  // or a normal new game. So a later re-render never revisits storage.
  const [openingState] = useState(opening)
  const [game] = useState(openingState.game)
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
  // Each dialog gives keyboard focus back to the control that opened it
  // when it closes; the opener is recorded when the dialog is opened. The
  // More panel is closed as a dialog opens, so the dialog is never behind
  // it, and its button is where focus goes back to from the panel's own
  // "Start from position".
  const focusReturn = useRef<HTMLElement | null>(null)
  const moreButtonRef = useRef<HTMLButtonElement | null>(null)
  // The game-over dialog hands focus back to the page's New game button.
  const newGameButtonRef = useRef<HTMLButtonElement | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  // The "Start from position" dialog stands until the player pastes a
  // valid FEN or cancels it; the game below it is untouched meanwhile.
  const [pastingPosition, setPastingPosition] = useState(false)
  // The short note the Copy PGN button leaves: what it has to say about
  // the clipboard. It goes with the game it was written for, so a stale
  // "copied" never survives a new game.
  const [pgnNote, setPgnNote] = useState<string | null>(null)
  // The colour the player plays: the saved colour when a game was
  // restored, White unless the link asks for Black.
  const [playerColor, setPlayerColor] = useState<'white' | 'black'>(
    openingState.color,
  )
  // The colour picker stands while a new game waits for the colour the
  // player wants to play; the New game button opens it rather than
  // starting a game straight away.
  const [pickingColor, setPickingColor] = useState(false)
  // Which way the board faces, kept apart from the colour the player
  // plays: the Flip board button turns the board around at any time, and
  // a new game opens the board facing the player's own side.
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>(
    openingState.orientation,
  )
  // Take back undoes the player's own last move, so it waits for one: as
  // Black, the engine's opening alone leaves nothing to take back.
  const playerHasMoved =
    moveCount !== '0' &&
    game.history.some(
      (move) => move.color === (playerColor === 'white' ? 'w' : 'b'),
    )
  // The engine must not hold the page up: the board renders first, and the
  // hook hands out the engine once its effect has created it. `null` between
  // renders means "not created yet" or "being replaced"; both show "loading".
  const engine = useEngine()
  const [status, setStatus] = useState<EngineStatus>('loading')
  // The strength the engine plays at: the saved level when a game was
  // restored, the default otherwise; the engine applies a new level from
  // its next search, so a running search keeps the level it started with.
  const [level, setLevel] = useState(openingState.level)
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
  // The colours of the board, apart from the page's theme and the game.
  const [boardColours, setBoardColours] = useState(getSavedBoardColours)
  // The mute state lives in the sound module (it decides what plays);
  // the button re-renders on its own state and mirrors it here.
  const [mutedNow, setMutedNow] = useState(isMuted)
  const toggleMuted = () => {
    const next = !isMuted()
    setMuted(next)
    setMutedNow(next)
  }

  // The save is written after every change of the game or of what rides
  // with it (PSL-20): the game notifies its listeners after every move,
  // new game and take back, and a change of the colour, the orientation
  // or the level re-renders the page. Both effects read the current
  // values from the refs they keep, so neither writes a stale save.
  const playerColorRef = useRef(playerColor)
  const boardOrientationRef = useRef(boardOrientation)
  const levelRef = useRef(level)

  // The save rides the game's subscription: every move, new game and
  // take back notifies it, and the save is rewritten from the game and
  // the current colour, orientation and level.
  useEffect(() => {
    const writeSave = () => {
      saveGame({
        moves: game.history.map((move) => move.san),
        fen: game.origin.fen,
        color: playerColorRef.current,
        orientation: boardOrientationRef.current,
        level: levelRef.current,
        ...(game.result === null ? {} : { result: game.result }),
      })
    }
    // The save is written for the opening game as it stands before the
    // first move, so a reload that changes nothing keeps the game.
    writeSave()
    return game.subscribe(writeSave)
  }, [game])

  // A change of the colour, the orientation or the level rewrites the
  // save too, so a reload picks all of them up. The effect runs after
  // the render and the refs are read only inside it, so the save never
  // holds a stale value.
  useEffect(() => {
    playerColorRef.current = playerColor
    boardOrientationRef.current = boardOrientation
    levelRef.current = level
    saveGame({
      moves: game.history.map((move) => move.san),
      fen: game.origin.fen,
      color: playerColor,
      orientation: boardOrientation,
      level,
      ...(game.result === null ? {} : { result: game.result }),
    })
  }, [game, playerColor, boardOrientation, level])

  useEffect(() => {
    if (engine === null) return
    return engine.onStatusChange(setStatus)
  }, [engine])

  useEffect(() => {
    engine?.setStrengthLevel(level)
  }, [engine, level])

  // The copied note goes with the game it was copied from: every new
  // game leaves it behind, so the page never claims a copy of a game
  // the player has left.
  useEffect(() => {
    setPgnNote(null)
  }, [gameId])

  // The copied note is a short-lived message: it clears by itself after a
  // few seconds, so it never stays over the More panel's controls.
  useEffect(() => {
    if (pgnNote === null) return
    const timer = window.setTimeout(() => setPgnNote(null), PGN_NOTE_MS)
    return () => window.clearTimeout(timer)
  }, [pgnNote])

  /**
   * Saves the game so far as a .pgn file: the text the PGN export writes,
   * handed to the browser as a download. The object URL is released a
   * moment after the click, once the browser has read the blob.
   */
  const downloadPgn = (): void => {
    const url = URL.createObjectURL(
      new Blob([pgnFor(game)], { type: 'application/x-chess-pgn' }),
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'pawnstorm.pgn'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  /**
   * Copies the same text the Download button saves to the clipboard, and
   * says so — or says it could not when the clipboard refuses.
   */
  const copyPgn = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(pgnFor(game))
      setPgnNote('PGN copied to the clipboard.')
    } catch {
      setPgnNote('The PGN could not be copied to the clipboard.')
    }
  }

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
    game.turn !== playerColor &&
    !game.over
  // The text the live region announces: "Thinking…" while the engine
  // searches, nothing otherwise. The element itself is mounted once
  // and never remounted (see EngineThinking), so the region is asked
  // to speak only when its text changes: once when a search starts,
  // once when it ends, never on a plain re-render.
  const announced = engineThinking ? 'Thinking…' : ''
  // The browser tab's title says whose move it is, so the player can tell
  // from another tab (issue #36). It follows the same state as the page.
  // The title reads the live game, not the shown position: a player who
  // reviews an earlier move during a search still sees "Thinking…".
  const tabTitle = tabTitleFor({
    over: game.ended,
    playerTurn: game.liveTurn === playerColor,
    engineThinking:
      engine !== undefined &&
      status !== 'unavailable' &&
      game.liveTurn !== playerColor &&
      !game.ended,
  })
  useEffect(() => {
    document.title = tabTitle
  }, [tabTitle])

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
    if (engine === null || hintBusy || game.turn !== playerColor || game.over)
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
          className="header-button theme-toggle"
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
              playerColor={playerColor}
              orientation={boardOrientation}
              engine={engine ?? undefined}
              gameId={gameId}
              colours={boardColours}
              hint={
                hintWords !== null && arrow !== null
                  ? { arrow, text: hintWords }
                  : null
              }
              resultFocusRef={newGameButtonRef}
              onNewGame={(color) => {
                // A new game from the result dialog keeps the colour the
                // player chose and opens the board facing their side.
                setPlayerColor(color)
                setBoardOrientation(color)
                setGameId((id) => id + 1)
              }}
            />
            <EngineThinking text={announced} />
          </div>
          <div className="side">
            <MoveList game={game} />
            <div className="game-controls">
              <button
                type="button"
                data-testid="resign-button"
                disabled={game.over}
                onClick={(event) => {
                  focusReturn.current = event.currentTarget
                  setMoreOpen(false)
                  setConfirmingResign(true)
                }}
              >
                Resign
              </button>
              <button
                type="button"
                data-testid="new-game-button"
                ref={newGameButtonRef}
                onClick={(event) => {
                  focusReturn.current = event.currentTarget
                  setMoreOpen(false)
                  setPickingColor(true)
                }}
              >
                New game
              </button>
              <button
                type="button"
                data-testid="take-back-button"
                disabled={!playerHasMoved}
                onClick={() => game.takeBack(playerColor === 'white')}
              >
                Take back
              </button>
              <button
                type="button"
                data-testid="hint-button"
                disabled={hintBusy || game.turn !== playerColor || game.over}
                onClick={() => void askHint()}
              >
                {hintBusy ? 'Hint…' : 'Hint'}
              </button>
              <MoreMenu
                open={moreOpen}
                onOpenChange={setMoreOpen}
                buttonRef={moreButtonRef}
              >
                <button
                  type="button"
                  data-testid="flip-board-button"
                  onClick={() =>
                    setBoardOrientation((current) =>
                      current === 'white' ? 'black' : 'white',
                    )
                  }
                >
                  Flip board
                </button>
                <label className="strength-control">
                  <span className="strength-label">Engine strength</span>
                  <select
                    aria-label="Engine strength"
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
                  onClick={() => {
                    focusReturn.current = moreButtonRef.current
                    setMoreOpen(false)
                    setPastingPosition(true)
                  }}
                >
                  Start from position
                </button>
                <BoardColourPicker
                  value={boardColours}
                  onChange={(colours) => {
                    setBoardColours(colours)
                    saveBoardColours(colours)
                  }}
                />
              </MoreMenu>
            </div>
            {pgnNote !== null && (
              <p className="pgn-note" data-testid="pgn-note" role="status">
                {pgnNote}
              </p>
            )}
          </div>
        </div>
        {openingState.message !== undefined && (
          <p className="fen-message" data-testid="fen-message" role="status">
            {openingState.message}
          </p>
        )}
      </main>
      {confirmingResign && (
        <ResignDialog
          onResign={() => {
            setConfirmingResign(false)
            game.resign(playerColor === 'white')
          }}
          onCancel={() => setConfirmingResign(false)}
          returnFocusRef={focusReturn}
        />
      )}
      {pickingColor && (
        <ColorPicker
          value={playerColor}
          onChoose={(color) => {
            // The choice is made in the browser: the new game starts on
            // it with the board facing the player's side, no reload.
            setPickingColor(false)
            setPlayerColor(color)
            setBoardOrientation(color)
            game.newGame()
            setGameId((id) => id + 1)
          }}
          onCancel={() => setPickingColor(false)}
          returnFocusRef={focusReturn}
        />
      )}
      {pastingPosition && (
        <PositionDialog
          onStart={(fen) => {
            setPastingPosition(false)
            // A game already sitting on the pasted position is put back
            // to its opening first: newGame's untouched-opening guard
            // would otherwise keep the old game alive, and the new game
            // must start from the position with nothing played into it.
            if (fen === game.fen) game.newGame()
            game.newGame(fen)
            setGameId((id) => id + 1)
          }}
          onCancel={() => setPastingPosition(false)}
          returnFocusRef={focusReturn}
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
