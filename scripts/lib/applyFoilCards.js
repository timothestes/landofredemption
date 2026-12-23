// Applies scripts/data/foil-cards.json: marks the cards that were also printed
// in foil (hasFoil) and those printed only in foil (foilOnly). Upstream carddata.txt doesn't say; a forge-released row brings its
// own. Keyed "name|set" like card-numbers.json. Mutates rows in place; every
// key that isn't exactly one catalog card comes back as an error for the
// caller to stop on.

function applyFoilCards(cards, data) {
  const errors = [];
  const keys = [
    ...((data && data.cards) || []).map((key) => [key, 'hasFoil']),
    ...((data && data.foilOnly) || []).map((key) => [key, 'foilOnly']),
  ];
  for (const [key, field] of keys) {
    const rows = cards.filter((c) => `${c.name}|${c.set}` === key);
    if (rows.length !== 1) {
      errors.push(`"${key}" matches ${rows.length} catalog cards, not 1`);
      continue;
    }
    rows[0][field] = true;
  }
  return { applied: keys.length - errors.length, errors };
}

module.exports = { applyFoilCards };
