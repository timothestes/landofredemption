import { findCard, classIsTerritory, classIsWarrior, classIsWeapon } from '@/lib/cards/lookup';
import {
  artifactLimit, attachKind, attachesAsArtifact, goesOnAsPlaced, isArtifactKind, placedOnWhat, type AttachKind,
} from '@/spacetimedb/src/attachRules';
import type { GameCard } from '../types';
import { GAME_CARD_LINK, MAX_EQUIPPED_WEAPONS_PER_WARRIOR, attachedChain } from './equipLayout';

/** The fields a class test needs off a GameCard. */
type ClassFields = Pick<GameCard, 'cardName' | 'cardSet' | 'cardImgFile'> &
  Partial<Pick<GameCard, 'cardClass'>>;

/** Forge cards are not in the public card index, so `findCard` can't tell you
 *  their class — their class rides `cardClass` from the granted forge resolver.
 *  When `cardClass` is set (including to '') it is authoritative: a forge card
 *  must never inherit the class of a same-named public card. Everything else
 *  resolves through the public index as before. */
function classOf(card: ClassFields): string | undefined {
  if (card.cardClass !== undefined) return card.cardClass;
  return findCard(card.cardName, card.cardSet, card.cardImgFile)?.class;
}

export function gameCardIsWarrior(card: ClassFields): boolean {
  return classIsWarrior(classOf(card));
}

export function gameCardIsWeapon(card: ClassFields): boolean {
  return classIsWeapon(classOf(card));
}

export function gameCardIsArtifact(card: Pick<GameCard, 'type'>): boolean {
  return isArtifactKind(card.type);
}

/** `card` is on `host` as an active Artifact, not as a weapon. */
export function isOnAsArtifact(card: Pick<GameCard, 'cardName' | 'type'>, host: Pick<GameCard, 'type'>): boolean {
  return attachesAsArtifact({ cardName: card.cardName, cardType: card.type }, { cardType: host.type });
}

/** How `card` is on `host`: as an Artifact it holds, as an Enhancement placed
 *  on it, or as a weapon. */
export function attachKindOn(
  card: Pick<GameCard, 'cardName' | 'type' | 'specialAbility'>,
  host: Pick<GameCard, 'cardName' | 'type'>,
): AttachKind {
  return attachKind(
    { cardName: card.cardName, cardType: card.type, specialAbility: card.specialAbility },
    { cardName: host.cardName, cardType: host.type },
  );
}

/** The warrior has room for a weapon. An Artifact or a placed Enhancement on
 *  him doesn't count. */
export function hasRoomForWeapon(warrior: GameCard, zoneCards: GameCard[]): boolean {
  const weapons = zoneCards.filter((c) => c.equippedTo === warrior.instanceId && attachKindOn(c, warrior) === 'weapon');
  return weapons.length < MAX_EQUIPPED_WEAPONS_PER_WARRIOR;
}

/** A Territory-class card that says "Place on …": it stays on the card it is
 *  placed on. Other "Place on" Enhancements are played in battle and are left
 *  to the players. */
export function gameCardIsPlaced(card: ClassFields & Pick<GameCard, 'specialAbility'>): boolean {
  return classIsTerritory(classOf(card)) && placedOnWhat(card.specialAbility) !== null;
}

/** The cards in `zoneCards` that `card` would attach to if it were dropped on
 *  them as a placed Enhancement: face up and the kind of card it names. Never
 *  itself or anything attached to it. There is no limit on how many one card
 *  can have. Cards that stand on their own come first. */
export function placedHostsFor(card: GameCard, zoneCards: GameCard[]): GameCard[] {
  if (!gameCardIsPlaced(card)) return [];
  const rule = { cardType: card.type, specialAbility: card.specialAbility };
  const own = new Set([
    card.instanceId,
    ...attachedChain(card.instanceId, zoneCards, GAME_CARD_LINK).map((c) => c.instanceId),
  ]);
  const hosts = zoneCards.filter(
    (host) =>
      !own.has(host.instanceId) &&
      !host.isFlipped &&
      goesOnAsPlaced(rule, { cardName: host.cardName, cardType: host.type }),
  );
  return [...hosts.filter((h) => !h.equippedTo), ...hosts.filter((h) => h.equippedTo)];
}

/** The cards in `zoneCards` that `artifact` would attach to if it were dropped
 *  on them: face up, able to hold it, and with room left. Never itself or
 *  anything attached to it. Cards that stand on their own come first. */
export function artifactHostsFor(artifact: GameCard, zoneCards: GameCard[]): GameCard[] {
  if (!gameCardIsArtifact(artifact)) return [];
  const rule = (c: GameCard) => ({
    cardName: c.cardName, cardType: c.type, identifier: c.identifier, brigade: c.brigade, reference: c.reference,
  });
  const own = new Set([
    artifact.instanceId,
    ...attachedChain(artifact.instanceId, zoneCards, GAME_CARD_LINK).map((c) => c.instanceId),
  ]);
  const hosts = zoneCards.filter((host) => {
    if (own.has(host.instanceId) || host.isFlipped) return false;
    const taken = zoneCards.filter(
      (c) => c.equippedTo === host.instanceId && c.instanceId !== artifact.instanceId && isOnAsArtifact(c, host),
    );
    return taken.length < artifactLimit(rule(host), rule(artifact));
  });
  return [...hosts.filter((h) => !h.equippedTo), ...hosts.filter((h) => h.equippedTo)];
}
