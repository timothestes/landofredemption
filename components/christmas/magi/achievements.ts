import type { Game } from "./game";
import type { Home } from "./home";
import { LEVELS } from "./road";

/** The achievements that a walk to Bethlehem has earned so far. `whole`: it began in the desert, not at a later leg. */
export function earnedOnRoad(g: Game, whole: boolean): string[] {
  const keys: string[] = [];
  if (g.knocked.some((k) => k.what === "crown")) keys.push("magi-crown");
  if (g.phase === "arrived" && whole && g.men.length === 3 && g.met === null) keys.push("magi-unharmed");
  // Each level opens only once the one before it is finished.
  if (g.phase === "arrived" && g.road.level === LEVELS.length) keys.push("magi-levels");
  return keys;
}

/** The same for the walk home. `whole`: it began at the house, not at a later wall. */
export function earnedOnWayHome(h: Home, whole: boolean): string[] {
  const keys: string[] = [];
  if (h.camel !== null) keys.push("magi-camel");
  if (h.phase === "home" && whole && h.caught === null) keys.push("magi-unseen");
  return keys;
}
