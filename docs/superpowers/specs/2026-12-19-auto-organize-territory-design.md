# Auto Organize your Territory

Online games only. Asked for 2026-12-19 ("a toggle, off by default… stuff
played to territory will automatically be moved around accordingly"). The
behaviour below is my reading of that; none of it was reviewed before building.

## Behaviour

- "Auto Organize On / Off" in the in-game gear menu. Off by default. The
  choice is remembered on the device.
- While it is on, my own Territory keeps itself in the layout the Organize
  button gives: a card played there glides to its place, and the others close
  up when one leaves.
- It follows the table, not the event: any Territory that is not in Organize
  order is put in it. So a card dragged to another spot inside Territory does
  not stay there. It goes to the end of its row, because dragging a card makes
  it the newest one.
- Nothing moves while a card is being dragged, or while the battle band is open
  (the whole Battle Phase). The Territory is laid out once the battle is over,
  as in a lesson.
- Only my Territory, and only from my screen. The opponent's Territory is
  theirs to switch on. Not for spectators; lessons already do this themselves.
- Nothing is written to the game log. The Organize button stays.

## Approaches

- **Lay out whenever the Territory is out of order (chosen).** The rule the
  lessons already use (`app/learn/runner/territoryTidy.ts`), so there is one
  idea of "organized" and a reload has nothing to remember.
- **Lay out only when a card comes in or leaves.** A card placed by hand would
  stay until the next card arrived, then jump. Harder to predict.
- **Do it on the server, inside every move.** The layout depends on the screen
  (zone shape, card size), which the server does not know.

## How

- `useAutoOrganizeSetting` (localStorage `play-auto-organize`). The server is
  never told.
- `app/play/utils/autoOrganize.ts`, pure and tested: given the button's layout
  and where the cards lie, hands back the layout to send or nothing. It does not
  ask again while the Territory lies exactly as it did at the last send, and it
  gives up on a layout sent three times within five seconds (the same seat open
  in a second window of another shape would otherwise trade layouts for ever).
- `MultiplayerCanvas` asks it 200 ms after the table last changed.
- New reducer `organize_my_territory`. The button's `move_cards_batch` moves
  whatever ids it is given into Territory; an automatic layout worked out a
  moment before a card was discarded would pull that card back. The new reducer
  repositions only cards still in my Territory and skips the rest. It shares
  `layOutTerritoryCards` with `organize_opponent_territory`.
