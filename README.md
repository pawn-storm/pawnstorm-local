# Pawnstorm

A browser chess game built by AI agents. Phase 1: play against Stockfish running in your browser.
Phase 2: play against other people.

This is a rebuild of [pawn-storm/pawnstorm](https://github.com/pawn-storm/pawnstorm): the same
first 20 stories, from the same starting point, built by agents running on local open-weight models
instead of Claude. Claude Haiku 5.5 agents continue it from there.

**Play:** https://pawn-storm.github.io/pawnstorm-local/

## How it's built

This repository is a software-factory trial. A product owner writes stories as GitHub issues. Agents
run by [KiroCrew](https://github.com/kirodotdev/KiroCrew) implement them, review the pull requests
and test the game in a real browser. Each merge deploys to GitHub Pages. The first 20 stories were
built by [OpenHands](https://github.com/OpenHands/OpenHands) agents.

[AGENTS.md](AGENTS.md) has the commands and rules the agents follow.

## Develop

```sh
npm ci
npm run dev
```

Then open http://localhost:5173/pawnstorm-local/.

## Licence

GPL-3.0-or-later. Stockfish, the engine, is GPL-licensed.
