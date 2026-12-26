import { describe, expect, it } from "vitest";
import { earnedOnRoad, earnedOnWayHome } from "../achievements";
import { LEGS, newGame, step, throwStone, STEP } from "../game";
import { HOME_X, newHome, stepHome, throwAhead } from "../home";
import { LEVELS } from "../road";

const arrived = () => Object.assign(newGame(), { dist: 14900, phase: "arrived" as const });

describe("on the road", () => {
  it("gives No man left behind only for a whole walk with all three, none of them lost on the way", () => {
    expect(earnedOnRoad(newGame(), true)).toEqual([]);
    expect(earnedOnRoad(arrived(), true)).toEqual(["magi-unharmed"]);
    // Tried again from a later leg.
    expect(earnedOnRoad(arrived(), false)).toEqual([]);
    // One fell behind, and was met again.
    expect(earnedOnRoad(Object.assign(arrived(), { met: 40 }), true)).toEqual([]);
    const two = arrived();
    two.men.pop();
    expect(earnedOnRoad(two, true)).toEqual([]);
  });

  it("gives the one for every level at the end of the last, tried again or not", () => {
    const { road } = newGame();
    const at = (level: number) => Object.assign(newGame(2, undefined, { ...road, level }), { dist: 14900 });
    const done = (level: number) => earnedOnRoad(Object.assign(at(level), { phase: "arrived" as const }), false);
    expect(done(LEVELS.length)).toEqual(["magi-levels"]);
    expect(done(LEVELS.length - 1)).toEqual([]);
    expect(earnedOnRoad(at(LEVELS.length), false)).toEqual([]);
  });

  it("gives the crown when a stone takes it off Herod", () => {
    const g = newGame(2);
    g.stones = 5;
    let crown = false;
    for (let t = 0; t < 8 && !crown; t += STEP) {
      g.safe = 1; // Nothing touches them, so that they get there.
      if (g.herod && g.herod.ahead < 310) throwStone(g);
      step(g, STEP);
      crown = earnedOnRoad(g, false).includes("magi-crown");
    }
    expect(g.dist).toBeGreaterThan(LEGS[2].at);
    expect(crown).toBe(true);
  });
});

describe("on the way home", () => {
  it("gives nothing until they are home", () => {
    expect(earnedOnWayHome(newHome(), true)).toEqual([]);
  });

  it("gives the camel one when a stone hits it, before they are home", () => {
    const h = Object.assign(newHome(), { dist: HOME_X - 400, stones: 99, guards: [] });
    for (let i = 0; i < 40 && h.camel === null; i++) {
      h.dist += 10;
      throwAhead(h, 300);
      for (let t = 0; t < 1; t += STEP) stepHome(h, STEP);
    }
    expect(h.phase).toBe("walking");
    expect(earnedOnWayHome(h, false)).toEqual(["magi-camel"]);
  });

  it("gives Unseen only for a whole walk without being caught", () => {
    const home = () => {
      const h = newHome();
      h.dist = HOME_X;
      stepHome(h, STEP);
      return h;
    };
    expect(earnedOnWayHome(home(), true)).toEqual(["magi-unseen"]);
    expect(earnedOnWayHome(home(), false)).toEqual([]);
    expect(earnedOnWayHome(Object.assign(home(), { caught: { at: 3, gift: "gold" as const } }), true)).toEqual([]);
  });
});
