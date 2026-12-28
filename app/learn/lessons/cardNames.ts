// The Beginnings cards the lessons use, by their names in the Forge. One list
// for every lesson: a card two lessons share is named once. This list is what
// `make pull-beginnings` pulls: a card that is not named here is left in the
// Forge. Rename a card in the Forge and its name here has to follow, or the
// pull stops and says which name it could not find.
//
// For a lesson to use a new card: name it here, run the pull, then give it a
// constant in `./cards`.

export const CARD_NAMES = {
  // The learner: gold Judges, with pale green Egyptians to block.
  SAMSON: 'Samson',
  GIDEON: 'Gideon',
  JEPHTHAH: 'Jephthah, the Rash',
  TOLA: 'Tola',
  BARAK: 'Barak',
  SHAMGAR: 'Shamgar',
  DEBORAH: 'Deborah the Judge',
  SAMUEL: 'Samuel',
  STRENGTH: 'Strength',
  HONEY_FROM_A_LION: 'Honey from a Lion',
  EHUDS_DAGGER: "Ehud's Dagger",
  EGYPTIAN_CHARIOTEERS: 'Egyptian Charioteers',
  PHARAOHS_HORSEMEN: "Pharaoh's Horsemen",
  PHARAOHS_BUTLER: "Pharaoh's Butler",
  TALL_EGYPTIAN: 'Tall Egyptian',
  EGYPTIAN_ARCHER: 'Egyptian Archer',
  EGYPTIAN_HARVESTERS: 'Egyptian Harvesters',
  EGYPTIAN_SOOTHSAYERS: 'Egyptian Soothsayers',
  PHARAOH: 'Pharaoh, Hard Hearted',
  // An evil enhancement that is numbers only (3 / 3, no ability).
  PALE_GREEN_ENHANCEMENT: 'Ruthless',
  SON_OF_GOD: 'Son of God',
  // Added for the second lesson.
  ELI: 'Eli',
  HANNAH: 'Hannah, Mother of Samuel',
  GIDEONS_300: "Gideon's 300",
  THE_SWORD_OF_GIDEON: 'The Sword of Gideon',
  SAMSONS_STRENGTH: "Samson's Strength",
  // Added for the third lesson.
  PRAYER_AT_MIZPEH: 'Prayer at Mizpeh',
  MAKE_BRICKS: 'Make Bricks',
  CRUEL_TASKMASTER: 'Cruel Taskmaster',
  EGYPTIAN_CHARIOTS: 'Egyptian Chariots',
  EGYPTIAN_WISE_MEN: 'Egyptian Wise Men',
  JAWBONE_OF_A_DONKEY: 'Jawbone of a Donkey',
  // Added for the fourth lesson: Dominants. Each seat has its own Pillar of
  // Fire and Christian Martyr; New Jerusalem is the learner's.
  PILLAR_OF_FIRE: 'Pillar of Fire',
  CHRISTIAN_MARTYR: 'Christian Martyr',
  NEW_JERUSALEM: 'New Jerusalem',
  BURIAL: 'Burial',
  // Also added for the fourth lesson.
  JACOB: 'Jacob',
  ABRAHAM: 'Abraham',
  ISAAC: 'Isaac',
  JACOBS_LADDER: "Jacob's Ladder",
  ESAU: 'Esau',
  LABAN: 'Laban',
  ESAUS_ANGER: "Esau's Anger",
  // Added for the fifth lesson: Lost Souls. Harvest Time is the learner's
  // Dominant; Sold into Egypt has no numbers, only its ability.
  HARVEST_TIME: 'Harvest Time',
  SOLD_INTO_EGYPT: 'Sold into Egypt',

  // The opponent: purple mighty men, with black Philistines to block.
  ASAHEL: 'Asahel',
  ABISHAI: 'Abishai',
  JOAB: 'Joab',
  HUSHAI: 'Hushai',
  BENAIAH: 'Benaiah',
  ELEAZAR: 'Eleazar',
  DAVID: 'David',
  JONATHAN: 'Jonathan',
  ELHANAN: 'Elhanan',
  GOLIATH: 'Goliath',
  PHILISTINE_GOVERNORS: 'Philistine Governors',
  SERVANTS_OF_ACHISH: 'Servants of Achish',
  TWELVE_FINGERED_GIANT: 'The Twelve-Fingered Giant',
  PHILISTINE_ARCHER: 'Philistine Archer',
  LAHMI: 'Lahmi',
  ISHBIBENOB: 'Ishbibenob',
  COME_AND_FIGHT: 'Come and Fight',
  NO_BLACKSMITHS: 'No Blacksmiths in Israel',
  ISHBIBENOBS_SPEAR: "Ishbibenob's Spear",
  ROYAL_PARADE: 'Royal Parade',
  // Added for the second lesson.
  PHILISTINE_CHARIOTEERS: 'Philistine Charioteers',
  SWORD: 'Sword',
  // The opponent's Dominant in the second lesson.
  ANGEL_OF_THE_LORD: 'Angel of the Lord',
  // Added for the third lesson.
  JASHOBEAMS_SPEAR: "Jashobeam's Spear",
  PHILISTINE_CHARIOTS: 'Philistine Chariots',
  FIVE_SMOOTH_STONES: 'Five Smooth Stones',
  DISPLEASED_PHILISTINES: 'Displeased Philistines',
  SHIELDS_OF_GOLD: 'Shields of Gold',
  PHILISTINE_RAIDERS: 'Philistine Raiders',
  SIBBECHAI: 'Sibbechai',

  LOST_SOUL_PRISONER: 'Lost Soul "Prisoner" [Isaiah 42:7]',
  LOST_SOUL_SHUT_DOOR: 'Lost Soul "Shut Door" [Luke 13:25]',
  LOST_SOUL_CAPTIVE: 'Lost Soul "Captive" [II Timothy 2:26]',
  LOST_SOUL_WIDOW: 'Lost Soul "Widow" [I Kings 17:12]',
  LOST_SOUL_LOST_BOY: 'Lost Soul "Lost Boy" [Ezekiel 34:12]',
  LOST_SOUL_SHEPHERDS: 'Lost Soul "Shepherds" [I Samuel 25:7]',
  // Souls with abilities, added for the fifth lesson.
  LOST_SOUL_NOT_BY_MIGHT: 'Lost Soul "Not by Might" [Zechariah 4:6]',
  LOST_SOUL_HUNGRY: 'Lost Soul "Hungry" [Luke 15:16]',
  LOST_SOUL_ALONE: 'Lost Soul "Alone" [Ecclesiastes 4:10]',
  LOST_SOUL_HARDENED: 'Lost Soul "Hardened" [Hebrews 3:15]',
  // White Heroes of the Exodus: the opponent in lessons 4 and 5, in place of
  // the purple mighty men (Tim, 2026-11-30).
  CALEB: 'Caleb',
  JOSHUA: 'Joshua',
  HANDS_HELD_UP: 'Hands Held Up',
  AARON: 'Aaron',
  MIRIAM: 'Miriam',
  SEVENTY_ELDERS: 'Seventy Elders',
  BEZALEL: 'Bezalel',
  MOSES: 'Moses',
  JETHRO: 'Jethro',
  AHOLIAB: 'Aholiab',
  JOCHEBED: 'Jochebed',
  ZIPPORAH: 'Zipporah',

  // Added for the sixth lesson: protect. The learner plays the purple mighty
  // men and blocks with gray Herods and their men; the two blockers are named
  // by their part (6/12 and 5/5), not by their card names.
  HEROD_ARCHELAUS: 'Herod Archelaus',
  HEROD_AGRIPPA: 'Herod Agrippa',
  GRAY_BLOCKER_BIG: 'Prison Keepers',
  GRAY_BLOCKER_SMALL: 'Roman Spearman',
  LOYALTY_OF_JONATHAN: 'Loyalty of Jonathan',
  BRAVERY_OF_DAVID: 'Bravery of David',
  ISHBIBENOBS_SWORD: "Ishbibenob's Sword",
  // Turn 5's negate war: theirs negates and discards a good enhancement, ours negates theirs.
  THE_ARK_IS_TAKEN: 'The Ark Is Taken',
  JONATHANS_ARROWS: "Jonathan's Arrows",
  // Gold and purple, so it answers The Ark Is Taken on Gideon or a purple Hero.
  SLING: 'Sling',

  // Added for the seventh lesson: Fortresses, Artifacts and the Reserve.
  STOREHOUSE: 'Storehouse',
  ARK_OF_THE_COVENANT: 'Ark of the Covenant',
  WOOL_FLEECE: 'Wool Fleece',
  DAVIDS_STAFF: "David's Staff",
  PHILISTINE_OUTPOST: 'Philistine Outpost',
  ALTAR_OF_DAGON: 'Altar of Dagon',
  // Purple enhancements: the first draws if the opponent has hand advantage,
  // the second activates an Artifact.
  HAND_ADVANTAGE_ENHANCEMENT: 'Help for David',
  ACTIVATE_ARTIFACT_ENHANCEMENT: 'Dedicated to the Lord',

  // Added for the eighth lesson: choosing the blocker, withdraw and topdeck.
  // Boaz is gold and purple, the one Hero of two brigades.
  BOAZ: 'Boaz',
  EHUD: 'Ehud, the Benjamite',
  EGYPTIAN_GUARDS: 'Egyptian Guards',
  EGYPTIAN_SPEARS: 'Egyptian Spears',
  NO_STRAW: 'No Straw!',

  // Added for the ninth lesson: first strike, on a gold weapon.
  SHAMGARS_OXGOAD: "Shamgar's Oxgoad",

  // Added for the tenth lesson: mass banding, a band by a Hero of the
  // opponent's, and an answer to both.
  AS_ONE_MAN: 'As One Man',
  JAIR: 'Jair',
  KING_ACHISH: 'King Achish',
} as const;
