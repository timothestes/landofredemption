import { describe, it, expect } from "vitest";
import {
  INVITE_STORAGE_KEY,
  STORED_INVITE_MAX_AGE_MS,
  inviteTokenStaysStored,
  isInviteToken,
  judgeInviteUrl,
  pickInviteToken,
  type JudgeInviteState,
} from "../judgeInvites";

const TOKEN = "A".repeat(21) + "-_" + "z9".repeat(10); // 43 base64url characters
const OTHER = "B".repeat(43);
const NOW = 1_800_000_000_000;
const stored = (token: string, savedAt: number) => JSON.stringify({ token, savedAt });

describe("isInviteToken", () => {
  it("accepts 43 base64url characters", () => {
    expect(TOKEN).toHaveLength(43);
    expect(isInviteToken(TOKEN)).toBe(true);
  });

  it.each([
    ["42 characters", "A".repeat(42)],
    ["44 characters", "A".repeat(44)],
    ["a plus sign", "+" + "A".repeat(42)],
    ["a slash", "/" + "A".repeat(42)],
    ["padding", "A".repeat(42) + "="],
    ["a path", "/invite/judge/" + "A".repeat(29)],
  ])("refuses %s", (_label, value) => {
    expect(isInviteToken(value)).toBe(false);
  });

  it("refuses anything that is not a string", () => {
    for (const v of [undefined, null, 42, {}, ["A".repeat(43)]]) expect(isInviteToken(v)).toBe(false);
  });
});

describe("judgeInviteUrl", () => {
  it("puts the token after #, never in the path or query", () => {
    const url = judgeInviteUrl("https://landofredemption.com", TOKEN);
    expect(url).toBe(`https://landofredemption.com/invite/judge#${TOKEN}`);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/invite/judge");
    expect(parsed.search).toBe("");
    expect(parsed.hash).toBe(`#${TOKEN}`);
  });
});

describe("pickInviteToken", () => {
  it("uses the storage key the page reads", () => {
    expect(INVITE_STORAGE_KEY).toBe("lor.judgeInvite");
  });

  it("a valid fragment wins over a stored token and is stored with savedAt", () => {
    const r = pickInviteToken(`#${TOKEN}`, stored(OTHER, NOW - 1000), NOW);
    expect(r.token).toBe(TOKEN);
    expect(JSON.parse(r.store!)).toEqual({ token: TOKEN, savedAt: NOW });
  });

  it("an invalid fragment clears storage and never falls back to a stored token", () => {
    expect(pickInviteToken("#not-a-token", stored(OTHER, NOW - 1000), NOW)).toEqual({ token: null, store: null });
    expect(pickInviteToken(`#${TOKEN}x`, stored(OTHER, NOW - 1000), NOW)).toEqual({ token: null, store: null });
  });

  it("a bare # is a present, invalid fragment", () => {
    expect(pickInviteToken("#", stored(OTHER, NOW - 1000), NOW)).toEqual({ token: null, store: null });
  });

  it("no fragment: a stored token under 24 hours old is used and kept", () => {
    const raw = stored(TOKEN, NOW - STORED_INVITE_MAX_AGE_MS);
    expect(pickInviteToken("", raw, NOW)).toEqual({ token: TOKEN, store: raw });
  });

  it.each([
    ["older than 24 hours", stored(TOKEN, NOW - STORED_INVITE_MAX_AGE_MS - 1)],
    ["saved in the future", stored(TOKEN, NOW + 60_000)],
    ["unparsable", "{not json"],
    ["a bad token", stored("short", NOW - 1000)],
    ["no savedAt", JSON.stringify({ token: TOKEN })],
    ["not an object", JSON.stringify(TOKEN)],
  ])("no fragment, stored value %s: no token, storage cleared", (_label, raw) => {
    expect(pickInviteToken("", raw, NOW)).toEqual({ token: null, store: null });
  });

  it("nothing anywhere: no token, storage cleared", () => {
    expect(pickInviteToken("", null, NOW)).toEqual({ token: null, store: null });
  });
});

describe("inviteTokenStaysStored", () => {
  it("keeps the token only while the person may still accept", () => {
    const all: JudgeInviteState[] = [
      "ok", "signed_out", "dead", "ended", "is_host", "already_judge", "blocked", "is_player", "full",
    ];
    // signed_out: a session that lapsed between page load and the call; they sign in and come back.
    expect(all.filter(inviteTokenStaysStored)).toEqual(["ok", "signed_out", "already_judge"]);
  });
});
