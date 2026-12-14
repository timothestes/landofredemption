# Organize your opponent's Territory

Online games only. Approved 2026-12-13.

## Behaviour

- An Organize button on the opponent's Territory. It moves their cards for
  real, using the same layout they would get from their own button.
- The game log records that you organized their Territory.
- "Opponent Organize Allowed / Blocked" in the in-game gear menu. Allowed by
  default. Blocked hides the opponent's button and the server refuses the call.
  It blocks only the button: moving cards one at a time is unchanged.
- The choice is remembered on the device and applied to each new game.

## Approaches

- **Move their cards (chosen).** Both players see the same board. Needs the
  option and a server change.
- **Tidy on your screen only.** No option needed, but the two screens would
  show different layouts.

## How

- `Player.blockOpponentOrganize`, a new last column, default false.
- Reducer `organize_opponent_territory`: repositions only the opponent's free
  Territory cards, checks the block, logs.
- The layout is computed in the owner's frame (`arrangeTerritory` over the
  opponent's zone size), so no mirroring is needed.
