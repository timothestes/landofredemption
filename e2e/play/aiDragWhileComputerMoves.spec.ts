import { test, expect, type Page } from '@playwright/test';
import { newGame } from '@/lib/aiGames/replay';
import { advanceTable, settle, type Table } from '@/app/play/ai/offers';

// The computer moves while a Dominant is being dragged, and its move asks for a
// card that negates. The table used to stop answering clicks until a reload.

/** The computer is to move, a Dominant can be dragged, and move `index` leads to "Negate it, or lose …". */
function findGame() {
  let r = 7;
  const random = (n: number) => (r = (r * 48271) % 2147483647) % n;
  for (let seed = 1; seed < 400; seed++) {
    let table: Table = settle(newGame('K', seed), 0);
    for (let i = 0; i < 300 && table.state.decision; i++) {
      const { decision: d } = table.state;
      if (d.player === 1 && table.held?.decision!.options.some((o) => o.cards.length > 0)) {
        const index = d.options.findIndex((_, n) => {
          const next = advanceTable(table, n, 0).state.decision;
          return next?.kind === 'specialInitiative' && next.player === 0 && next.options.some((o) => o.cards.length > 0);
        });
        if (index >= 0) return { index, saved: { id: '00000000-0000-4000-8000-000000000000', deck: 'K', seed, level: 'easy', table: { ...table, steps: undefined } } };
      }
      table = advanceTable(table, random(d.options.length), 0);
    }
  }
  throw new Error('no such game found');
}

/** The cards in hand that can be picked up, by their middle on the page. */
const inHand = (page: Page) => page.evaluate(() => {
  const stage = (window as any).Konva.stages.at(-1);
  const at = stage.container().getBoundingClientRect();
  return stage.find((n: any) => n.draggable())
    .map((n: any) => n.getClientRect())
    .filter((b: any) => b.y > at.height * 0.75)
    .map((b: any) => ({ x: at.x + b.x + b.width / 2, y: at.y + b.y + b.height / 2 }));
});

test('a card held while the computer moves does not lock the table', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium-desktop', 'drags with a mouse');
  const { index, saved } = findGame();
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.addInitScript((game) => {
    localStorage.setItem('lor-ai-game-3', game);
    // The computer moves when the test says so.
    (window as any).Worker = class {
      onmessage?: (e: { data: number }) => void;
      postMessage() { (window as any).computerMoves = (data: number) => this.onmessage?.({ data }); }
      terminate() {}
    };
  }, JSON.stringify(saved));
  await page.goto('/play/ai');
  await page.getByRole('button', { name: /Continue your game/ }).click();
  await page.waitForFunction(() => (window as any).computerMoves);
  await expect.poll(async () => (await inHand(page)).length).toBeGreaterThan(0);

  const [card] = await inHand(page);
  await page.mouse.move(card.x, card.y);
  await page.mouse.down();
  await page.mouse.move(card.x + 30, card.y - 60, { steps: 5 });
  await page.evaluate((n) => (window as any).computerMoves(n), index);
  await expect(page.getByText(/Negate it, or lose/)).toBeVisible({ timeout: 15_000 });
  await page.mouse.move(card.x, 400, { steps: 5 });
  await page.mouse.up();

  // It goes back to the hand, and a card that negates can be picked.
  await expect(page.getByText(/Only a card that can negate/)).toBeVisible();
  const [negates] = await inHand(page);
  await page.mouse.click(negates.x, negates.y);
  await expect(page.getByRole('button', { name: /^Play to negate / }).first()).toBeVisible();
});
