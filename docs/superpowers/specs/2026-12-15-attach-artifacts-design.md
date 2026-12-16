# Artifacts that are active on another card

Goldfish and online games. Approved 2026-12-15.

## Why

Artifacts are often active somewhere other than the Artifact pile: a temple
Artifact on The Tabernacle, two Covenants on Book of the Covenant, King's
Signet Ring on a king of Judah. To the app these were only cards that happened
to overlap, so the Organize button filed the Artifact with the others, and
dragging the temple left its Artifact behind (reported by a player 2026-12-15).

## Behaviour

- Drop an Artifact, Covenant or Curse on a card that can have one active on it
  and it attaches, the way a weapon attaches to a Warrior: tucked behind with
  its name showing, moving with the holder, kept by Organize, with the same
  unlink button.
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
  - Any character, for an Artifact that says "May be activated on …"; or the
    card it names (Pitch and Gopher Wood on Noah's Ark).
- How many: one, unless the card says otherwise (Book of the Covenant two, The
  Fall of Man any number). Weapons count separately, so David can carry a
  sword and have his Harp on him.
- The game does not check that the Artifact belongs there. Players do.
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

- `spacetimedb/src/attachRules.ts`: pure rules (what is an Artifact, how many a
  card can hold), used by the server and both canvases.
- `attach_card`: the limit of one attached card becomes one weapon or Site,
  plus the holder's Artifact limit. No schema change.
- `flip_card` / `FLIP_CARD`: the face-down rule above.
- `app/goldfish/utils/equipLayout.ts`: chains (Covenant on Book on temple) are
  flattened into one fan behind the bottom card.
- `arrangeTerritory`: slots in the right-hand block reserve room for attached
  cards, as character slots already did. Face-down Artifacts tuck under an
  Artifact that has nothing on it.

## Later, not in this change

- Enhancements that say "Place on…" (about 90 titles): same look, but they are
  often played in battle and need their own rule for when they attach.
- Fortresses that hold characters or Enhancements (29 titles): most hold
  several, so they need their own look.
- Sites that hold an Artifact (Golgotha, Damascus, Chorazin) while they are in
  Land of Bondage.
