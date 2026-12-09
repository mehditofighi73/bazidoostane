# Gameplay improvements — 2.1.0

## Automatic round progression
- The room coordinator checks the number of submitted ballots for the active round.
- Once every current player has voted, the next round starts automatically.
- The host can still advance early when the group wants to skip a question.
- The existing 30-second round deadline remains the fallback if a player disconnects.

## Live vote progress
- Host and browser guests see the submitted vote count against the number of players.
- The progress bar is accessible and respects reduced-motion preferences.

## Same-room rematch
- After results, the host can restart the same room with the same players and invite code.
- Previous ballots and results are cleared, the room expiry is extended, and question order is shuffled using Fisher–Yates.
- The player seats and host identity are preserved, so guests do not need to rejoin.
- Local result history stores separate games even when the room code is reused.
