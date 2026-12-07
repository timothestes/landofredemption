import { describe, it, expect } from "vitest";
import { withoutFragment } from "../withoutFragment";

// The judge invite link carries its secret after `#`. Vercel's hosted scripts send
// location.href, so every URL they report goes through this first.

describe("withoutFragment", () => {
  it("cuts everything from the first #", () => {
    expect(withoutFragment("https://landofredemption.com/invite/judge#abc#def")).toBe(
      "https://landofredemption.com/invite/judge",
    );
  });

  it("keeps the query", () => {
    expect(withoutFragment("https://x.com/a?b=1&c=2#secret")).toBe("https://x.com/a?b=1&c=2");
  });

  it("leaves a URL with no fragment unchanged", () => {
    expect(withoutFragment("https://x.com/a?b=1")).toBe("https://x.com/a?b=1");
  });

  it("handles a bare # and an empty string", () => {
    expect(withoutFragment("https://x.com/#")).toBe("https://x.com/");
    expect(withoutFragment("")).toBe("");
  });
});
