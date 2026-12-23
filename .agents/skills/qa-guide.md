---
name: qa-guide
description: How to QA a Pawnstorm pull request in a real browser
triggers:
  - /qa-changes
---

# QA guide for Pawnstorm

## Setup

1. `npm ci`
2. `npm run build && npm run preview -- --port 4180 --strictPort`. If the port is taken, pick another;
   4173 belongs to the end-to-end tests.
3. Open http://localhost:4180/pawnstorm-local/

Test the production build, not the dev server.

## Every pull request

- The page loads with no errors in the browser console.
- Check at desktop (1280×800) and phone (390×844) sizes: no sideways scrolling, the whole board
  visible.
- Go through each acceptance criterion in the linked issue as a player would. In the report, quote
  each criterion with PASS or FAIL and its evidence: the exact steps and what you saw. Take
  screenshots and look at them yourself, then describe them; GitHub's API cannot attach images.
- Regression: the board still shows the correct position, and features already on the live site
  (https://pawn-storm.github.io/pawnstorm-local/) still work.

## Test hooks

- Squares: `[data-square="e2"]`. Pieces: `[data-piece="wP"]`.
- Elements with `data-testid` attributes, listed in the pull request when new ones are added.
- Once the engine exists, its test-mode URL parameter (see the engine story) makes it reply
  quickly and repeatably.

## Verdict

End the report with `QA PASSED` only when every acceptance criterion passes at both sizes and nothing
that worked before is broken. Otherwise end it with `QA FAILED`, naming each criterion that failed or
could not be tested and why.
