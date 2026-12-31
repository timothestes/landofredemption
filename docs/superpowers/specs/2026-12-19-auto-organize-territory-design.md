# Auto Organize your Territory

Online games only. Asked for 2026-12-19 ("a toggle, off by default… stuff
played to territory will automatically be moved around accordingly"). The
first build was my reading of that, with no review. Tim then asked for it to
work during battle and raised Enhancements played on a character; an adversary
advised on the latter.

## Behaviour

- "Auto Organize On / Off" in the in-game gear menu. On by default since
  2026-12-31 (Tim); off before that. The choice is remembered on the device
  once the player makes one.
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
- A face-up Enhancement or Dominant lying on another card stays on that card
  (2026-12-19, Tim: a Territory-class Enhancement is played on a character
  until it resolves, so it must not be moved away at once; REG glossary,
  "Territory Class Enhancement": "played on a character they control in
  territory… discarded when their abilities are complete, unless otherwise
  specified"). It keeps its place on the card, moves with it when the layout
  moves that card, and is painted on top. The player discards it, or drags it
  off, by hand.
- "Lying on" means covering at least a quarter of a card that is painted below
  it and has a place of its own: the same quarter that makes a dropped weapon
  attach, though here the card it covers most wins, and with the battle band
  open it is judged at full card size, not as drawn. Any card will do, not
  only characters (a Dominant placed on a Temple). It also holds for an
  Enhancement that is a character as well.
- It moves with the card only when the layout moves that card. A card the
  player drags becomes the newest, so it is painted above the Enhancement,
  which is then on open table and goes to its row.
- One lying on open table gets a place in the layout like any other card, so
  later cards flow around it. That is where the "Place in territory" cards
  live (43 Territory-class titles, about 5 Dominants; REG, Place: "placed cards
  remain where they are placed indefinitely").
- When the card under it leaves Territory (to battle, to the discard pile), it
  is on open table and goes to its row, unless it also covers a quarter of
  another card, which it then stays on.
- A face-down one goes in the pile like any face-down card, so the pile says
  nothing about what is in it.
- Only my Territory, and only from my screen. The opponent's Territory is
  theirs to switch on. Not for spectators; lessons already do this themselves.
- Nothing is written to the game log. The Organize button on my own Territory
  shows only while this is off (2026-12-31, Tim). The one on the opponent's
  Territory stays.

## Approaches

- **Lay out whenever the Territory is out of order (chosen).** The rule the
  lessons already use (`app/learn/runner/territoryTidy.ts`), so there is one
  idea of "organized" and a reload has nothing to remember.
- **Lay out only when a card comes in or leaves.** A card placed by hand would
  stay until the next card arrived, then jump. Harder to predict.
- **Do it on the server, inside every move.** The layout depends on the screen
  (zone shape, card size), which the server does not know.

For Enhancements played on a character (Tim asked for an adversary's advice;
the first two rows are what it recommended and what it replaced):

- **Stay on the card it lies on, and move with it (chosen).** Client only, and
  only for players with Auto Organize on.
- **Leave every loose Enhancement and Dominant where it was put (built first,
  dropped).** No place is held for such a card, so the next character played
  can be laid under it, and the "Place in territory" cards would sit wherever
  they landed all game.
- **Attach any Enhancement dropped on a character until it is discarded.** The
  server already allows it, but an attached card is drawn tucked behind its
  host, so the opponent cannot read a card that is being played; only one fits
  on a host; and it changes the table for every player.
- **Move it after a delay, or at the next phase.** There is no signal for "it
  has resolved", so any delay is a guess.
- **Organize everything at once (the first build).** The card leaves its
  character 200 ms after it is played.

## How

- `useAutoOrganizeSetting` (localStorage `play-auto-organize-choice`, written only
  when the player toggles). The first key, `play-auto-organize`, saved "off"
  for everyone who opened a game, so it cannot tell who chose off and is no
  longer read. The server is never told.
- `app/play/utils/autoOrganize.ts`, pure and tested. `arrangeAround` is the
  layout: `arrangeTerritory` for the cards with a place of their own, then the
  cards lying on them, each moved as far as its card moved and sent last so
  the server paints it on top. A test lays a crowded Territory out again and
  again, at a desktop's and a landscape phone's sizes, and checks it settles.
- `makeAutoOrganizer` in the same file: given that layout and where the cards
  lie, hands back the layout to send or nothing. It does not ask again while
  the Territory lies exactly as it did at the last send, and it stops after six
  sends in five seconds (the same seat open in a second window of another shape
  would otherwise trade layouts for ever).
- `MultiplayerCanvas` asks it 200 ms after the table last changed.
- New reducer `organize_my_territory`. The button's `move_cards_batch` moves
  whatever ids it is given into Territory; an automatic layout worked out a
  moment before a card was discarded would pull that card back. The new reducer
  repositions only cards still in my Territory and skips the rest. It shares
  `layOutTerritoryCards` with `organize_opponent_territory`.

## The battle (2026-12-31)

Tim picked the layout from sketches: each character with its Enhancements
beside it, going outward, and Win Battle and End Battle in the middle above
the totals. Two UX critics then went at it, mostly at crowded battles.

- **Drawn, not moved.** Each screen lays out both sides for itself, by its own
  setting. A layout sent to the server, as in Territory, would need one author
  for a borrowed character, would use up an Undo, and would be spaced for the
  sender's screen: a card is 7.8% of the battle's width on a phone and 6.6% on
  a computer.
- **Who an Enhancement is with** is where it was dropped: the nearest character
  on that side. It is stored as a place on that character, so it needs no new
  column. When the character leaves, the Enhancement goes to the outer end,
  never to a neighbour.
- **Crowded:** Enhancements slide under each other first, then the characters'
  groups, then everything, down to the strip with the numbers. The side's
  newest card stays whole. Up to 14 cards a side fit on a computer and a phone.
  Not chosen: shrinking (a phone's cards are 56 px wide), a second row (no
  height for it), piles (they hide cards players must read) and fanning out
  under the pointer (targets that move).
- **The middle belongs to neither side.** A new card dropped on the buttons goes
  to its owner's side; one already in battle changes sides only when dropped
  clear of them. The buttons fade and let presses through during a drag and for
  a moment after it.
- A card dropped back by its own character stays where it was; the order is the
  order the cards came in.
