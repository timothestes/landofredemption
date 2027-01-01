// Generates lib/cards/deckSearchAbilities.ts and its spacetimedb copy from
// carddata text. For every "search deck for X", "take/play/add X from deck" and
// "exchange this card with X from deck" clause it parses X into DeckCardMatch
// alternatives, or flags it (anything needing rules judgement is skipped). It
// counts how many pool cards each alternative matches, so typos and dead
// filters show up, and refuses to write a filter that matches nothing.
//
//   node scripts/generate-deck-search-abilities.mjs [review.json]
//
// review.json (optional) gets every clause with its parse and flags.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cardsPath = `${repoRoot}/lib/cards/generated/cardData.json`;
const registryPath = `${repoRoot}/lib/cards/cardAbilities.ts`;
const outPath = process.argv[2] ?? null;
const cards = JSON.parse(readFileSync(cardsPath, 'utf8'));
const regSrc = readFileSync(registryPath, 'utf8');
const registered = new Map();
for (const m of regSrc.matchAll(/^\s{2}(['"])(.+?)\1:\s+\[(.*)$/gm)) registered.set(m[2], [...m[3].matchAll(/type: '([a-z_]+)'/g)].map((t) => t[1]));

// ---------- vocab ----------
const BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', 'I Samuel', 'II Samuel', 'I Kings', 'II Kings', 'I Chronicles', 'II Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalm', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', 'I Corinthians', 'II Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', 'I Thessalonians', 'II Thessalonians', 'I Timothy', 'II Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', 'I Peter', 'II Peter', 'I John', 'II John', 'III John', 'Jude', 'Revelation'];
const BOOK_ALIASES = { gospel: ['Matthew', 'Mark', 'Luke', 'John'], psalms: ['Psalm'], samuel: ['I Samuel', 'II Samuel'], kings: ['I Kings', 'II Kings'], chronicles: ['I Chronicles', 'II Chronicles'] };
const TYPES = [
  ['evil characters', ['Evil Character']], ['evil character', ['Evil Character']],
  ['lost souls', ['Lost Soul']], ['lost soul', ['Lost Soul']],
  ['heroes', ['Hero']], ['hero', ['Hero']], ['characters', ['character']], ['character', ['character']],
  ['enhancements', ['Enhancement']], ['enhancement', ['Enhancement']], ['ge', ['GE']], ['ee', ['EE']],
  ['fortresses', ['Fortress']], ['fortress', ['Fortress']], ['sites', ['Site']], ['site', ['Site']],
  ['cities', ['City']], ['city', ['City']], ['artifacts', ['Artifact']], ['artifact', ['Artifact']],
  ['dominants', ['Dominant']], ['dominant', ['Dominant']], ['curses', ['Curse']], ['curse', ['Curse']],
  ['covenants', ['Covenant']], ['covenant', ['Covenant']], ['cards', []], ['card', []],
];
const BRIGADES = ['pale green', 'white', 'black', 'silver', 'green', 'purple', 'gold', 'clay', 'red', 'teal', 'blue', 'brown', 'orange', 'crimson', 'gray', 'grey'];
const CLASSES = [['weapons', 'Weapon'], ['weapon', 'Weapon'], ['warriors', 'Warrior'], ['warrior', 'Warrior'], ['cloud', 'Cloud'], ['*', 'Star']];
// Character traits: when no type is printed, these mean a character.
const CHAR_TRAITS = ['king of israel', 'king of judah', 'son of jacob', 'flood survivor', 'angel', 'demon', 'king', 'prophet', 'priest', 'disciple', 'apostle', 'judge', 'musician', 'heretic', 'magician', 'sadducee', 'pharisee', 'antediluvian', 'postexilic', 'patriarch', 'missionary', 'thief', 'giant', 'egyptian', 'philistine', 'moabite', 'canaanite', 'babylonian', 'roman', 'assyrian', 'persian', 'syrian', 'edomite', 'greek', 'samaritan', 'animal', 'lion', 'herod'];
const OTHER_TRAITS = ["solomon's temple", 'armor of god', 'tabernacle artifact', 'temple artifact', 'priestly artifact', 'heavenly temple artifact', 'heavenly temple', 'involves music', 'involve music', 'nativity', 'idol', 'temple', 'tabernacle', 'wilderness', 'corinth', 'joppa', 'empty tomb', 'samaria'];
// Words that make a target a judgement call — skip the clause.
const JUDGEMENT = /\b(male|female|royal|meek|generic|multi-brigade|single color|matching|random|toughness|strength|except|ability|depicting|dual icon|healing|X|reserved|from hand|of your choice|teal|child of|grim reaper|set-aside|reference|both of)\b|^(?:it|one|them|this card)$/i;
// Card-name lookup. Keys are lowercased names with set suffixes stripped, plus
// each half of a dual name ("Whirlwind / Everlasting Ground" → "whirlwind").
const CARD_BASE = new Map();
const base = (n) => n.replace(/[’‘]/g, "'").replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const display = (n) => n.replace(/[’‘]/g, "'").replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+/g, ' ').trim();
for (const c of cards) {
  CARD_BASE.set(base(c.name), display(c.name));
  for (const half of display(c.name).split(' / ')) if (!CARD_BASE.has(half.toLowerCase())) CARD_BASE.set(half.toLowerCase(), half);
}
function lookupName(alt) {
  const s = alt.trim().replace(/^["'“”]+|["'“”]+$/g, '').replace(/[“”]/g, '').toLowerCase();
  if (CARD_BASE.has(s)) return CARD_BASE.get(s);
  if (s.startsWith('the ') && CARD_BASE.has(s.slice(4))) return CARD_BASE.get(s.slice(4));
  return null;
}

// ---------- pool matcher (mirror of the runtime rule, for validation) ----------
// A Covenant is also a good Enhancement and an Artifact, a Curse an evil
// Enhancement and an Artifact, a City a Fortress and a Site (REG).
const ALSO_TYPES = { Covenant: ['GE', 'Artifact'], Curse: ['EE', 'Artifact'], City: ['Fortress', 'Site'] };
const typeParts = (c) => c.type.split('/').map((s) => s.trim()).flatMap((p) => [p, ...(ALSO_TYPES[p] ?? [])]);
function typeOk(c, t) {
  const p = typeParts(c);
  if (t === 'character') return p.includes('Hero') || p.includes('Evil Character');
  if (t === 'Enhancement') return p.includes('GE') || p.includes('EE');
  return p.includes(t);
}
// A Dominant is always good or evil, so a Neutral one is a dual good/evil Dominant.
const dualDominant = (c, p) => p.includes('Dominant') && c.alignment === 'Neutral';
function alignOk(c, a) {
  const p = typeParts(c);
  if (a === 'good') return c.alignment === 'Good' || p.includes('GE') || p.includes('Hero') || dualDominant(c, p);
  if (a === 'evil') return c.alignment === 'Evil' || p.includes('EE') || p.includes('Evil Character') || dualDominant(c, p);
  return c.alignment === 'Neutral';
}
const REF_RE = /((?:I{1,3}|IV)\s+)?([A-Z][a-z]+(?: of [A-Z][a-z]+)?)\.?\s+(\d+)/g;
const refs = (r) => [...r.matchAll(REF_RE)].map((m) => ({ book: `${m[1] ? m[1].trim() + ' ' : ''}${m[2]}`, ch: Number(m[3]) }));
const NT = new Set(BOOKS.slice(BOOKS.indexOf('Matthew')));
function testamentOk(c, t) {
  if (/old testament/i.test(c.reference)) return t === 'OT';
  if (/new testament/i.test(c.reference)) return t === 'NT';
  return refs(c.reference).some((r) => BOOKS.includes(r.book) && (NT.has(r.book) ? 'NT' : 'OT') === t);
}
// "Good Gold" (RR2) is one brigade: good/evil are not brigade words.
const brigadeWords = (b) => new Set(b.toLowerCase().replace(/pale green/g, 'palegreen').split(/[^a-z]+/).filter((w) => w && w !== 'good' && w !== 'evil'));
const brigadeSet = (c) => brigadeWords(c.brigade);
const GOOD_BRIGADES = new Set(['blue', 'clay', 'gold', 'green', 'purple', 'red', 'silver', 'teal', 'white']);
const EVIL_BRIGADES = new Set(['black', 'brown', 'crimson', 'gold', 'gray', 'orange', 'palegreen']);
// One entry per side, in the order of the type halves. A two-sided card is
// stored as "Purple (Clay)". A Hero/Evil Character stored with no sides
// ("Purple/Brown") has its good brigades on the Hero and its evil ones on the
// Evil Character; Gold goes to the side with no other brigade, else it is good
// when listed first and evil when listed last.
function sideBrigades(c) {
  const s = c.brigade.match(/^([^()]+)\(([^()]+)\)\s*$/);
  if (s) return [s[1], s[2]].map(brigadeWords);
  const all = brigadeWords(c.brigade);
  const halves = c.type.split('/').map((h) => h.trim());
  if (halves.length !== 2 || !halves.includes('Hero') || !halves.includes('Evil Character')) return [all];
  const words = [...all];
  if (!words.every((w) => GOOD_BRIGADES.has(w) || EVIL_BRIGADES.has(w))) return [all];
  const good = words.filter((w) => w !== 'gold' && GOOD_BRIGADES.has(w));
  const evil = words.filter((w) => w !== 'gold' && EVIL_BRIGADES.has(w));
  if (all.has('gold')) {
    if (!good.length) good.push('gold');
    else if (!evil.length) evil.push('gold');
    else if (words[0] === 'gold') good.push('gold');
    else if (words[words.length - 1] === 'gold') evil.push('gold');
    else return [all];
  }
  if (!good.length || !evil.length) return [all];
  return halves.map((h) => new Set(h === 'Hero' ? good : evil));
}
// Optionally plural, never possessive ("Herod's Guard" is not a Herod).
const wordRe = (w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es)?\\b(?![’'])`, 'i');
const halfAligns = (c, h) => (h === 'Hero' || h === 'GE' ? ['good'] : h === 'Evil Character' || h === 'EE' ? ['evil'] : dualDominant(c, [h]) ? ['good', 'evil'] : [c.alignment.toLowerCase()]);
// Identifier minus "X = …" counting notes and "Holds …" notes — both name
// OTHER cards' traits ("Holds a Heavenly Temple Artifact" is not one).
const identText = (c) => c.identifier.replace(/[’‘]/g, "'").replace(/X\s*=[^,\]]*/g, '').replace(/\bholds?\b[^,\]]*/gi, '');
// A trait in the NAME counts unless it follows "of (the)": "Servants of the King" is not a king.
function nameHasTrait(name, t) {
  const re = new RegExp(wordRe(t).source, 'gi');
  for (const m of name.replace(/[’‘]/g, "'").matchAll(re)) if (!/\bof (?:the )?$/i.test(name.slice(0, m.index))) return true;
  return false;
}
const isCharacter = (c) => typeParts(c).some((h) => h === 'Hero' || h === 'Evil Character');
// A card "is" name N when its name (set suffix dropped), or either half of a
// dual name, is N or "N, <title>". For characters a title holding the whole
// name also counts (REG): "David the Psalmist", "Moses in Glory", "King Saul".
function nameIs(c, n) {
  const want = n.toLowerCase();
  return base(c.name).split(' / ').some((h) => h === want || h.startsWith(`${want},`)
    || (isCharacter(c) && (h.startsWith(`${want} `) || h === `king ${want}` || h.startsWith(`king ${want} `) || h.startsWith(`king ${want},`))));
}
function matchOne(c, m) {
  if (m.types && m.alignments) {
    // One type half must carry both the type and the alignment.
    if (!typeParts(c).some((h) => m.types.some((t) => typeOk({ type: h }, t)) && halfAligns(c, h).some((a) => m.alignments.includes(a)))) return false;
  } else {
    if (m.types && !m.types.some((t) => typeOk(c, t))) return false;
    if (m.alignments && !m.alignments.some((a) => alignOk(c, a))) return false;
  }
  if (m.exceptTypes && m.exceptTypes.some((t) => typeOk(c, t))) return false;
  if (m.testament && !testamentOk(c, m.testament)) return false;
  if (m.books) {
    const rs = refs(c.reference).filter((r) => m.books.includes(r.book));
    if (!rs.length) return false;
    if (m.chapters && !rs.some((r) => r.ch >= m.chapters[0] && r.ch <= m.chapters[1])) return false;
  }
  const wanted = m.brigades?.map((b) => b.toLowerCase().replace(' ', ''));
  if (wanted) { const s = brigadeSet(c); if (!wanted.some((b) => s.has(b))) return false; }
  // REG: a dual icon card ("Purple (Clay)", one brigade a side) is single-brigade
  // if the targeted identity has one brigade. That identity must be the brigade
  // asked for and, when the card lists a type per side, the type and alignment.
  if (m.singleBrigade) {
    const sides = sideBrigades(c);
    const halves = c.type.split('/');
    const perSide = sides.length > 1 && sides.length === halves.length;
    const single = sides.some((s, i) => {
      if (s.size !== 1 || s.has('multi') || (wanted && !wanted.some((b) => s.has(b)))) return false;
      if (!perSide) return true;
      const half = { type: halves[i] };
      return (!m.types || m.types.some((t) => typeOk(half, t)))
        && (!m.alignments || typeParts(half).some((h) => halfAligns(c, h).some((a) => m.alignments.includes(a))));
    });
    if (!single) return false;
  }
  if (m.cardClass && !c.class.split(/[,/]/).map((s) => s.trim()).includes(m.cardClass)) return false;
  if (m.traits && !m.traits.every((t) => wordRe(t).test(identText(c)) || nameHasTrait(c.name, t))) return false;
  if (m.unique && /\bgeneric\b/i.test(c.identifier)) return false;
  if (m.names && !m.names.some((n) => nameIs(c, n))) return false;
  if (m.exceptNames && m.exceptNames.some((n) => nameIs(c, n))) return false;
  if (m.nameIncludes && !m.nameIncludes.some((n) => c.name.toLowerCase().includes(n.toLowerCase()))) return false;
  if (m.human && (!isCharacter(c) || NON_HUMAN.has(c.name))) return false;
  if (m.underdeck && !hasUnderdeckAbility(c.specialAbility)) return false;
  // REG: meek = no special ability, or a dual icon card with a meek identity.
  if (m.meek && !/^$|\bMeek\.?$/i.test(c.specialAbility.trim())) return false;
  return true;
}
// REG (Topdeck and Underdeck): "underdeck", and the older "place/put under
// deck" and "return to bottom of deck". Not drawing from the bottom of deck,
// not being underdecked, not naming "an underdeck ability", and not protection
// from it ("Protect Joab from underdeck"), which is dropped before the test.
const UNDERDECK_EFFECT = /\bunderdeck(?!ed|\w*\s+abilit)|\b(?:place|put|return)\b[^.:]*?(?:\bunder|\b(?:to|on|at) (?:the )?(?:top (?:and\/or |or ))?bottom of) (?:[\w']+ ){0,2}?(?:deck|draw pile)\b/i;
const PROTECT_FROM = /\bprotect[^.;:]*?\bfrom\b[^.;:]*/gi;
const hasUnderdeckAbility = (text) => UNDERDECK_EFFECT.test(text.replace(/[’‘]/g, "'").replace(PROTECT_FROM, ''));

// ---------- humans (ORDIR 7.1) ----------
// "Humans are characters that are not angels, animals, demons, and symbolic
// characters." Non-human: a single-brigade silver Hero (every one is an angel)
// or single-brigade orange Evil Character (every one is a demon); a role tag
// in the identifier (Angel on a Hero, Demon or Animal on an Evil Character,
// Symbolic on either); or a name on ORDIR's angel / animal / demon / symbolic
// lists that carries neither — these are the only listed ones the first two
// miss. A name covers every printing: they are the same character.
const ORDIR_UNTAGGED_NON_HUMANS = [
  'Abaddon the Destroyer', 'Admiral', 'Bear', 'Beast from the Earth', 'Beast from the Sea', 'Controlling Demon',
  'Death & Hades', 'Demon in Armor', 'Evil Angel', 'Evil Spawn', 'Fallen Angel', 'Foul Spirit', 'Frog Demons',
  'King of Tyrus', 'Legion', 'Leviathan', 'Locust from the Pit', 'Lying Spirit', 'Messenger of Satan', 'Mighty Warrior',
  'Panic Demon', 'Possessing Demon', 'Prince of Greece', 'Prince of Persia', 'Prince of this World', 'Prince of Tyrus',
  'Red Dragon', 'Self', 'Strong Demon', 'The Serpent', 'Unclean Spirit', 'Wandering Spirit', 'Warrior in Training',
];
const singleBrigadeOf = (c, b) => { const s = brigadeSet(c); return s.size === 1 && s.has(b); };
// "Not Human, Not Demon" denies a role, so drop negated words first.
const roleTag = (c, w) => wordRe(w).test(identText(c).replace(/\bnot \w+/gi, ''));
function isNonHuman(c) {
  // ORDIR: "rare exceptions where a card represents a mixed group of beings and
  // has multiple roles" — Great Multitude is tagged "Human, Angel"; it is human.
  if (roleTag(c, 'human')) return false;
  const p = typeParts(c);
  if (p.includes('Hero') && (singleBrigadeOf(c, 'silver') || roleTag(c, 'angel'))) return true;
  if (p.includes('Evil Character') && (singleBrigadeOf(c, 'orange') || roleTag(c, 'demon') || roleTag(c, 'animal'))) return true;
  if (roleTag(c, 'symbolic')) return true;
  return ORDIR_UNTAGGED_NON_HUMANS.some((n) => base(c.name) === n.toLowerCase());
}
for (const n of ORDIR_UNTAGGED_NON_HUMANS) if (!cards.some((c) => isCharacter(c) && base(c.name) === n.toLowerCase())) throw new Error(`non-human name finds no character: ${n}`);
const NON_HUMAN = new Set(cards.filter((c) => isCharacter(c) && isNonHuman(c)).map((c) => c.name));

// ---------- target parser ----------
const LEAD = /^(?:a|an|another|any|one|two|three|up to (?:\d+|two|three|x)|\d+)\s+/i;
function parseAlt(alt, titleWords) {
  // Whole alternative is a card name ("Whirlwind", "A Child is Born", "Phinehas, the Useless").
  const named = !alt.includes('TITLEPH') && lookupName(alt);
  if (named) return { names: [named] };
  // "different" (Edomite/Persian): a same-name copy in deck would also show — rare, and Show all covers the reverse.
  let s = ` ${alt.replace(LEAD, '').toLowerCase().replace(/\bsingle-brigade\b/g, 'singlebrigade').replace(/\b(?:your|brigade|class|that|different)\b/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const m = {};
  const take = (re) => { const hit = s.match(re); if (hit) s = s.replace(re, ' '); return hit; };
  let t;
  if (take(/ titleph /)) m.nameIncludes = titleWords;
  if (take(/ unique /)) m.unique = true;
  if (take(/ good /)) (m.alignments ??= []).push('good');
  if (take(/ evil (?!characters? )/)) (m.alignments ??= []).push('evil');
  if (take(/ neutral /)) (m.alignments ??= []).push('neutral');
  if (take(/ humans? /)) m.human = true;
  if (take(/ singlebrigade /)) m.singleBrigade = true;
  if (take(/ ot /)) m.testament = 'OT';
  if (take(/ nt /)) m.testament = 'NT';
  for (const b of BRIGADES) if (take(new RegExp(` ${b} `))) (m.brigades ??= []).push(b === 'grey' ? 'Gray' : b.replace(/\b\w/g, (x) => x.toUpperCase()));
  for (const b of [...BOOKS].sort((a, z) => z.length - a.length)) {
    if ((t = take(new RegExp(` ${b.toLowerCase()}(?: (\\d+)-(\\d+))? `)))) { (m.books ??= []).push(b); if (t[1]) m.chapters = [Number(t[1]), Number(t[2])]; }
  }
  for (const [alias, list] of Object.entries(BOOK_ALIASES)) if (take(new RegExp(` ${alias} `))) (m.books ??= []).push(...list);
  for (const [w, cls] of CLASSES) if (s.includes(` ${w} `)) { s = s.replace(` ${w} `, ' '); m.cardClass = cls; }
  for (const tr of [...CHAR_TRAITS, ...OTHER_TRAITS].sort((a, z) => z.length - a.length)) {
    if (take(new RegExp(` ${tr}(?:s|es)? `))) (m.traits ??= []).push(tr === 'involve music' ? 'involves music' : tr);
  }
  for (const [w, ts] of TYPES) if (s.includes(` ${w} `)) { s = s.replace(` ${w} `, ' '); if (ts.length) (m.types ??= []).push(...ts); }
  // "a Genesis human", "a Canaanite human or Site": human is the head noun, a character.
  if (m.human && !m.types) m.types = ['character'];
  // A trait with no printed type is the head noun ("a king", "an idol"), not a
  // modifier — remember that, so a following "or weapon"/"or Curse" doesn't
  // inherit it. A character trait as head means a character.
  if (m.traits && !m.types && !m.cardClass) m.traitIsHead = true;
  // Same for a class with no printed type ("a weapon", "a warrior").
  if (m.cardClass && !m.types) m.classIsHead = true;
  if (m.cardClass === 'Warrior' && !m.types) m.types = ['character'];
  // ORDIR: only Artifacts (and Curses marked Idol) are idols; only Heroes are disciples.
  if (m.traits?.includes('idol') && !m.types) m.types = ['Artifact', 'Curse'];
  if (m.traits?.includes('disciple') && !m.types) m.types = ['Hero'];
  if (m.traits?.some((x) => CHAR_TRAITS.includes(x)) && !m.types) m.types = ['character'];
  // A bare "Temple" is a Fortress (one Site); "Temple Artifact"/"Temple priest" carry their own head.
  if (m.traits?.length === 1 && m.traits[0] === 'temple' && !m.types) m.types = ['Fortress', 'Site'];
  const left = s.replace(/\b(?:and|or|of|from|deck|to|hand|battle|play|it|in|put)\b/g, ' ').trim();
  return left ? { leftover: left, ...m } : m;
}

function parseTarget(target) {
  let clean = target
    .replace(/^.*?\byou may (?:take|play|add)\s+/i, '')
    .replace(/^if you have attacked this turn\)\s*/i, '')
    .replace(/^or (?:activate|equip)\s+/i, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/,?\s+or\s+(?=(?:[A-Z]\w+\s+)?(?:may|must)\b|draw\b|discard\b|exchange\b).*$/i, '')
    .replace(/\s+and (?:put|place|add|activate|play|band)\b.*$/i, '')
    .replace(/\s+to (?:battle|hand|play)\b.*$/i, '')
    .replace(/[,\s]+$/, '')
    .trim();
  // A whole-target card name may itself contain commas ("Phinehas, the Useless").
  // Looked up as printed — "up to 3 lions" is not the card named "Lions".
  const whole = lookupName(clean);
  if (whole) return { clean, parsed: [{ names: [whole] }], alts: [clean] };
  // "with 'X' (or 'Y') in the title" → placeholder, so its "or" doesn't split alternatives.
  let titleWords = null;
  clean = clean.replace(/\s+with\s+(.+?)\s+in (?:the|its) (?:title|name)/i, (_, inner) => {
    titleWords = inner.replace(/'s name$/i, '').split(/\s+or\s+/i).map((w) => w.replace(/["'“”]/g, '').replace(/'s name$/i, '').trim());
    return ' TITLEPH';
  });
  const alts = clean.split(/\s*,\s*(?:or\s+)?|\s+or\s+|\s+and\/or\s+|\s+and\s+(?=an?\s)/i).filter(Boolean);
  const parsed = alts.map((a) => parseAlt(a, titleWords));
  // What each alternative printed itself, before any sharing.
  const MODS = ['alignments', 'testament', 'brigades', 'singleBrigade', 'books', 'cardClass', 'traits'];
  const own = parsed.map((p) => new Set(MODS.filter((k) => p[k] !== undefined && !(k === 'traits' && p.traitIsHead) && !(k === 'cardClass' && p.classIsHead))));
  // Head noun shared backwards: "a Genesis or Exodus Fortress", "a good or
  // neutral Joshua card" — an alternative with no head borrows ONLY the next
  // one's head (its type; a class or trait only when that is the head), not
  // its modifiers: "a Genesis or cloud Hero" is a Genesis Hero or a cloud Hero.
  for (let i = parsed.length - 2; i >= 0; i--) {
    const p = parsed[i], n = parsed[i + 1];
    if (!p.types && !p.traits && !p.cardClass && !p.names && !p.nameIncludes && !/\bcards?\b/i.test(alts[i])) {
      if (n.types) p.types = n.types;
      if (n.traitIsHead) { p.traits = n.traits; p.traitIsHead = true; }
      if (n.cardClass && !n.types) p.cardClass = n.cardClass;
      // "a good or neutral Joshua card": the two contrast on good/neutral, so
      // the rest of the next one's modifiers (Joshua) belong to both.
      const contrast = [...own[i]].filter((k) => own[i + 1].has(k));
      if (contrast.length) {
        for (const k of own[i + 1]) {
          if (contrast.includes(k) || p[k] !== undefined) continue;
          p[k] = n[k];
          own[i].add(k);
          if (k === 'books' && n.chapters && !p.chapters) p.chapters = n.chapters;
        }
      }
      p.borrowedHead = true;
    }
  }
  // Modifiers shared forwards. A later alternative printed WITHOUT its own
  // article takes earlier modifiers it lacks:
  //  - a bare noun takes them all: "a Roman Site or Fortress";
  //  - after "<mods> X or Y <head>", the slot the two contrast on (books in
  //    "a gold Luke or John Hero") stays apart and the rest is shared (gold);
  //    with no shared slot ("a Genesis or cloud Hero") nothing is shared.
  // "a N.T. good Fortress or N.T. Site" (earlier one has its own head, later
  // one its own modifiers) shares nothing. A head-noun trait never carries.
  for (let i = 1; i < parsed.length; i++) {
    const p = parsed[i], prev = parsed[i - 1];
    if (p.names || prev.names || /^(?:a|an|the)\s/i.test(alts[i].trim())) continue;
    let carry;
    if (own[i].size === 0) carry = [...own[i - 1]];
    else if (prev.borrowedHead) {
      const contrast = [...own[i - 1]].filter((k) => own[i].has(k));
      carry = contrast.length ? [...own[i - 1]].filter((k) => !own[i].has(k)) : [];
    } else carry = [];
    for (const k of carry) {
      if (p[k] !== undefined) continue;
      p[k] = prev[k];
      if (k === 'books' && prev.chapters && !p.chapters) p.chapters = prev.chapters;
    }
  }
  for (const p of parsed) { delete p.traitIsHead; delete p.classIsHead; delete p.borrowedHead; }
  return { clean: clean.replace(' TITLEPH', titleWords ? ` with "${titleWords.join('" or "')}" in the title` : ''), parsed, alts };
}

// ---------- rule-defined groups (ORDIR 7.1) ----------
// Printed identifiers don't carry these groups reliably, so each trait is
// rewritten into what the rulings document defines it as.
const TABERNACLE_ARTIFACTS = ["Aaron's Staff", 'Altar of Burnt Offering', 'Altar of Incense', 'Ark of the Covenant', 'Book of the Covenant', 'Book of the Law', 'Holy of Holies', 'Lampstand of the Sanctuary', 'Pot of Manna', 'Table of Showbread', 'Tables of the Law', 'Temple Veil', 'The Bronze Laver', 'The Golden Lampstand'];
const TEMPLE_ARTIFACTS = [...TABERNACLE_ARTIFACTS, 'Golden Cherubim', 'Windows of Narrow Light'];
// ORDIR names these outright; most other printings carry the identifier.
const EXTRA_GROUP_NAMES = {
  wilderness: ['Caleb', 'Hur', 'Miriam', 'Moses', 'Spy', 'Generations of Priests', 'Ordained Priests', 'The Israelite Foremen', 'The Tribal Elders', 'Indentured Servant'],
  postexilic: ['Haggai', 'Joshua the High Priest', 'Malachi'],
  // The listed animals whose Patriarchs printings carry no tag.
  animal: ['Leviathan', 'The Serpent'],
  // ORDIR's Canaanite characters; most printings carry no identifier.
  canaanite: [
    'Ahimelek the Hittite', 'Ishmaiah the Gibeonite', 'King Hiram', 'Rahab', 'Uriah',
    'Abimelech', 'Adoni-bezek, Thumbless', 'Afflicting Spirit', 'Ahiman, Son of Anak', 'Arba, Greatest Anakim', 'Army of Jericho',
    'Basemath', 'Bera, King of Sodom', 'Canaan, the Cursed', 'Canaanite Wives', 'Concealed Canaanites', 'Doomed Canaanites',
    'Foreign Wives', 'Gibeonite Delegates', 'Hamor', 'Jabin, the Assembler', 'Jezebel', 'Judith', 'King Abimelech', 'King of Tyrus',
    "Lot's Daughters", "Lot's Wife", 'Og, King of Bashan', 'Prince of Tyrus', 'Shechem', 'Sheshai, Son of Anak', 'Sisera',
    "Sisera's Army", 'Talmai, Son of Anak', 'The Clashing King', 'The Crafty Gibeonites', 'The Five Kings', 'The Woman of Thebez',
    'Woman of Thebez', 'Zebul, the Fraud',
  ],
};
// ORDIR "Canaanite Site": the Sites it names (a Canaanite character is marked).
const CANAANITE_SITES = ['Canaan', 'Hebron', 'Hormah', 'Jericho', 'Pit of Dothan', 'Promised Land', 'Sodom', 'Sodom & Gomorrah'];
const without = (m, trait) => { const traits = (m.traits ?? []).filter((t) => t !== trait); const o = { ...m, traits }; if (!traits.length) delete o.traits; return o; };
function expandGroups(alts) {
  const out = [];
  for (const m of alts) {
    const t = m.traits ?? [];
    // Two of them (Hebron, Sodom & Gomorrah) are Cities — a City is also a Site (REG).
    if (t.includes('canaanite') && m.types?.length === 1 && m.types[0] === 'Site') out.push({ ...without(m, 'canaanite'), types: ['Site', 'City'], names: CANAANITE_SITES });
    else if (t.includes('tabernacle artifact')) out.push({ ...without(m, 'tabernacle artifact'), types: ['Artifact'], names: TABERNACLE_ARTIFACTS });
    else if (t.includes('heavenly temple artifact')) out.push({ ...without(m, 'heavenly temple artifact'), types: ['Artifact'], traits: ['heavenly temple'] });
    else if (t.includes('temple artifact')) out.push({ ...without(m, 'temple artifact'), types: ['Artifact'], names: TEMPLE_ARTIFACTS });
    else if (t.includes('angel')) {
      // Angels are Heroes: marked Angel, or single-brigade silver at face value. Demons never are.
      out.push({ ...m, types: ['Hero'] }, { ...without(m, 'angel'), types: ['Hero'], brigades: ['Silver'], singleBrigade: true, _x: true });
    } else if (t.includes('demon')) {
      // Demons: marked Demon, or single-brigade orange Evil Characters.
      out.push({ ...m, types: ['Evil Character'] }, { ...without(m, 'demon'), types: ['Evil Character'], brigades: ['Orange'], singleBrigade: true, _x: true });
    } else if (t.includes('king')) {
      // A king, emperor or pharaoh in the title.
      out.push(m);
      for (const k of ['emperor', 'pharaoh']) out.push({ ...without(m, 'king'), traits: [...(without(m, 'king').traits ?? []), k], _x: true });
    } else if (t.includes('antediluvian')) {
      // All flood survivors are antediluvians.
      out.push(m, { ...without(m, 'antediluvian'), traits: [...(without(m, 'antediluvian').traits ?? []), 'flood survivor'], _x: true });
    } else if (t.includes('nativity')) {
      // Nativity = Matthew 1:18–2, Luke 1–2.
      const rest = without(m, 'nativity');
      out.push(m, { ...rest, books: ['Luke'], chapters: [1, 2], _x: true }, { ...rest, books: ['Matthew'], chapters: [2, 2], _x: true });
    } else {
      out.push(m);
      for (const [g, names] of Object.entries(EXTRA_GROUP_NAMES)) if (t.includes(g)) out.push({ ...without(m, g), names, _x: true });
    }
  }
  return out;
}

// ---------- clause scan ----------
// A list of piles ("deck", "deck or discard pile", "hand, deck, Reserve or
// territory"); a clause counts only when the list includes the deck — the
// window shows the deck, the other piles stay manual.
// "A Reserve" is either player's: the item opens your own (an opponent's
// Reserve is theirs to show, through its own menu). "A deck" stays out — it
// means an opponent's deck.
const PILE = String.raw`(?:(?:(?:your|the|own)\s+)?(?:deck|draw pile|discard pile|Reserve|hand|territory)|a Reserve)`;
const PILES = String.raw`${PILE}(?:(?:,\s*(?:or\s+)?|\s+or\s+)${PILE})*`;
const CLAUSES = [
  { kind: 'search_deck', re: new RegExp(String.raw`\bsearch (${PILES}) for ([^.:;]+)`, 'gi'), target: 2, piles: 1 },
  { kind: 'search_deck', re: new RegExp(String.raw`\b(?:take|play|add|activate|equip)\s+((?:(?!\b(?:from|take|play|add|activate|equip)\b)[^.:;])+?)\s+from (${PILES})`, 'gi'), target: 1, piles: 2 },
  { kind: 'exchange_with_deck', re: new RegExp(String.raw`\bexchange (?:this (?:card|Hero)|it) with((?:(?!\b(?:from|in)\b)[^.:;])+?)\s+(?:from|in) (${PILES})`, 'gi'), target: 1, piles: 2 },
];
// Any icon marker starts a new ability: "(Star)", "(HE)", "(Hero)", "STAR:",
// "H:", "FORT:", "ART:", … or a dual card's " / " half.
const ABILITY_START = /(?=\((?:Star|Hero|[A-Z]{1,6})\)|\b[A-Z]{1,6}:|\s\/\s)/;
const isStar = (seg) => /^\s*(?:\(Star\)|STAR:)/.test(seg);
const entries = [];
for (const c of cards) {
  let text = c.specialAbility.replace(/\bO\.\s?T\./g, 'OT').replace(/\bN\.\s?T\./g, 'NT').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  // Split into ability segments, remembering which are (Star) / STAR.
  const segs = text.split(ABILITY_START);
  for (const seg of segs) {
    const star = isStar(seg);
    for (const cl of CLAUSES) {
      for (const hit of seg.matchAll(cl.re)) {
        // "from Reserve (or deck if you control a meek Lost Soul)": the deck is
        // allowed on a condition the player judges, as with any other condition.
        const after = seg.slice(hit.index + hit[0].length);
        const conditionalDeck = /^\s*\(or (?:from )?(?:your )?deck\b[^)]*\)/i.test(after);
        // The printed verb when the card equips what it finds: "equip a gold
        // weapon from deck", "take or equip a black weapon from Reserve",
        // "take X from deck (or equip it to this card)".
        const equip = /^equip\b/i.test(hit[0])
          ? (/\btake or\s*$/i.test(seg.slice(0, hit.index)) ? 'take or equip' : 'equip')
          : cl.kind === 'search_deck' && /^\s*\(or equip\b/i.test(after) ? 'take or equip' : undefined;
        const toDeck = /\b(?:deck|draw pile)\b/i.test(hit[cl.piles]) || conditionalDeck;
        // Capital R: "take a Hero or Site from Reserve or reserve" — the second is the verb.
        // Storehouse has its own Reserve picker (take_enhancement_from_reserve).
        const toReserve = /\bReserve\b/.test(hit[cl.piles]) && !registered.get(c.name)?.includes('take_enhancement_from_reserve');
        // "Search deck or discard pile for …": the Discard window too (search only —
        // there is no exchange-with-discard window).
        const toDiscard = /\bdiscard pile\b/i.test(hit[cl.piles]) && cl.kind === 'search_deck';
        if (!toDeck && !toReserve && !toDiscard) continue;
        let target = hit[cl.target].trim().replace(/^you may\s+/i, '');
        if (/opponent|top|bottom|discard pile/i.test(target)) continue;
        // "Opponent may take X from deck" — not the activator's effect.
        if (/opponent\S*\s+(?:may|must)\s*$/i.test(seg.slice(Math.max(0, hit.index - 30), hit.index))) continue;
        entries.push({ card: c.name, rotation: c.legality === 'Rotation', kind: cl.kind, toDeck, toReserve, toDiscard, star, equip, clause: hit[0].trim(), target });
      }
    }
  }
}

const out = [];
for (const e of entries) {
  const { clean, parsed } = parseTarget(e.target);
  const flags = [];
  // Raw target too: parentheticals ("(except a Dominant)") are stripped from clean.
  // A leading "up to X" is a count, not a judgement.
  if (JUDGEMENT.test(clean.replace(LEAD, '')) || JUDGEMENT.test(e.target.replace(LEAD, ''))) flags.push('judgement');
  if (parsed.some((p) => p.leftover)) flags.push(`leftover: ${parsed.map((p) => p.leftover).filter(Boolean).join(' | ')}`);
  // A rule-added alternative that matches nothing (an EVIL flood survivor, a
  // GOOD pharaoh) is just dropped; the printed one still decides the entry.
  const match = expandGroups(parsed.map(({ leftover, ...m }) => m))
    .filter((m) => !m._x || cards.some((c) => matchOne(c, m)))
    .map(({ _x, ...m }) => m);
  if (match.some((m) => !Object.keys(m).length)) flags.push('empty alternative');
  const counts = match.map((m) => cards.filter((c) => matchOne(c, m)).length);
  if (counts.some((n) => n === 0)) flags.push(`dead alternative: ${counts.join('/')}`);
  const label = clean.replace(/\bOT\b/g, 'O.T.').replace(/\bNT\b/g, 'N.T.');
  out.push({ ...e, label, match, counts, flags, registered: registered.get(e.card) ?? null });
}
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 2));

// ---------- hand overrides (card name → replacement entries, or null = skip) ----------
const GOSPEL = ['Matthew', 'Mark', 'Luke', 'John'];
const ABRAHAM = ['Abraham', 'Abram', 'Father Abraham', 'Faithful Abraham', 'Abram/Abraham'];
const OVERRIDES = {
  // "(except a Hero)": a dual Hero/Evil Character (Judas, Zaccheus, …) is a Hero too.
  'Golgotha (GoC)': [{ kind: 'search_deck', label: 'a Gospel character (except a Hero)', match: [{ types: ['character'], exceptTypes: ['Hero'], books: GOSPEL }] }],
  'Golgotha [2022 - GoC P]': [{ kind: 'search_deck', label: 'a Gospel character (except a Hero)', match: [{ types: ['character'], exceptTypes: ['Hero'], books: GOSPEL }] }],
  // Two picks ("… and …"): show both kinds.
  'The Resurrection (GoC)': [{ kind: 'search_deck', label: 'a good Gospel Fortress and an empty tomb Hero', match: [{ alignments: ['good'], books: GOSPEL, types: ['Fortress'] }, { traits: ['empty tomb'], types: ['Hero'] }] }],
  'The Resurrection [UR+] (GoC)': [{ kind: 'search_deck', label: 'a good Gospel Fortress and an empty tomb Hero', match: [{ alignments: ['good'], books: GOSPEL, types: ['Fortress'] }, { traits: ['empty tomb'], types: ['Hero'] }] }],
  // (Genesis or Exodus) × (Site or Fortress).
  'The Murdering Pharaoh': [{ kind: 'search_deck', label: 'a Genesis or Exodus Site or Fortress', match: [{ books: ['Genesis', 'Exodus'], types: ['Site', 'Fortress'] }] }],
  'The Murdering Pharaoh (CoW AB)': [{ kind: 'search_deck', label: 'a Genesis or Exodus Site or Fortress', match: [{ books: ['Genesis', 'Exodus'], types: ['Site', 'Fortress'] }] }],
  // "…to take an idol and add your priest from hand, deck, territory or
  // Reserve to battle": the idol is taken from play; the priest is the deck pick.
  'Captive Priest': [{ kind: 'search_deck', label: 'your priest', match: [{ traits: ['priest'], types: ['Hero'] }] }],
  // ORDIR duplicates: Abram / Abraham / Faithful Abraham / Father Abraham are one character.
  'Faith of Abraham (CoW)': [{ kind: 'search_deck', label: 'Abraham', match: [{ names: ABRAHAM }] }],
  'Faith of Abraham (CoW AB)': [{ kind: 'search_deck', label: 'Abraham', match: [{ names: ABRAHAM }] }],
  // ORDIR duplicate: Saul of Tarsus is Paul.
  'Ananias of Damascus [RR2]': [{ kind: 'search_deck', label: 'Paul', match: [{ names: ['Paul', 'Saul of Tarsus'] }] }],
  // A Hero adds a Hero to battle — the evil Tabernacle priests (Hophni, Nadab, …) don't qualify.
  'Ahitub, the High Priest': [{ kind: 'search_deck', label: 'a Tabernacle priest', match: [{ traits: ['tabernacle', 'priest'], types: ['Hero'] }] }],
};

// ---------- hand additions (appended to whatever the text scan produced) ----------
const NOT_DOMINANT = ['Hero', 'Evil Character', 'Enhancement', 'Fortress', 'Site', 'City', 'Artifact', 'Curse', 'Covenant', 'Lost Soul'];
const THESSALONIANS = ['I Thessalonians', 'II Thessalonians'];
// ORDIR 7.1 "Martyr": "By rule, only Heroes are martyrs", then a list by name.
// Older printings carry no Martyr tag, so the names find them; the tag (or
// "martyr(s)" in the title) finds the generic and post-ORDIR ones. Philip the
// Evangelist shares the disciple's first name but is not on the list.
const MARTYR = [
  { traits: ['martyr'], types: ['Hero'] },
  {
    names: ['Ananias of Damascus', 'Andrew', 'Antipas', 'Apphia', 'Archippus', 'Barsabbas', 'Bartholomew', 'James', 'Jude', 'Mark', 'Matthew', 'Matthias', 'Onesimus', 'Parmenas', 'Paul', 'Peter', 'Philemon', 'Philip', 'Polycarp', 'Saint Simon', 'Simon Peter', 'Simon the Zealot', 'Simon the Zealous', 'Stephen', 'Thaddaeus', 'Thaddeus', 'Thomas', 'Timon', 'Timothy'],
    exceptNames: ['Philip the Evangelist'],
    types: ['Hero'],
  },
];
// ORDIR 7.1 "Disciple": the twelve (and Matthias), Heroes only, listed by
// name — most older printings carry no Disciple tag. Not the tag: "Paul's
// Disciples" has it in the title. Same first name, not one of the twelve:
// James the Just, John the Baptist, Philip the Evangelist.
const DISCIPLE = [{
  names: ['Andrew', 'Bartholomew', 'James', 'John', 'Judas Iscariot', 'Matthew', 'Matthias', 'Peter', 'Philip', 'Saint Simon', 'Simon Peter', 'Simon the Zealot', 'Simon the Zealous', 'Thaddaeus', 'Thaddeus', 'Thomas'],
  exceptNames: ['James, Leader in Jerusalem', 'James (half-brother of Jesus', 'John the Baptist', 'John the Forerunner', 'Philip the Evangelist'],
  types: ['Hero'],
}];
const DESCENDANT_STAR = { kind: 'search_deck', label: 'a Hero', match: [{ types: ['Hero'] }], star: true }; // "STAR: Reveal hand: If there is no Hero, take one from deck."
// "You may search deck or Reserve (or discard pile if it contains a martyr) for
// Blood of the Lamb or Word of Their Testimony." The scan stops at the
// parenthesis between the piles and "for".
const JUSTIN = ['search_deck', 'search_reserve', 'search_discard'].map((kind) => ({
  kind,
  label: 'Blood of the Lamb or Word of Their Testimony',
  match: [{ names: ['Blood of the Lamb'] }, { names: ['Word of Their Testimony'] }],
  onlyWhereFound: true,
  ...(kind === 'search_discard' ? { needs: { target: 'a martyr', match: MARTYR } } : {}),
}));
const EXTRA = {
  'Justin Martyr (RoJ AB)': JUSTIN,
  'Justin Martyr (RoJ)': JUSTIN,
  'Boaz’ Offspring (LoC)': [DESCENDANT_STAR],
  "David's Descendant (LoC)": [DESCENDANT_STAR],
  "Abraham's Descendant (LoC)": [DESCENDANT_STAR],
  'Zerubbabel’s Plumb Line (LoC)': [DESCENDANT_STAR],
  // "SITE: If you play this Site and have no Evil Character, you may take one from deck."
  'Damascus (LoC)': [{ kind: 'search_deck', label: 'an Evil Character', match: [{ types: ['Evil Character'] }] }],
  'Damascus (Promo)': [{ kind: 'search_deck', label: 'an Evil Character', match: [{ types: ['Evil Character'] }] }],
  // "…in deck, territory, discard pile or Reserve" — both windows.
  'The Watchman (Promo)': ['exchange_with_deck', 'exchange_with_reserve'].map((kind) => ({ kind, label: 'a Major or Minor prophet', match: [{ traits: ['major prophet'], types: ['character'] }, { traits: ['minor prophet'], types: ['character'] }] })),
  // "…from deck or Reserve" — both windows.
  'False Peace (PoC)': ['search_deck', 'search_reserve'].map((kind) => ({ kind, label: 'an O.T. card (except a Dominant)', match: [{ testament: 'OT', types: NOT_DOMINANT }] })),
  // "…take an O.T. Site or an evil O.T. Fortress from a Reserve or an Assyrian
  // warrior from deck": the scan reads the Reserve half; this is the deck half.
  'King Sennacherib (LoC)': [{ kind: 'search_deck', label: 'an Assyrian warrior', match: [{ cardClass: 'Warrior', traits: ['assyrian'], types: ['character'] }] }],
  // "Exchange this Hero with a martyr from hand, deck, territory or Reserve":
  // the scan has no word for martyr. Hand and territory stay manual.
  'Angel from the Sun (RoJ AB)': ['exchange_with_deck', 'exchange_with_reserve'].map((kind) => ({ kind, label: 'a martyr', match: MARTYR })),
  'Angel from the Sun (RoJ)': ['exchange_with_deck', 'exchange_with_reserve'].map((kind) => ({ kind, label: 'a martyr', match: MARTYR })),
  // "Exchange this Hero FOR a Disciple in hand, deck, or discard pile" — the
  // scan reads "exchange … with".
  'Reassuring Angel (EC)': [{ kind: 'exchange_with_deck', label: 'a Disciple', match: DISCIPLE }],
  'The Thief (GoC)': [{ kind: 'exchange_with_deck', label: 'a thief or generic demon', match: [{ traits: ['thief'], types: ['character'] }, { traits: ['demon', 'generic'], types: ['Evil Character'] }, { traits: ['generic'], types: ['Evil Character'], brigades: ['Orange'], singleBrigade: true }] }],
  // "Play Noah's Ark from deck or resurrect Noah's Ark" (REL 1.1.0): the scan
  // reads the deck half; resurrect is the discard half.
  'Pitch and Gopher Wood': [{ kind: 'search_discard', label: "Noah's Ark", match: [{ names: ["Noah's Ark"] }] }],
  'Pitch and Gopher Wood (CoW AB)': [{ kind: 'search_discard', label: "Noah's Ark", match: [{ names: ["Noah's Ark"] }] }],
  // "Search a deck or discard pile for a Lost Soul and put it in play" — your deck.
  'Lost Soul "Awake" [Ephesians 5:14 - TPC]': [{ kind: 'search_deck', label: 'a Lost Soul', match: [{ types: ['Lost Soul'] }] }],
  // "Take an O.T. Lost Soul from a deck to territory to shuffle this card" — your deck.
  'Lost Soul "Hunter" [Exodus 11:5 - FoM]': [{ kind: 'exchange_with_deck', label: 'an O.T. Lost Soul', match: [{ testament: 'OT', types: ['Lost Soul'] }] }],
  // "Topdeck X from Reserve": the Reserve window's Top of Deck.
  'Lost Soul "Covenant Breakers" [Daniel 9:5]': [{ kind: 'search_reserve', label: 'a * card', match: [{ cardClass: 'Star' }] }],
  'Lost Soul "Foreigner" [Jeremiah 22:3]': [{ kind: 'search_reserve', label: 'a good card', match: [{ alignments: ['good'] }] }],

  // End of Times (EoT), released from the Forge 2026-11-30. The scan has no
  // words for "I or II Thessalonians", martyr, Thessalonica or symbolic.
  'Awakening Sleepers': ['search_reserve', 'search_discard'].map((kind) => ({ kind, label: 'a I or II Thessalonians clay Enhancement', match: [{ books: THESSALONIANS, brigades: ['Clay'], types: ['Enhancement'] }] })),
  'Church of Thessalonica': ['search_deck', 'search_reserve'].map((kind) => ({ kind, label: 'a good I or II Thessalonians card', match: [{ alignments: ['good'], books: THESSALONIANS }] })),
  'Work With Your Hands [EoT]': ['exchange_with_deck', 'exchange_with_reserve'].map((kind) => ({ kind, label: 'a I or II Thessalonians clay Enhancement', match: [{ books: THESSALONIANS, brigades: ['Clay'], types: ['Enhancement'] }] })),
  'The Faithful Followers': [{ kind: 'search_deck', label: 'a Thessalonica Hero', match: [{ traits: ['thessalonica'], types: ['Hero'] }] }],
  'The Golden Altar [EoT]': ['search_deck', 'search_reserve'].map((kind) => ({ kind, label: 'a Revelation martyr', match: [{ books: ['Revelation'], traits: ['martyr'], types: ['character'] }] })),
  'Four Horsemen [EoT]': [{ kind: 'search_deck', label: 'up to 4 symbolic Evil Characters', match: [{ traits: ['symbolic'], types: ['Evil Character'] }] }],
  'Killed by Animals': [{ kind: 'search_deck', label: 'an animal or symbolic Evil Character', match: [{ traits: ['animal'], types: ['Evil Character'] }, { names: ['Leviathan', 'The Serpent'], types: ['Evil Character'] }, { traits: ['symbolic'], types: ['Evil Character'] }] }],
  'The False Prophet [EoT]': ['search_deck', 'search_reserve'].map((kind) => ({ kind, label: 'an evil card with an underdeck ability', match: [{ alignments: ['evil'], underdeck: true }] })),
  // The Reserve half the scan drops: "…from deck or a good Revelation card from
  // Reserve", "…from deck (or Reserve if …)", "…from hand (or deck or Reserve if …)".
  'Heavenly Temple [EoT]': [{ kind: 'search_reserve', label: 'a good Revelation card', match: [{ alignments: ['good'], books: ['Revelation'] }] }],
  'Seal of the Martyrs': [{ kind: 'search_reserve', label: 'a Heavenly Temple Artifact', match: [{ types: ['Artifact'], traits: ['heavenly temple'] }] }],
  'Out of the Mouths': [{ kind: 'search_reserve', label: 'a Revelation Enhancement', match: [{ books: ['Revelation'], types: ['Enhancement'] }] }],
};

const CARD_NAMES = new Set(cards.map((c) => c.name));
for (const card of [...Object.keys(OVERRIDES), ...Object.keys(EXTRA)]) {
  if (!CARD_NAMES.has(card)) throw new Error(`override/extra names no card: ${card}`);
}

const final = new Map(); // card → entries
const add = (card, entry) => {
  const list = final.get(card) ?? [];
  if (!list.some((x) => x.kind === entry.kind && JSON.stringify(x.match) === JSON.stringify(entry.match))) list.push(entry);
  final.set(card, list);
};
// The same clause from the Reserve: "take X from deck or Reserve" gets both.
const RESERVE_KIND = { search_deck: 'search_reserve', exchange_with_deck: 'exchange_with_reserve' };
// "Play a Lost Soul from a deck": either player's, so one item for each, whose
// window has a button that plays the pick to its owner's Land of Bondage. "From
// each deck" is one item that does both. Patience's "a Lost Soul or a Hero" gets
// the Lost Soul half. Shepherds of Bethlehem (play AND NEGATE) is hand-written.
for (const c of cards) {
  if (registered.get(c.name)?.includes('search_opponent_deck')) continue;
  for (const seg of c.specialAbility.split(ABILITY_START)) {
    const hit = seg.match(/\bplay a Lost Soul (?:or a Hero )?from (a|each) deck\b/i);
    if (!hit) continue;
    const soul = { label: 'a Lost Soul', match: [{ types: ['Lost Soul'] }], star: isStar(seg) };
    if (hit[1] === 'each') add(c.name, { kind: 'search_deck', ...soul, play: true, each: true });
    else {
      add(c.name, { kind: 'search_deck', ...soul, play: true });
      add(c.name, { kind: 'search_opponent_deck', ...soul });
    }
  }
}
// Deck items first, then Reserve items, so a card's deck items keep their place.
for (const e of out) {
  if (e.card in OVERRIDES || e.flags.length || !e.toDeck) continue;
  add(e.card, { kind: e.kind, label: e.label, match: e.match, star: e.star, equip: e.equip });
}
for (const e of out) {
  if (e.card in OVERRIDES || e.flags.length || !e.toReserve) continue;
  add(e.card, { kind: RESERVE_KIND[e.kind], label: e.label, match: e.match, star: e.star, equip: e.equip });
}
// And from the discard pile: "search deck or discard pile for X" gets both.
for (const e of out) {
  if (e.card in OVERRIDES || e.flags.length || !e.toDiscard) continue;
  add(e.card, { kind: 'search_discard', label: e.label, match: e.match, star: e.star, equip: e.equip });
}
// An override replaces the parsed filter; it applies to whichever piles the
// card's own clause of that kind names (deck, Reserve, discard pile).
for (const [card, list] of Object.entries(OVERRIDES)) {
  if (!list) { final.delete(card); continue; }
  const scanned = out.filter((e) => e.card === card);
  const deckItems = [], reserveItems = [], discardItems = [];
  for (const x of list) {
    const s = scanned.filter((e) => e.kind === x.kind);
    if (!s.length || s.some((e) => e.toDeck)) deckItems.push({ ...x, star: false });
    if (s.some((e) => e.toReserve)) reserveItems.push({ ...x, kind: RESERVE_KIND[x.kind], star: false });
    if (s.some((e) => e.toDiscard)) discardItems.push({ ...x, kind: 'search_discard', star: false });
  }
  final.set(card, [...deckItems, ...reserveItems, ...discardItems]);
}
for (const [card, list] of Object.entries(EXTRA)) for (const x of list) add(card, { star: false, ...x });
// ---------- exchanges the scan above leaves out ----------
// "Exchange <this card, or one of these> with <X> from <places>". The card given
// up is clicked on the table first, unless it is this card. X comes from a
// window (deck, Reserve, discard pile) or is clicked on the table too (hand,
// territory, battle, Land of Bondage). "Territory" alone is your own; a target
// with no place named may be anyone's, in play (REG).
const ANY_CARD = [{ exceptTypes: ['Lost Soul'] }]; // a Lost Soul is a target only when named (REG)
const PLACE = String.raw`(?:(?:your|the|own)\s+)?(?:deck|draw pile|discard pile|Reserve|hand|territory|set-aside area)`;
const PLACES = String.raw`${PLACE}(?:(?:,\s*(?:or\s+)?|\s+or\s+)${PLACE})*`;
const NOT_PLACE = String.raw`(?:(?!\b(?:from|in)\b)[^.:;])+?`;
const EXCHANGE = new RegExp(String.raw`\bexchange (${NOT_PLACE})(?: (?:from|in) (?:your )?(hand(?: or territory)?))? (?:with|for) (${NOT_PLACE})\s+(?:from|in) (${PLACES})(\s*\(or (?:from )?(?:your )?deck\b[^)]*\))?`, 'gi');
const printed = (t) => t.replace(/\bOT\b/g, 'O.T.').replace(/\bNT\b/g, 'N.T.');
function exchangeFilter(text) {
  if (/^an? card$/i.test(text.trim())) return ANY_CARD;
  const { clean, parsed } = parseTarget(text.replace(/\bof matching (?:brigade|type|alignment)\b/i, '').replace(/\bthat involves music\b/i, 'involves music').trim());
  if (JUDGEMENT.test(clean.replace(LEAD, '').replace(/\bmeek\b/i, '')) || parsed.some((p) => p.leftover && p.leftover !== 'meek')) return null;
  const match = expandGroups(parsed.map(({ leftover, ...m }) => (leftover ? { ...m, meek: true } : m)))
    .filter((m) => !m._x || cards.some((c) => matchOne(c, m))).map(({ _x, ...m }) => m);
  return match.length && match.every((m) => Object.keys(m).length && cards.some((c) => matchOne(c, m))) ? match : null;
}
/** Items for X in these places: one window for each pile, and one for all that is clicked on the table. */
function exchangeItems({ give, target, places, whose, same, match }) {
  const items = [];
  const more = { match, ...(give ? { give } : {}), ...(same ? { same } : {}), ...(whose === 'opponent' ? { whose } : {}) };
  for (const [pile, kind] of [['deck', 'exchange_with_deck'], ['reserve', 'exchange_with_reserve'], ['discard', 'exchange_with_discard']]) {
    if (places.includes(pile)) items.push({ kind, label: target, ...more });
  }
  const zones = places.filter((p) => ['hand', 'territory', 'battle', 'land-of-bondage'].includes(p));
  if (zones.length) {
    const where = zones.includes('battle') ? 'in play' : zones.includes('land-of-bondage') ? '' : zones.length > 1 ? 'in hand or territory' : `in ${zones[0]}`;
    items.push({ kind: 'exchange_in_play', label: `${target} ${where}`.trim(), zones, ...more, ...(where === 'in play' || whose ? {} : { whose: 'own' }), ...(whose ? { whose } : {}) });
  }
  return items;
}
const IN_PLAY = ['territory', 'battle'];
const HERO = [{ types: ['Hero'] }];
const SOUL = [{ types: ['Lost Soul'] }];
const give = (target, zones, match, whose = 'own') => ({ target, zones, match, whose });
const THESSALONIANS_CARD = [{ alignments: ['good'], books: THESSALONIANS }];
// "Exchange 2 Lost Souls" means a Lost Soul for a Lost Soul (REG).
const TWO_SOULS = [{ give: give('your Lost Soul', ['land-of-bondage'], SOUL), target: "opponent's Lost Soul", places: ['land-of-bondage'], whose: 'opponent', match: SOUL }];
const THEIR_HERO_FOR_BATTLE = (places) => [{ give: give('a Hero in battle', ['battle'], HERO, 'any'), target: "opponent's Hero", places, whose: 'opponent', match: HERO }];
const WANDERER = [{ target: "opponent's Lost Soul", places: ['land-of-bondage'], whose: 'opponent', match: [{ types: ['Lost Soul'], exceptNames: ['Lost Soul "Wanderer"', 'Lost Soul Ezekiel 34:6'] }] }];
// What the scan can't read, by name without the set. Where the card data can't
// make the printed judgement (female, royal), the filter is wider than the label
// and the player judges, as with any condition.
const EXCHANGES = {
  // "Exchange a Hero in battle with opponent's Hero."
  'afflicting spirit': [{ give: give('a Hero in battle', ['battle'], HERO, 'any'), target: "opponent's Hero", places: ['territory'], whose: 'opponent', match: HERO }],
  'angel from the sun': [{ target: 'a martyr', places: ['hand', 'territory'], match: MARTYR }],
  'angel with a secret name': [{ target: 'a gold judge', places: IN_PLAY, match: [{ brigades: ['Gold'], traits: ['judge'], types: ['character'] }] }],
  'apphia': [{ give: give('a clay card from hand', ['hand'], [{ brigades: ['Clay'] }]), target: 'a clay Enhancement with “Christ” or “Jesus”', places: ['discard'], match: [{ brigades: ['Clay'], types: ['Enhancement'] }] }],
  'assyrian forces': TWO_SOULS,
  'centurion at jerusalem': TWO_SOULS,
  'complainers': THEIR_HERO_FOR_BATTLE(['discard', 'territory']),
  'defrauders': [{ give: give('an evil card from hand', ['hand'], [{ alignments: ['evil'] }]), target: 'an evil Enhancement with a convert ability', places: ['discard'], match: [{ alignments: ['evil'], types: ['Enhancement'] }] }],
  'fortify site': [{ give: give('a character', IN_PLAY, [{ types: ['character'] }]), target: 'a character', places: ['deck', 'reserve'], match: [{ types: ['character'] }] }],
  'high places': TWO_SOULS,
  'house of prayer': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a Bible icon card', places: ['deck', 'reserve'], match: ANY_CARD }],
  'judah, the replacement': [{ target: 'O.T. Joseph or Benjamin', places: ['discard'], match: [{ names: ['Joseph', 'Benjamin'], testament: 'OT' }] }],
  'king jehu': [{ target: 'a non-royal human', places: ['territory'], match: [{ human: true, types: ['character'] }] }],
  'king osnappar': TWO_SOULS,
  'king sennacherib': [{ target: 'your Assyrian warrior', places: IN_PLAY, whose: 'own', match: [{ cardClass: 'Warrior', traits: ['assyrian'], types: ['character'] }] }],
  'laban': [{ give: give('your Genesis female Hero', IN_PLAY, [{ books: ['Genesis'], types: ['Hero'] }]), target: "opponent's male human Hero", places: IN_PLAY, whose: 'opponent', match: [{ human: true, types: ['Hero'] }] }],
  'letters to thessalonica': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a good I or II Thessalonians card', places: ['deck', 'reserve'], match: THESSALONIANS_CARD }],
  'letters to the thessalonians': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a good I or II Thessalonians card', places: ['discard'], match: THESSALONIANS_CARD }],
  'lost soul "wanderer"': WANDERER,
  'lost soul ezekiel 34:6': WANDERER,
  'marketplace': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a generic N.T. human Evil Character of matching brigade', places: ['discard'], same: 'brigade', match: [{ traits: ['generic'], testament: 'NT', human: true, types: ['Evil Character'] }] }],
  'medium in endor': THEIR_HERO_FOR_BATTLE(['discard', 'territory']),
  'nebushasban': TWO_SOULS,
  'nebushazban, rab-saris': TWO_SOULS,
  // "An O.T. Enhancement matching this card's brigade": Ninevites' own, either side.
  'ninevites': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'an O.T. Enhancement matching this card’s brigade', places: ['reserve'], match: null }],
  // "Up to X cards … with an equal number": one at a time.
  'patrollers of the earth': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a good O.T. card', places: ['reserve'], match: [{ alignments: ['good'], testament: 'OT' }] }],
  // An opponent's Reserve is theirs to show, through its own menu.
  'pontius pilate': THEIR_HERO_FOR_BATTLE(['discard', 'territory']),
  'prisoner transfer': TWO_SOULS,
  'reassuring angel': [{ target: 'a Disciple', places: ['hand', 'discard'], match: DISCIPLE }],
  'rhoda': [{ target: 'your clay Jerusalem Hero', places: IN_PLAY, whose: 'own', match: [{ brigades: ['Clay'], traits: ['jerusalem'], types: ['Hero'] }] }],
  'sarah': [{ target: 'a Genesis female', places: ['territory'], match: [{ books: ['Genesis'], types: ['character'] }] }],
  'seven wicked spirits': [{ target: 'an Evil Character', places: IN_PLAY, match: [{ types: ['Evil Character'] }] }],
  // "2 O.T. human Heroes in territory with 2 Heroes in an opponent's territory": one pair at a time.
  'stalks of flax': [{ give: give('an O.T. human Hero in territory', ['territory'], [{ testament: 'OT', human: true, types: ['Hero'] }]), target: "opponent's Hero", places: ['territory'], whose: 'opponent', match: HERO }],
  'the brood of vipers': [{ target: 'a Pharisee or Sadducee', places: IN_PLAY, match: [{ traits: ['pharisee'], types: ['character'] }, { traits: ['sadducee'], types: ['character'] }] }],
  'the tabernacle': [{ give: give('a good card from hand', ['hand'], [{ alignments: ['good'] }]), target: 'a single-brigade, teal or white Enhancement', places: ['discard', 'reserve'], match: [{ types: ['Enhancement'], singleBrigade: true }, { types: ['Enhancement'], brigades: ['Teal'] }, { types: ['Enhancement'], brigades: ['White'] }] }],
  'the thief': [{ target: 'a thief or generic demon', places: ['territory'], match: EXTRA['The Thief (GoC)'][0].match }],
  'the watchman': [{ target: 'a Major or Minor prophet', places: ['territory', 'discard'], match: EXTRA['The Watchman (Promo)'][0].match, only: 'The Watchman (Promo)' }],
  // "A card from a player's hand with a card … from that player's Reserve": yours.
  'tekoan woman': [{ give: give('a card from hand', ['hand'], ANY_CARD), target: 'a card of matching alignment', places: ['reserve'], same: 'alignment', match: ANY_CARD }],
  'word of the lord': [{ give: give('your N.T. clay card in battle', ['battle'], [{ testament: 'NT', brigades: ['Clay'] }]), target: 'a I or II Thessalonians card of matching type', places: ['deck', 'reserve'], same: 'type', match: [{ books: THESSALONIANS }] }],
  'work with your hands': [{ target: 'a I or II Thessalonians clay Enhancement', places: ['discard'], match: [{ books: THESSALONIANS, brigades: ['Clay'], types: ['Enhancement'] }] }],
};
// Rotation cards that say "exchange" and get nothing for it, with the reason.
// Any other fails the run, so that a new card is never skipped without a word.
const NO_EXCHANGE = {
  'concealed riches': 'hand-written (cardAbilities.ts)',
  'envy': 'answers an exchange',
  'fire foxes': 'answers an exchange',
  'lost soul "thorns"': 'protects from exchange',
  'mattan, priiest of baal': "swaps two cards of a deck: done from the window its look opens",
  'prophets of samaria': "an opponent's hand and Reserve",
};
const selfNamed = (given, name) => /^(?:this (?:card|hero|evil character|enhancement|artifact)|it)$/i.test(given) || ` ${base(name)} `.replace(/[,/]/g, ' ').includes(` ${given.toLowerCase()} `);
const unread = [];
for (const c of cards) {
  if (!/\bexchang/i.test(c.specialAbility)) continue;
  const key = base(c.name);
  const text = c.specialAbility.replace(/\bO\.\s?T\./g, 'OT').replace(/\bN\.\s?T\./g, 'NT').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const hand = EXCHANGES[key]?.filter((x) => !x.only || x.only === c.name) ?? [];
  const rows = hand.map(({ only, ...x }) => (x.match ? x : { ...x, match: [{ testament: 'OT', types: ['Enhancement'], brigades: c.brigade.split(/[/()]/).map((b) => b.trim()).filter(Boolean) }] }));
  if (!rows.length) for (const hit of text.matchAll(EXCHANGE)) {
    const given = hit[1].trim(), mine = selfNamed(given, c.name);
    const giveMatch = mine ? undefined : hit[2] && exchangeFilter(given);
    const match = exchangeFilter(hit[3]);
    if (!match || giveMatch === null || (!mine && !giveMatch)) continue;
    const list = hit[4] + (hit[5] ? ' or deck' : '');
    const places = [[/deck|draw pile/i, 'deck'], [/\bReserve\b/, 'reserve'], [/discard pile/i, 'discard'], [/\bhand\b/i, 'hand'], [/territory/i, 'territory']].filter(([re]) => re.test(list)).map(([, p]) => p);
    rows.push({
      ...(mine ? {} : { give: give(`${printed(given)} from ${hit[2].toLowerCase()}`, hit[2].toLowerCase().split(' or '), giveMatch) }),
      target: printed(hit[3].trim()), places, match, same: /\bof matching (brigade|type|alignment)\b/i.exec(hit[3])?.[1].toLowerCase(),
    });
  }
  const had = final.get(c.name) ?? [];
  const has = new Set(had.map((x) => x.kind));
  // A pile the scan above already covers keeps its entry.
  for (const x of rows.flatMap(exchangeItems)) if (x.give || !had.some((h) => h.kind === x.kind)) add(c.name, { star: false, ...x });
  if (!rows.length && ![...has].some((k) => k.startsWith('exchange')) && !(key in NO_EXCHANGE)) unread.push({ name: c.name, rotation: c.legality === 'Rotation', text });
}
if (process.env.SHOW_UNREAD) for (const u of unread) console.log('exchange not read:', u.name, '—', u.text);
const missed = unread.filter((u) => u.rotation);
if (missed.length) throw new Error(`exchange not read (add it to EXCHANGES or NO_EXCHANGE):\n${missed.map((u) => `${u.name}: ${u.text}`).join('\n')}`);

// Deck items, then Reserve items, then discard items (hand additions are deck
// items). Stable sort, so each group keeps its order.
const pileRank = (k) => (k === 'search_reserve' || k === 'exchange_with_reserve' ? 1 : k === 'search_discard' || k === 'exchange_with_discard' ? 2 : k === 'exchange_in_play' ? 3 : 0);
for (const [card, list] of final) final.set(card, [...list].sort((a, b) => pileRank(a.kind) - pileRank(b.kind)));
for (const [card, list] of final) {
  for (const x of list) {
    for (const m of x.give?.match ?? []) if (!cards.some((c) => matchOne(c, m))) throw new Error(`dead filter for the card given up: ${card} ${x.label}`);
    const counts = x.match.map((m) => cards.filter((c) => matchOne(c, m)).length);
    if (counts.some((n) => n === 0)) throw new Error(`dead filter in final set: ${card} ${x.label} ${counts}`);
    // Every listed name must find a card, or a typo silently drops it from the list.
    for (const m of x.match) for (const n of [...(m.names ?? []), ...(m.exceptNames ?? [])]) {
      if (!cards.some((c) => nameIs(c, n))) throw new Error(`name finds no card: ${card} ${x.label} "${n}"`);
    }
  }
}

const q = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`);
const val = (v) => (Array.isArray(v) ? `[${v.map((x) => (typeof x === 'number' ? x : q(x))).join(', ')}]` : typeof v === 'boolean' ? String(v) : q(v));
const STAR_ZONES = "['hand', 'territory', 'land-of-bondage', 'land-of-redemption']";
const lines = [];
for (const card of [...final.keys()].sort((a, b) => a.localeCompare(b))) {
  const filters = (list) => `[${list.map((m) => `{ ${Object.entries(m).map(([k, v]) => `${k}: ${val(v)}`).join(', ')} }`).join(', ')}]`;
  const items = final.get(card).map((x) => {
    return `{ type: '${x.kind}', target: ${q(x.label)}, match: ${filters(x.match)}${x.equip ? `, equip: '${x.equip}'` : ''}${x.onlyWhereFound ? ', onlyWhereFound: true' : ''}${x.play ? ", play: 'land-of-bondage'" : ''}${x.each ? ', each: true' : ''}${x.kind === 'search_opponent_deck' ? ", to: 'land-of-bondage'" : ''}${x.needs ? `, needs: { target: ${q(x.needs.target)}, match: ${filters(x.needs.match)} }` : ''}${x.zones ? `, zones: ${val(x.zones)}` : ''}${x.whose ? `, whose: '${x.whose}'` : ''}${x.same ? `, same: '${x.same}'` : ''}${x.give ? `, give: { target: ${q(x.give.target)}, match: ${filters(x.give.match)}, zones: ${val(x.give.zones)}, whose: '${x.give.whose}' }` : ''}${x.star ? `, sourceZones: ${STAR_ZONES}` : ''} }`;
  });
  lines.push(`  ${q(card)}: [${items.join(', ')}],`);
}
const header = (copyNote) => `// GENERATED by scripts/generate-deck-search-abilities.mjs — do not edit by hand.
// ${copyNote}
//
// Filtered deck search / exchange abilities read from card text: "search deck
// for X", "take/play/add X from deck" and "exchange this card with X from
// deck". Each X is parsed into DeckCardMatch filters and checked against the
// card pool (every filter matches at least one card). Targets that need
// judgement the card data can't make — meek, female, "matching", "with a …
// ability" — are skipped, as are clauses aimed at an opponent. "Human" follows
// ORDIR (nonHumanCharacters.ts). A deck allowed on a condition ("from Reserve
// (or deck if …)") is offered; the player judges the condition. A clause
// naming the Reserve also gets search_reserve / exchange_with_reserve (the
// Reserve window, narrowed the same way); "deck or Reserve" gets both. A
// search naming the discard pile gets search_discard (the Discard window).
// "Equip X from deck" is read the same way and carries the printed verb in
// \`equip\`, so the window can equip the pick to the card that found it.
// "Play a Lost Soul from a deck" gets an item for each player's deck.
// An exchange with the discard pile gets exchange_with_discard, one with a card
// in hand or in play exchange_in_play. \`give\`: the card given up when it is not
// this card ("a good card from hand").
// Hand corrections live in the generator's OVERRIDES. Merged after the
// hand-written registry (cardAbilities.ts), so existing ability indexes hold.
import type { CardAbility } from './cardAbilities';

export const DECK_SEARCH_ABILITIES: Record<string, CardAbility[]> = {
`;
const body = lines.join('\n') + '\n};\n';
// How many pool cards each filter alternative matches, by this script's
// matcher. A test re-counts with the app's matchesDeckCard, so the two
// implementations can't drift apart unnoticed.
const counts = {};
for (const card of [...final.keys()].sort((a, b) => a.localeCompare(b))) {
  final.get(card).forEach((x, i) => x.match.forEach((m, j) => { counts[`${card} #${i}.${j}`] = cards.filter((c) => matchOne(c, m)).length; }));
}
writeFileSync(`${repoRoot}/lib/cards/__tests__/fixtures/deckSearchCounts.json`, JSON.stringify(counts, null, 1) + '\n');
writeFileSync(`${repoRoot}/lib/cards/deckSearchAbilities.ts`, header('Duplicated at spacetimedb/src/deckSearchAbilities.ts; the CARD_ABILITIES parity test keeps them equal.') + body);
writeFileSync(`${repoRoot}/spacetimedb/src/deckSearchAbilities.ts`, header('Copy of lib/cards/deckSearchAbilities.ts (the module cannot import lib/); the parity test keeps them equal.') + body);
// The server never evaluates a search filter, but it does need to know a
// captured human from a captured angel or demon (surrender_soul), so the list
// is written to both.
const nonHumanFile = (copyNote) => `// GENERATED by scripts/generate-deck-search-abilities.mjs — do not edit by hand.
// ${copyNote}
//
// Every character printing that is NOT human under ORDIR 7.1 ("Humans are
// characters that are not angels, animals, demons, and symbolic characters"):
// single-brigade silver Heroes, single-brigade orange Evil Characters, an
// Angel / Demon / Animal / Symbolic identifier tag, or a name on ORDIR's lists —
// unless also tagged Human (a mixed group, e.g. Great Multitude, is human too).
// A DeckCardMatch with \`human\` matches characters NOT in this set.
export const NON_HUMAN_CHARACTERS: ReadonlySet<string> = new Set([
${[...NON_HUMAN].sort((a, b) => a.localeCompare(b)).map((n) => `  ${q(n)},`).join('\n')}
]);
`;
writeFileSync(`${repoRoot}/lib/cards/nonHumanCharacters.ts`, nonHumanFile('Duplicated at spacetimedb/src/nonHumanCharacters.ts; a parity test keeps them equal.'));
writeFileSync(`${repoRoot}/spacetimedb/src/nonHumanCharacters.ts`, nonHumanFile('Copy of lib/cards/nonHumanCharacters.ts (the module cannot import lib/); a parity test keeps them equal.'));
console.log(`final cards: ${final.size}, entries: ${[...final.values()].reduce((n, l) => n + l.length, 0)}`);
const kinds = {};
for (const l of final.values()) for (const x of l) kinds[x.kind] = (kinds[x.kind] ?? 0) + 1;
console.log(kinds);
const ok = out.filter((e) => !e.flags.length);
console.log(`clauses: ${out.length}; clean: ${ok.length} (search ${ok.filter((e) => e.kind === 'search_deck').length}, exchange ${ok.filter((e) => e.kind === 'exchange_with_deck').length}); flagged: ${out.length - ok.length}`);
const why = {};
for (const e of out) for (const f of e.flags) { const k = f.split(':')[0]; why[k] = (why[k] ?? 0) + 1; }
console.log(why);
