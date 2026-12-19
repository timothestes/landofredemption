# Paragon December 2026 update

Approved by Tim in chat, 2026-12-15. Sources: "Paragon Format Rules" v1.3 (December 2026), 70 card images
("Dec 2026 release versions") and the printable "Paragon Format Paragons" PDF, all from Kurt Hake.

## What changes

- **70 Paragons replace the 42.** 30 are new, 40 are redone, Abishai and Claudia are gone.
- **Requirements are minimums, not exact counts.** Each Paragon has four: one good brigade, a pair of good brigades,
  one evil brigade, a pair of evil brigades. Moses: at least 10 White, 8 Clay and/or Gold, 9 Brown, 7 Gray and/or
  Pale Green, across deck and Reserve. There is no neutral count and no "other good" / "other evil".
- **How a card counts** (rules p.2 and p.4): a card may count toward several requirements, but only once toward each.
  A rainbow card is all seven good brigades or all six evil ones. A two-sided card ("Green (Pale Green)") counts for
  both sides (our reading; the rules don't name this case).
- **Reserve must be exactly 10.** The site allowed fewer.
- The sets and promo list already match v1.3, except Son of God [Knock], which is not in the catalog yet. Promos identical to a legal card were missing and are now allowed (`PARAGON_IDENTICAL_PROMOS`, added 12/16), along with five near-identical ones Tim ruled legal.

## Decisions

- **Saved decks are left alone** ("Leave em"): no recheck of stored verdicts, no notice. The deck builder counts an
  opened deck against the new numbers, and a re-save stores a new verdict.
- **Abishai and Claudia** can't be picked. Their two old images stay, for the 5 private decks that use them.
- **The numbers come from the cards.** Kurt's spreadsheet still holds the old 42, so `make update-paragons`, its script
  and its CSV go away, and the data becomes a hand-kept file. Every brigade was checked against its badge colour.
- **The server deck check makes the Paragon checks too** (closes #871): Paragon chosen, brigades, no Lost Souls, at most
  7 Dominants. A caller that doesn't know the deck's Paragon gets a warning, not an error.
- **Images** become WebP at 1400x1000 under a new file name, so the year-long image cache can't show the old cards.
  Eleven old PNGs stay: two published articles ("The 12 Paragons of Christmas" and the Esther decklist) show them, and
  are about those versions.
- **The rules PDF and the printable PDF** go to Blob under new names and the links move. The old files stay up.
- **A Paragon list pasted into the PDF generator** gets no legal seal: the text doesn't name a Paragon, so its brigades
  can't be checked.
- **Not touched:** online play, the 21 Soul Deck cards, 3 to 5 player games.

## Approaches

1. **Read the numbers off the cards into a file in the repo.** Picked: works today and can't drift back.
2. Wait for Kurt to update the spreadsheet and keep the download. Blocks the release on someone else, and the sheet's
   columns (primary, other, neutral) don't fit the new rules.
3. Keep the brigade checks in the builder only. Smaller, but a tournament would still pass an illegal Paragon deck.
