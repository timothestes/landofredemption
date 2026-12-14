# Organize Territory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An "Organize" button in the bottom-right corner of the player's own Territory that lays every Territory card out in tidy rows by type, in Goldfish and online games.

**Architecture:** One pure layout function (`app/shared/layout/territoryArrange.ts`) returns paint order + top-left positions in virtual px. Goldfish applies it through a new `ARRANGE_TERRITORY` reducer action (one Undo entry). Online converts to 0–1 DB positions with `toDbPos` and sends the existing `move_cards_batch` reducer with `toZone: 'territory'` — no SpacetimeDB change. One shared HTML button component, placed with `virtualToScreen`.

**Tech Stack:** Next.js 15 / React 19, react-konva canvases, vitest (node-only, no DOM), lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-13-organize-territory-design.md`

## Global Constraints

- Territory only: never touch `battle`, `land-of-bondage`, or opponent cards.
- Group order: Characters → Fortress/Site/City → Artifact/Covenant/Curse → everything else → face-down (face-down cards keep their current relative order, never sorted by type).
- Inside a group: `compareCardsDefault` from `lib/cards/defaultSort.ts`.
- Weapon room: `EQUIP_OFFSET_RATIO` (0.18) from `app/goldfish/utils/equipLayout.ts`, per attached weapon, up-left of its host.
- No SpacetimeDB module change; online uses `gameState.moveCardsBatch(idsJson, 'territory', positionsJson, '')`.
- Button hidden when Territory is empty, for spectators, in lessons, and when the game is not `playing` (online).
- Button copy: label "Organize", `title="Organize Territory"`, `aria-label="Organize Territory"`, lucide `LayoutGrid`.

## Review Focus

1. A warrior with a weapon at the left edge or top row: the weapon must stay inside Territory (slot reserves its room) — test in Task 1.
2. More cards than fit: every card's top-left stays inside the zone and its top strip shows (rows overlap, never run off the bottom) — test in Task 1.
3. Face-down cards: placed after all face-up groups, in input order, never ordered by `type` — test in Task 1.
4. A dual type with a character part (`"Evil Character/Fortress"`, `"GE/Hero"`) goes with Characters — test in Task 1.
5. Online: attached weapons must not be in the batch (their spot is derived from the host); sending them would bump their paint order above their warrior — covered by Task 3's filter + browser check.

---

### Task 1: Pure layout `arrangeTerritory`

**Files:**
- Create: `app/shared/layout/territoryArrange.ts`
- Test: `app/shared/layout/__tests__/territoryArrange.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface ArrangeCardInput {
    id: string; name: string; type: string;
    brigade?: string; alignment?: string; strength?: string; toughness?: string; reference?: string;
    isFaceDown: boolean;
    /** Weapons attached to this card (drawn up-left of it). 0 for most cards. */
    weaponCount: number;
  }
  export interface ArrangeZone { x: number; y: number; width: number; height: number }
  export interface TerritoryArrangement {
    /** Paint order: rows top to bottom, left to right. */
    orderedIds: string[];
    /** Top-left of each card, virtual px. */
    positions: Record<string, { x: number; y: number }>;
  }
  export function territoryGroup(type: string, isFaceDown: boolean): 0 | 1 | 2 | 3 | 4;
  export function arrangeTerritory(cards: ArrangeCardInput[], zone: ArrangeZone, cardWidth: number, cardHeight: number): TerritoryArrangement;
  ```
  Constants: `TOP_PAD = 24` (label strip), `EDGE_PAD = 8`, `CARD_GAP = 6`, group gap `Math.round(cardWidth * 0.4)`.

- [ ] **Step 1: Write the failing tests** (`zone = {x:0,y:0,width:1000,height:600}`, card 100×140 unless noted)
  - `territoryGroup`: `'Hero'`, `'Evil Character'`, `'Hero Token'`, `'GE/Hero'`, `'Evil Character/Fortress'` → 0; `'Fortress'`, `'Site'`, `'City'` → 1; `'Artifact'`, `'Covenant'`, `'Curse'` → 2; `'GE'`, `'EE'`, `'Dominant'`, `'Lost Soul'`, `''` → 3; any type with `isFaceDown: true` → 4.
  - "groups in order": input `[GE a, Site b, Hero c, Artifact d]` → `orderedIds` = `[c, b, d, a]`.
  - "one row, edge to edge": 3 Heroes → x = 8, 114, 220; y all 24.
  - "new group starts a new row only when it does not fit": zone width 600, 4 Heroes + 2 Sites → Sites on row 2 (y = 24 + 140 + 6); zone width 1000 → Sites on row 1 after a 40px group gap (first Site x = 8 + 4·106 − 6 + 40).
  - "long group wraps": zone width 450, 6 Heroes → 4 on row 1, 2 on row 2.
  - "weapon room": a Hero with `weaponCount: 1` first in the row → its x = 8 + 18, y = 24 + 25.2 (0.18·140); the next card's x = 8 + 18 + 100 + 6.
  - "rows overlap but stay inside": zone height 300, 12 Heroes, width 450 (3 rows) → every y + 140 ≤ 300 and rows strictly increasing.
  - "face-down keep input order": `[fd Hero z, fd GE y]` after a face-up GE → order `[GE, z, y]`.
  - "empty input" → `{ orderedIds: [], positions: {} }`.
- [ ] **Step 2:** `npx vitest run app/shared/layout/__tests__/territoryArrange.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implement.** Sort a copy: group, then `compareCardsDefault` for groups 0–3; group 4 keeps input order (stable sort). Flow: slot width = `cardWidth + dx·weaponCount` (dx = 0.18·cardWidth); before placing a group, if the current row is non-empty and `rowX + groupGap + groupWidth > right edge`, start a new row; cards within a group wrap when the next slot does not fit. Each row's top extra = max `dy·weaponCount` in the row; host y = rowTop + rowExtra; host x = slotX + dx·weaponCount. Row height = `cardHeight + rowExtra`; rows separated by `CARD_GAP`. If the last row's bottom passes `zone.y + zone.height − EDGE_PAD`, scale every row's step by `(availH − lastRowHeight) / sum(stepsBeforeLast)` (clamp ≥ 0). Positions are absolute (`zone.x` / `zone.y` added).
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5:** `git add app/shared/layout/territoryArrange.ts app/shared/layout/__tests__/territoryArrange.test.ts && git commit -m "feat(play): territory organize layout"`

