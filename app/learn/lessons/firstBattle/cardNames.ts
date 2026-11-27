// The Beginnings cards the first-battle lesson uses, by their names in the
// Forge. This list is what `make pull-beginnings` pulls: a card that is not
// named here is left in the Forge. Rename a card in the Forge and its name
// here has to follow, or the pull stops and says which name it could not find.

export const CARD_NAMES = {
  // The learner: gold Judges, with pale green Egyptians to block.
  SAMSON: 'Samson',
  STRENGTH: 'Strength',
  HONEY_FROM_A_LION: 'Honey from a Lion',
  EGYPTIAN_CHARIOTEERS: 'Egyptian Charioteers',
  SON_OF_GOD: 'Son of God',
  GIDEON: 'Gideon',
  JEPHTHAH: 'Jephthah, the Rash',
  TALL_EGYPTIAN: 'Tall Egyptian',
  PHARAOHS_HORSEMEN: "Pharaoh's Horsemen",
  PHARAOHS_BUTLER: "Pharaoh's Butler",

  // The opponent: purple mighty men, with black Philistines to block.
  ASAHEL: 'Asahel',
  ABISHAI: 'Abishai',
  GOLIATH: 'Goliath',
  COME_AND_FIGHT: 'Come and Fight',
  JOAB: 'Joab',
  HUSHAI: 'Hushai',
  BENAIAH: 'Benaiah',
  ELEAZAR: 'Eleazar',
  DAVID: 'David',

  LOST_SOUL_PRISONER: 'Lost Soul "Prisoner" [Isaiah 42:7]',
  LOST_SOUL_SHUT_DOOR: 'Lost Soul "Shut Door" [Luke 13:25]',
  LOST_SOUL_CAPTIVE: 'Lost Soul "Captive" [II Timothy 2:26]',
  LOST_SOUL_WIDOW: 'Lost Soul "Widow" [I Kings 17:12]',
  LOST_SOUL_LOST_BOY: 'Lost Soul "Lost Boy" [Ezekiel 34:12]',
} as const;
