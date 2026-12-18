# Artifacts that are active on another card

Goldfish and online games. Approved 2026-12-15. Changed 2026-12-16 after Tim
played it: holders take only what they say they hold, and a held card sits in
front of its holder.

## Why

Artifacts are often active somewhere other than the Artifact pile: a temple
Artifact on The Tabernacle, two Covenants on Book of the Covenant, King's
Signet Ring on a king of Judah. To the app these were only cards that happened
to overlap, so the Organize button filed the Artifact with the others, and
dragging the temple left its Artifact behind (reported by a player 2026-12-15).

## Behaviour

- Drop an Artifact, Covenant or Curse on a card that can have one active on it
  and it attaches: in front of the holder, down and to the right, so the holder's
  name still shows at the back. It moves with the holder, is kept by Organize,
  and has the same unlink button as a weapon. A weapon still goes behind its
  Warrior, up and to the left.
- At the right or bottom edge of Territory the held card stops at the edge, as
  long as some of the holder still shows.
- A face-down Artifact dropped on a holder turns face up and attaches. If it
  already lay over that holder it was only nudged, and stays face down.
- I Am Refuge is a Covenant and a weapon. On a character it follows the weapon
  rules; on Book of the Covenant it is a Covenant.
- Dragging an attached Artifact off its holder unattaches it where it lands,
  with whatever is on it still on it. Weapons still need the unlink button.
- Turning an attached Artifact face down unattaches it (REG: a deactivated
  Artifact returns to the Artifact pile), so Organize then puts it in the pile.
  Anything attached to it comes off too.
- Who can hold one:
  - Cards that say so: "Holds a Temple Artifact", "Holds a black Curse",
    "May activate Unholy Writ on this evil card". Read from the identifier line,
    so new cards work without a code change.
  - A few printings that say it elsewhere, listed by name in the rules file.
  - The card an Artifact names in "May be activated on …" (David's Harp on a
    David, Pitch and Gopher Wood on Noah's Ark). When it describes a character
    instead ("your king of Judah"), any character will do.
- What each one holds is checked against its wording: the kind of card, its
  brigade, "single-brigade", the Genesis chapter, an idol, or a title. An
  Artifact that doesn't fit is not attached and lands in Territory.
- Temples follow the ORDIR's lists of Tabernacle, Temple (Solomon's),
  Zerubbabel's, Herod's and Heavenly Temple Artifacts, because older printings
  are missing labels. A card newer than the lists goes by its own label. The
  first Zerubbabel's Temple follows its printed wording: any Temple Artifact but
  the Ark and the Tables of the Law.
- How many: one, unless the card says otherwise (Book of the Covenant two, The
  Fall of Man any number). Weapons count separately, so David can carry a
  sword and have his Harp on him.
- Book of the Covenant keeps its Covenants when it goes on a temple, and all
  of them stay visible.

## Approaches

- **Attach like a weapon (chosen).** The link, the drawing and the unlink
  button already exist for any two cards; only the drop rule was limited to
  weapons.
- **Let Organize guess from overlap.** No server change, but a crowded
  Territory would guess wrong and moving the temple would still leave the
  Artifact behind.
- **A right-click "Attach to…" menu.** Precise, but few people would find it.

## How

- `spacetimedb/src/attachRules.ts`: pure rules (what is an Artifact, what and
  how many a card can hold), used by both canvases. The server checks only how
  many: a Forge card's details are blank there. When a new ORDIR comes out,
  update `TEMPLE_ARTIFACTS` and `IDOLS_BY_TITLE`.
- `attach_card`: the limit of one attached card becomes one weapon or Site,
  plus the holder's Artifact limit. No schema change.
- `flip_card` / `FLIP_CARD`: the face-down rule above.
- `app/goldfish/utils/equipLayout.ts`: chains (Covenant on Book on temple) are
  flattened into one fan on the bottom card, weapons behind and Artifacts in
  front.
