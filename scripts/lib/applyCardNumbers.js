// Applies scripts/data/card-numbers.json: the card number printed on each card
// of the sets that print one, read off the card images (Dec 2026) and checked
// against the "#" column of the community "Redemption Card List" sheet.
// Upstream carddata.txt has no numbers; a forge-released row brings its own.
//
// Keyed "name|set", the identity /admin/catalog overrides use. Those are
// applied after this, so a number fixed there wins. Mutates rows in place;
// every problem comes back as an error for the caller to stop on.

// "93" or "L1", the rule /admin/catalog holds a card number to.
const CARD_NUMBER = /^[A-Za-z]*\d+$/;

function applyCardNumbers(cards, data) {
  const numbers = data && data.numbers && typeof data.numbers === 'object' ? data.numbers : {};
  // A shadowed name|set would take the number silently on one row only.
  const DUP = Symbol('dup');
  const byKey = new Map();
  for (const c of cards) {
    const k = `${c.name}|${c.set}`;
    byKey.set(k, byKey.has(k) ? DUP : c);
  }
  const errors = [];
  let applied = 0;
  for (const [key, number] of Object.entries(numbers)) {
    const row = byKey.get(key);
    if (!row) {
      errors.push(`no catalog card "${key}"`);
      continue;
    }
    if (row === DUP) {
      errors.push(`"${key}" matches more than one catalog row`);
      continue;
    }
    if (typeof number !== 'string' || !CARD_NUMBER.test(number)) {
      errors.push(`"${key}": ${JSON.stringify(number)} is not a card number`);
      continue;
    }
    const own = (row.number || '').trim();
    if (own !== '' && own !== number) {
      errors.push(`"${key}" already carries number ${own}`);
      continue;
    }
    row.number = number;
    applied++;
  }
  return { applied, errors };
}

module.exports = { applyCardNumbers };
