# Pawnstorm

A browser chess game built by AI agents. Phase 1: play against Stockfish running in your browser.
Phase 2: play against other people.

This is a rebuild of [pawn-storm/pawnstorm](https://github.com/pawn-storm/pawnstorm): the same
stories, from the same starting point, built by agents running on local open-weight models
instead of Claude.

**Play:** https://pawn-storm.github.io/pawnstorm-local/

## How it's built

This repository is a trial of [OpenHands](https://github.com/OpenHands/OpenHands) agents as a
software factory. A product owner writes stories in Jira. Agents triage them, implement
them, review the pull requests, test the game in a real browser, and merge when every check
passes. Each merge deploys to GitHub Pages.

[AGENTS.md](AGENTS.md) has the commands and rules the agents follow.

## Develop

```sh
npm ci
npm run dev
```

Then open http://localhost:5173/pawnstorm-local/.

## Licence

GPL-3.0-or-later. Stockfish, the engine, is GPL-licensed.
