import type { Game } from "./game";
import type { Home } from "./home";

/** Past the first rock. */
const SET_OUT = 1200;

/** The achievements that a walk to Bethlehem has earned so far. `whole`: it began in the desert, not at a later leg. */
export function earnedOnRoad(g: Game, whole: boolean): string[] {
  const keys: string[] = [];
  if (g.dist > SET_OUT) keys.push("magi-set-out");
  if (g.met !== null) keys.push("magi-reunited");
  if (g.knocked.some((k) => k.what === "crown")) keys.push("magi-crown");
  if (g.phase === "arrived") {
    keys.push("magi-house");
    if (g.men.length === 3) keys.push("magi-all-three");
    if (g.men.length === 3 && g.met === null && whole) keys.push("magi-unharmed");
  }
  return keys;
}

/** The same for the walk home. `whole`: it began at the house, not at a later wall. */
export function earnedOnWayHome(h: Home, whole: boolean): string[] {
  if (h.phase !== "home") return [];
  return h.caught === null && whole ? ["magi-home", "magi-unseen"] : ["magi-home"];
}
