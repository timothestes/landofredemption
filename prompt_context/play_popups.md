# Where popups go in a game

**The rule:** a popup lies over the middle of the **board**. The board is everything left of the side window (card preview, chat, log) and under the turn bar. When the side window opens, closes or slides, the popup moves with the board.

**Why this middle:** it is the one the table already has. Your hand, the opponent's hand, the toolbar and the table's art are all centered on it, so a popup lines up with what is above and below it.

**How:** wrap the popup in `overBoard()` from `app/shared/layout/boardArea.ts`.

```tsx
<div style={{ ...overBoard(), zIndex: 900 }}>
  <div style={{ pointerEvents: 'auto', /* the box */ }}>…</div>
</div>
```

- `overBoard('top')` and `overBoard('bottom')` for notices at an edge, with a margin on the box.
- A notice at the top takes its margin from `noticeTop()`, which keeps it under the Star of Bethlehem's bar while that is up.
- A scrim is the wrapper itself: add `pointerEvents: 'auto'` and a background.
- The canvas measures the board and publishes its edges (`--board-left`, `--board-right`, `--board-top`), in online games, games against the computer, lessons, spectating and goldfish.
- The site's own `Dialog` (`components/ui/dialog.tsx`) follows the same edges, so a site dialog opened from a game is right without doing anything.
- On a phone the side window covers the whole board, so popups use the whole screen.
- Never write a side window width, `left: '50%'` or a window-wide `inset: 0` for a popup. `app/shared/layout/__tests__/boardArea.test.ts` fails when one appears; its list names every exception and why.

## Not popups: these belong to a spot on the table

| What | Lies on | Why |
|---|---|---|
| The question in a battle's header, Win / End Battle | the battle, both at `zIndex: 45`, so every popup and the phone's side window cover them | part of the battle, which leaves out the piles on the right |
| Pre-Game panel | the line between the two Territories, in the board's middle | both Territories are empty then (#746) |
| The computer game's panel, and its messages | your Land of Bondage | leaves the battle in view |
| Card menus, card previews | the card or the pointer | about that one card |
| "Achievement earned" | the top left of the board | the same side in every game on the site (`components/achievement-notice.tsx`), and clear of the end-of-game window |
| Dice, gear menu, Paragon drawer | a corner or an edge | out of the way |
| Card reader on touch, loading and error pages | the whole screen | nothing else is to be seen |

## The survey behind it (December 2026)

Middles on a 1440 px wide screen, before:

| Centered on | Side window open | Closed | Which popups | Why it was so |
|---|---|---|---|---|
| The board, by the canvas's container | 576 | 702 | messages, consent, pause, priority, initiative, negate, card choice, keep one, resurrect, Reserve exchange, opponent left, waiting for an answer, rematch | the first online version (#95), copied since |
| The board, by a copy of the side window's width | 576 | 702 | concede, leave, game over, deck search, zone browse, deck peek, deck exchange, opponent's piles | their scrim covers the turn bar, so they could not use the container. The width was written out in 10 places. They jumped to the new middle while the board was still sliding, and lay 24 px higher than the row above, or at the top |
| The play mat: the board without the piles | 472 | 597 | Lost Soul chooser, "Move anyway?" / "Play Anyway", "how many cards?" | #232 fixed "too far right" by going to the mat, and only for these three |
| The whole window | 720 | 720 | deck picker, "load a new deck?", end turn with a soul pending, thumbs up, "choose a card" banner, reconnecting, achievements | written without thinking of the side window |

Why earlier fixes did not stick: each one moved the popup that was reported (#232, #746) or the art (#762), and each left its own way of finding the middle behind for the next popup to copy.
