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
- Nothing moves while a card is being dragged.
- It works during the Battle Phase too (changed 2026-12-19 after Tim asked why
  not; the first build waited for the battle to end, as a lesson does, and
  there was no good reason to).
- A loose, face-up Enhancement or Dominant stays where it was put (added
  2026-12-19, Tim: a Territory-class Enhancement is played on a character until
  it resolves, so it must not be moved away at once). The cards around it are
  laid out as if it were not there, and it is kept painted on top of them. The
  Organize button still gathers it into the row, and Auto Organize then leaves
  it there. It does not follow the character if that character is moved. A
  face-down one goes in the pile like any face-down card, so the pile says
  nothing about what is in it.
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

For Enhancements played on a character:

- **Leave loose Enhancements and Dominants where they are put (chosen).** No
  new rules about what attaches to what, and nothing to time.
- **Attach any Enhancement dropped on a character until it is discarded.** It
  would follow the character, but it changes the table for everyone, not only
  with Auto Organize on, and needs a server rule. A possible follow-up.
- **Move it after a delay, or at the next phase.** There is no signal for "it
  has resolved", so any delay is a guess.

## How

- `useAutoOrganizeSetting` (localStorage `play-auto-organize`). The server is
  never told.
- `app/play/utils/autoOrganize.ts`, pure and tested: given the button's layout
  and where the cards lie, hands back the layout to send or nothing. It does not
  ask again while the Territory lies exactly as it did at the last send, and it
  gives up on a layout sent three times within five seconds (the same seat open
  in a second window of another shape would otherwise trade layouts for ever).
- `MultiplayerCanvas` asks it 200 ms after the table last changed.
- `staysWherePut` in the same file says which cards are left alone. The canvas
  takes them out of the layout and adds them back at the end with their own
  positions, so the server paints them last.
- New reducer `organize_my_territory`. The button's `move_cards_batch` moves
  whatever ids it is given into Territory; an automatic layout worked out a
  moment before a card was discarded would pull that card back. The new reducer
  repositions only cards still in my Territory and skips the rest. It shares
  `layOutTerritoryCards` with `organize_opponent_territory`.
