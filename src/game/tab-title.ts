/**
 * The browser tab's title (issue #36): it tells the player, from outside the
 * page, whose turn it is. The choice is a pure function of the game state, so
 * the page sets `document.title` from it in one place.
 */

/** What the tab title depends on, read from the page's game state. */
export interface TabTitleState {
  /** The game has ended, however it ended. */
  over: boolean
  /** It is the player's turn to move. */
  playerTurn: boolean
  /** The engine is searching for its reply, as the page shows it. */
  engineThinking: boolean
}

/**
 * The title for the state: game over first, then the player's move, then the
 * engine's search. When the engine cannot reply (or is not on the page), the
 * engine's turn gets the plain app name.
 */
export function tabTitleFor(state: TabTitleState): string {
  if (state.over) return 'Game over · Pawnstorm'
  if (state.playerTurn) return 'Your move · Pawnstorm'
  if (state.engineThinking) return 'Thinking… · Pawnstorm'
  return 'Pawnstorm'
}
