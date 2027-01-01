// "You may choose an Evil Character to block", "choose a Hero to attack": REG,
// Choose Opponent. Duplicated at spacetimedb/src/chooseOpponentAbilities.ts;
// the CARD_ABILITIES parity test keeps them equal, and another test fails when
// a card prints such an ability and is not here.
//
// `match` leaves out what the battle decides: who blocks is an Evil Character
// and who attacks is a Hero, whatever the card says ("choose a human to
// block"), as the other kind cannot enter that side. The catalog does not know
// who is male, so those cards also light females; the label has the word.
import type { CardAbility, DeckCardMatch } from './cardAbilities';

type Role = Extract<CardAbility, { type: 'choose_opponent' }>['to'];

const KING: DeckCardMatch[] = [{ traits: ['king'] }, { traits: ['emperor'] }, { traits: ['pharaoh'] }];
const KING_OF_ISRAEL: DeckCardMatch[] = [{ traits: ['king of israel'] }, { traits: ['israelite king'] }];

const CARDS: Array<[to: Role, target: string, match: DeckCardMatch[], names: string[], sourceZones?: CardAbility['sourceZones']]> = [
  ['block', 'an Evil Character', [{}], [
    'Daniel, the Treasured', 'Daniel, the Treasured [T2C AB]', 'Simon the Zealous / Saint Simon (GoC)',
    'Zaccheus, the Repentant / Zaccheus, Tax Collector (GoC)', 'Obedience of Noah (B)', 'Obedience of Noah (D)',
    'Obedience of Noah (UL)', 'Obedience of Noah (FoM)', 'Obedience of Noah (Roots)',
  ]],
  ['block', 'a human', [{ human: true }], ["Jephthah's Daughter", 'Ruth, the Retainer [2026 - National]']],
  ['block', 'an evil human', [{ human: true }], [
    'Bathsheba, the Helper / Bathsheba, the Prostrate (LoC)', 'Elijah (PoC)', 'Joseph of Arimathea / Joseph the Courageous (GoC)',
  ]],
  ['block', 'an evil O.T. human', [{ human: true, testament: 'OT' }], ['Reuben, the Preeminent']],
  ['block', 'an evil N.T. human', [{ human: true, testament: 'NT' }], ['Titus, the Messenger (Roots)']],
  ['block', 'a N.T. human', [{ human: true, testament: 'NT' }], ['Jude, Servant of Christ [RR2]']],
  ['block', 'a N.T. Evil Character', [{ testament: 'NT' }], ['Call to Macedonia']],
  ['block', 'a male Evil Character', [{ human: true }], ['Ehud (RoA)']],
  ['block', 'a male human Evil Character', [{ human: true }], ['Asahel (TxP)', 'Ehud (Pa)', 'Jael']],
  ['block', 'an evil O.T. male human', [{ human: true, testament: 'OT' }], ['Jael, the Shrewd (Roots)']],
  ['block', 'an evil king', KING, ['Ehud, the Benjaminite [RR2]', 'King Amaziah [RR2]']],
  ['block', 'an evil King of Israel', KING_OF_ISRAEL, ['King Amaziah (Ki)', 'King Amaziah (RoA)']],
  ['block', 'a heretic', [{ traits: ['heretic'] }], ['Jude (PC)']],
  // A Hero in a Territory gains the ability; The Lying Spirit stays where it is.
  ['block', 'a human king', KING.map((m) => ({ ...m, human: true })), ['The Lying Spirit (FoM)'], ['territory', 'battle']],

  ['attack', 'a Hero', [{}], [
    'Amaziah, the Just / Amaziah, the Arrogant (LoC)', 'Cassander of Macedon', 'Cassander of Macedon [T2C AB]',
    'Herod the Great (GoC)', 'Simon the Host (GoC)', 'The Gate Keeper Maid (GoC)', 'The Loosed Leaders',
    'Temptation in the Wilderness (GoC)', 'Lies', 'Lies [RR2]', 'Disuading Speech', "Sarah's Jealousy",
  ]],
  ['attack', 'an O.T. Hero', [{ testament: 'OT' }], ['Abner, the Commander (Roots)', 'Pharaoh Neco [RR2]']],
  ['attack', 'a male Hero', [{ human: true }], ["David's Sin"]],
  ['attack', 'a prophet', [{ traits: ['prophet'] }], ['Healing Naaman [RR2]']],
  ['attack', 'a human prophet', [{ traits: ['prophet'], human: true }], ["Belshazzar's Mother"]],
  ['attack', 'a good king', KING, ['Captain of the Chariots (LoC)']],
  ['attack', 'Jacob', [{ names: ['Jacob'] }], ['Hamor']],

  ['oppose', 'a human', [{ human: true }], ['Snatched Spear']],
  // A Dominant: it may lie anywhere once it is played.
  ['oppose', 'a character', [{}], ['Armageddon'], ['territory', 'battle', 'discard']],
];

export const CHOOSE_OPPONENT_ABILITIES: Record<string, CardAbility[]> = Object.fromEntries(
  CARDS.flatMap(([to, target, match, names, sourceZones = ['battle']]) =>
    names.map((name) => [name, [{ type: 'choose_opponent', to, target, match, sourceZones }]])),
);