- `arrangeTerritory`: slots in the right-hand block reserve room for attached
  cards, as character slots already did. Face-down Artifacts tuck under an
  Artifact that has nothing on it.

## Enhancements placed on a card (added 2026-12-17)

Territory-class Enhancements that say "Place on …" (45 titles: the Fruits of
the Spirit, the Armor of God, Image of Jealousy, Examining the Scriptures…)
attach the same way. Tim asked for these, and for the ones that go on an
opponent's card, on 2026-12-17.

- Drop one on the kind of card it names and it attaches, tucked behind that
  card like a weapon. In Territory, in the battle, or on a Lost Soul in Land of
  Bondage (Goldfish: Territory only).
- No limit: a Hero can wear all six Armor pieces, and a weapon and an Artifact
  besides.
- What is checked: the kind of card (character, Lost Soul, Artifact, Fortress),
  and the name when the card gives one (Abraham, Isaiah, Solomon's Temple).
  Brigade, testament, alignment, "your", king, magician and the like are left
  to the players. The table doesn't track a conversion or a gained brigade, so
  checking them would refuse a legal play (Coming of the Spirit gives clay,
  then a Fruit goes on).
- On an opponent's card (Image of Jealousy, Destructive Sin, Overlooked
  Ordinances) it moves to their side with that card. Either player can take it
  off: by dragging it away, or the holder with the unlink button. It goes back
  to its real owner's piles, like any card that changed sides.
- A card taken across the table from Territory to Territory brings what is on
  it (Nicolaitan's Teaching: "Place on that Hero: Take Hero to your territory").
- Dragging one off its card unattaches it, as with an Artifact.
- Other "Place on" Enhancements, the ones without Territory class, are played
  in battle and are not attached.
- In a Forge playtest game the server can't read a card's words, so the limit
  and the kind of card are checked by the table alone.
- Battle totals. An Enhancement's numbers are for the character that used it
  (REG, Use), and a placed card that follows its card into battle was not
  played (REG, Temporary Control). So one that came in on its card from
  Territory adds nothing; one played during the battle adds its numbers for
  the player who played it, even when it sits on the other side's Hero.

How: `placedOnWhat`, `goesOnAsPlaced` and `attachKind` in `attachRules.ts`;
`attach_card` moves the card to the holder's side; `gameCardIsPlaced` and
`placedHostsFor` in `equipClass.ts` decide the drop on both canvases;
`placedCardForTotals` in `battleMath.ts` for the totals.

## A card that leaves takes what is on it (added 2026-12-18)

Tim, 2026-12-18: "if a hero with a weapon is discarded, that weapon should also
be discarded". Before this, only a capture from Territory did that; any other
way out left the weapon or placed card lying on the table, unattached.

- A card that leaves the table (discarded, banished, rescued, back to a hand,
  deck or Reserve) or is captured to a Land of Bondage, from Territory or from
  battle, sends what is on it to the discard pile: its weapon, the Enhancements
  placed on it, the Artifacts it holds, and whatever is on those.
- Each goes to its real owner's pile, so an Enhancement an opponent placed goes
  back to them.
- A Site stays when its Lost Soul is rescued, unattached: the soul was in it.
- The same when the card and what is on it move as one group. The table sends
  a dragged Hero with what is on it as one batch, so a Hero dragged to the hand
  goes to the hand and its weapon to the discard pile. A Hero and its weapon
  picked by hand as a pair behave the same way; the table can't tell the two
  apart.
- Into or out of battle, and across to the other Territory, nothing changes:
  what is on the card comes along.

How: `moveDiscardsWhatIsOnIt` and `cardsDiscardedWith` in `playField.ts`, used
by the server's `discardWhatWasOn` (every reducer that takes a card off the
table) and by the Goldfish reducer's helper of the same name.

## Later, not in this change

- Fortresses that hold characters or Enhancements (29 titles): most hold
  several, so they need their own look.
- Sites that hold an Artifact (Golgotha, Damascus, Chorazin) while they are in
  Land of Bondage.
