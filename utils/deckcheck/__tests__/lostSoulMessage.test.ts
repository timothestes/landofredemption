import { describe, it, expect } from "vitest";
import { lostSoulCountMessage } from "../lostSoulMessage";
import { getRequiredLostSouls, getT2RequiredLostSouls } from "../rules";

describe("lostSoulCountMessage", () => {
  it("says what the deck needs, what it has, why the Hopper is left out, and what to do", () => {
    // The deck builder screenshot: 62 cards, 9 Lost Souls + 1 Hopper.
    expect(lostSoulCountMessage(62, 9, 1, getRequiredLostSouls)).toBe(
      "Too many Lost Souls: a 62-card main deck needs exactly 8, and yours has 9 (Hopper Lost Souls don't count). Remove 1 Lost Soul (not a Hopper)."
    );
  });

  it("leaves the Hopper note out when the deck has no Hopper", () => {
    expect(lostSoulCountMessage(62, 7, 0, getRequiredLostSouls)).toBe(
      "Too few Lost Souls: a 62-card main deck needs exactly 8, and yours has 7. Add 1 Lost Soul."
    );
  });

  it("suggests a swap when removing would drop the requirement too", () => {
    // 57 cards need 8; removing one leaves 56 cards, which need 7.
    expect(lostSoulCountMessage(57, 9, 0, getRequiredLostSouls)).toContain(
      "Swap 1 Lost Soul for another card."
    );
  });

  it("suggests a swap when adding would raise the requirement too", () => {
    // 63 cards need 8; adding one makes 64 cards, which need 9.
    expect(lostSoulCountMessage(63, 7, 0, getRequiredLostSouls)).toContain(
      "Swap 1 card for a Lost Soul."
    );
  });

  it("uses plurals for more than one", () => {
    expect(lostSoulCountMessage(50, 0, 1, getRequiredLostSouls)).toContain(
      "Swap 7 cards for Lost Souls (not Hoppers)."
    );
  });

  // Apply the suggested fix and check the deck then meets its chart.
  function applyFix(message: string, size: number, counting: number) {
    const m = message.match(/(Remove|Add|Swap) (\d+)( Lost Soul| card)/);
    if (!m) throw new Error(`no fix in: ${message}`);
    const n = Number(m[2]);
    if (m[1] === "Remove") return { size: size - n, counting: counting - n };
    if (m[1] === "Add") return { size: size + n, counting: counting + n };
    // Swap: "Swap N Lost Souls for …" takes them out; "Swap N cards for Lost Souls" puts them in.
    return { size, counting: m[3] === " Lost Soul" ? counting - n : counting + n };
  }

  const charts = [
    { name: "Type 1", requiredFor: getRequiredLostSouls, min: 50, max: 70 },
    { name: "Type 2", requiredFor: getT2RequiredLostSouls, min: 100, max: 140 },
  ];

  for (const { name, requiredFor, min, max } of charts) {
    it(`${name}: every suggested fix leaves a legal size with the right count`, () => {
      for (let size = min; size <= max; size++) {
        const required = requiredFor(size);
        for (let counting = 0; counting <= required + 5; counting++) {
          if (counting === required || counting > size) continue;
          const after = applyFix(lostSoulCountMessage(size, counting, 0, requiredFor), size, counting);
          expect(after.size).toBeGreaterThanOrEqual(min);
          expect(after.size).toBeLessThanOrEqual(max);
          expect(after.counting).toBe(requiredFor(after.size));
        }
      }
    });
  }
});
