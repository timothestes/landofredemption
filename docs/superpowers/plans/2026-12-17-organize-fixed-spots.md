# Organize: fixed spots, play order, token piles — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Organize puts Fortresses and the Artifact pile in fixed spots, keeps cards in play order, and piles same-name tokens.

**Architecture:** All layout lives in the pure `arrangeTerritory` (`app/shared/layout/territoryArrange.ts`). The right block becomes a column laid out from the top-right corner, independent of the characters; the left side flows in input (play) order with same-name tokens as one pile unit. Callers pass cards in play order plus `isToken`.

**Tech Stack:** TypeScript, vitest (node-only).

**Spec:** `docs/superpowers/specs/2026-12-17-organize-fixed-spots-design.md`

## Global Constraints

- No SpacetimeDB module change; online still sends `move_cards_batch` with `toZone: 'territory'`.
- Pile step = 15% of card width (`PILE_STEP_RATIO`, existing). Two block rows need a fifth of a card (`MIN_ROW_STRIP_RATIO`, existing) of the Fortress row showing.
- Block column at most half of Territory's inner width.
- Layout must be a fixed point: arranging a Territory whose input order is the previous paint order gives the same positions and order (lesson auto-tidy).

## Review Focus

1. Lesson auto-tidy loops if the layout is not a fixed point (multiple face-up Artifacts, face-down pile, token piles) → test "is a fixed point".
2. Phone (Territory ~1 card tall) with many characters: characters overlap left of the block, never on it → test in Task 1.
3. More Fortresses than half the width holds: they overlap toward the corner, first Fortress stays at the corner → test in Task 1.
4. A token holding a weapon keeps its own spot, its same-name siblings still pile → test in Task 1.
5. No face-up Artifact: newest face-down card tops the pile at the corner spot → test in Task 1.

---

### Task 1: New layout in `arrangeTerritory`

**Files:**
- Modify: `app/shared/layout/territoryArrange.ts`
- Test: `app/shared/layout/__tests__/territoryArrange.test.ts`

**Interfaces:**
- Produces: `ArrangeCardInput = { id; name; type; isFaceDown; isToken?: boolean; attachedBehind; attachedInFront }` (brigade/alignment/strength/toughness/reference removed). `arrangeTerritory(cards, zone, cardWidth, cardHeight): TerritoryArrangement` unchanged otherwise; `cards` is read in play order.

- [ ] **Step 1: Rewrite the tests** (W=100, H=140, zone 1000×600 unless noted; left = 8, right = 992, top = 24):
  - first Fortress at the corner `{x: 892, y: 24}`, a second at `x: 786`; adding characters doesn't move either.
  - Artifact pile at `{x: 892, y: 170}` with or without a Fortress; adding 30 Heroes doesn't move it or the Fortress.
  - characters keep input order (Moses, Aaron, Moses → same order); a new card appended goes last.
  - three same-name tokens: one pile at the first one's place, x steps of 15; next card after the pile at `pileX + 100 + 30 + 6`.
  - token with `attachedBehind: 1` keeps its own spot; its two same-name siblings pile.
  - phone (800×150): pile at the right end, Fortress left of it, all one y; characters end before the block.
  - 12 Fortresses: first at 892, leftmost ≥ right − 492 (half width); characters' row ends short of the column.
  - no face-up Artifact: newest face-down at x 892, older ones 15 to its left each.
  - is a fixed point: re-arranging with input = previous `orderedIds` returns equal output (mix of Heroes, tokens, two face-up Artifacts, face-down, Fortresses; also on the phone zone).
  - keep: empty Territory, Heroes/Evil rows, group wrapping, weapon room, temple Artifact room, row overlap in a short Territory, one-row fallback, zone origin offset.
- [ ] **Step 2: Run** `npx vitest run app/shared/layout/__tests__/territoryArrange.test.ts` — expect the new tests to fail.
- [ ] **Step 3: Implement.** Drop `compareCardsDefault`. Block: fort row from the corner leftward in play order; pile row = pile (face-down in play order + newest plain face-up Artifact on top, anchored at the corner) then the other face-up Artifacts leftward in play order; rows wider than half squeeze toward the corner. Two rows vs one decided from zone height only. Left: units (a card, or a same-name token pile) flow in play order within `[left, right − blockWidth − groupGap]`; existing stacking / one-row fallback / squeeze apply to the left only. Paint order: left rows, fort row, pile row (other Artifacts, face-down, top).
- [ ] **Step 4: Run** the test file — PASS.
- [ ] **Step 5: Commit** (`git add` the two files).

### Task 2: Callers pass play order + `isToken`

**Files:**
- Modify: `app/play/components/MultiplayerCanvas.tsx` (`layOutTerritory`): `groupRows(territory)` instead of `groupAttached(territory, ROW_LINK)`; pass `isToken: c.isToken`; drop removed fields.
- Modify: `app/goldfish/components/GoldfishCanvas.tsx` (`handleOrganizeTerritory`): pass `isToken: c.isToken`; drop removed fields.
- Modify: `app/learn/runner/__tests__/tidyTable.ts` only if tsc requires it.

- [ ] **Step 1:** Edit the callers.
- [ ] **Step 2: Run** `npx tsc --noEmit -p .` — no new errors; `npx vitest run app/learn app/shared app/goldfish app/play` — PASS.
- [ ] **Step 3: Commit** the edited files.

### Task 3: See it

- [ ] Goldfish in the browser: play Heroes, a Fortress, Artifacts, face-down cards and several same-name tokens; press Organize after each addition; screenshot. Fortresses and pile stay put; tokens pile.
- [ ] Open the PR (spec + plan + code).