### Task 2: Goldfish — action + button

**Files:**
- Modify: `app/shared/types/gameCard.ts` (add `'ARRANGE_TERRITORY'` to `ActionType`)
- Modify: `app/goldfish/state/gameActions.ts` (creator), `app/goldfish/state/GameContext.tsx` (expose `arrangeTerritory`), `app/goldfish/state/gameReducer.ts` (case)
- Create: `app/shared/components/OrganizeTerritoryButton.tsx`
- Modify: `app/goldfish/components/GoldfishCanvas.tsx`
- Test: `app/goldfish/state/__tests__/gameReducer.arrangeTerritory.test.ts`

**Interfaces:**
- Consumes: `arrangeTerritory`, `ArrangeCardInput` (Task 1).
- Produces:
  - `actions.arrangeTerritory(cardInstanceIds: string[], positions: Record<string, { posX: number; posY: number }>): GameAction` → `createAction('ARRANGE_TERRITORY', { cardInstanceIds, positions })`.
  - `OrganizeTerritoryButton({ right, bottom, isTouch, onClick }: { right: number; bottom: number; isTouch: boolean; onClick: () => void })` — absolutely positioned so its bottom-right corner sits at screen point (`right`, `bottom`) minus a 6px inset; reused in Task 3.

- [ ] **Step 1: Failing reducer tests** (copy `makeCard`/`makeState` from `gameReducer.deckSpread.test.ts`):
  - sets `posX/posY` of listed cards, and Territory order becomes listed ids first (given order), then unlisted cards (weapons) in their old order;
  - a weapon (`equippedTo` set) keeps `equippedTo`, `posX` untouched;
  - pushes one history entry (`history.length` +1) and `undoAction` restores the old positions;
  - cards not in Territory listed in the payload are ignored (zones unchanged).
- [ ] **Step 2:** `npx vitest run app/goldfish/state/__tests__/gameReducer.arrangeTerritory.test.ts` → FAIL.
- [ ] **Step 3:** Add the action type, creator, context callback, reducer case.
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Button + wiring.** In GoldfishCanvas: `handleOrganizeTerritory` builds `ArrangeCardInput[]` from `state.zones.territory` hosts (`!c.equippedTo`; `weaponCount` = territory cards with `equippedTo === c.instanceId`; `isFaceDown: c.isFlipped`), calls `arrangeTerritory(inputs, zoneLayout.territory, cardWidth, cardHeight)`, maps to `{posX, posY}` and dispatches. Render `<OrganizeTerritoryButton>` in the DOM-overlay section at `virtualToScreen(territory.x + territory.width, territory.y + territory.height, scale, offsetX, offsetY)`, only when `state.zones.territory.length > 0`.
- [ ] **Step 6:** `npx tsc --noEmit -p .` → no new errors in touched files.
- [ ] **Step 7:** commit the files above: `feat(goldfish): Organize button tidies Territory`.

### Task 3: Online — button

**Files:**
- Modify: `app/play/components/MultiplayerCanvas.tsx`

**Interfaces:**
- Consumes: `arrangeTerritory` (Task 1), `OrganizeTerritoryButton` (Task 2), `toDbPos` (`app/play/utils/coordinateTransforms.ts`), `gameState.moveCardsBatch`.

- [ ] **Step 1:** `handleOrganizeTerritory`: hosts = `myCards['territory']` with `equippedToInstanceId === 0n`; `weaponCount` from the rest; `isFaceDown: card.isFlipped`; `type: card.cardType`; layout with `myZones['territory']` and `myTerritoryCard.cardWidth/cardHeight`; convert each position with `toDbPos(x, y, zone, 'my', { cardWidth, cardHeight })` (territory card size) to `String`s; call `gameState.moveCardsBatch(JSON.stringify(orderedIds), 'territory', JSON.stringify(positions), '')`.
- [ ] **Step 2:** Render the button next to the detach overlay, at the bottom-right of `myZones['territory']` via `virtualToScreen`, gated: `!isSpectator && !isLesson && !lessonGate && gameStatus === 'playing' && (myCards['territory']?.length ?? 0) > 0 && !isCardDraggingUi`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` clean for the file; `npx vitest run app/play app/goldfish app/shared` passes.
- [ ] **Step 4:** commit: `feat(play): Organize button in online games`.

### Task 4: See it work + PR

- [ ] Goldfish in the browser (dev server from the worktree with `npm --prefix`): scatter ~20 cards incl. a weapon on a warrior and a face-down card, click Organize, screenshot; Undo restores. Check the button sits above the Land of Bondage label and doesn't cover cards at rest.
- [ ] Online (solo game): same click, screenshot; the far seat sees the same rows mirrored.
- [ ] Phone viewport (touch): button reachable, ≥44px, follows the camera.
- [ ] Push, open PR with screenshots.
