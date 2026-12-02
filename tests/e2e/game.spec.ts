import { test, expect, type Page } from '@playwright/test';

const g = (page: Page, fn: string) => page.evaluate(`(() => { const g = window.__game; return ${fn}; })()`);

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  (page as any).__errors = errors;
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__game?.state === 'menu', null, { timeout: 30_000 });
});

test('menu buttons open real screens', async ({ page }) => {
  for (const act of ['shop', 'missions', 'achievements', 'records', 'settings']) {
    await page.click(`[data-screen=menu] [data-act=${act}]`);
    await expect(page.locator(`.screen.active[data-screen=${act}]`)).toBeVisible();
    await page.click(`.screen.active [data-act=back]`);
  }
  expect((page as any).__errors).toEqual([]);
});

test('run: lanes, jump, slide, coins, crash, restart', async ({ page }) => {
  await page.click('[data-act=play]');
  expect(await g(page, 'g.state')).toBe('playing');
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300);
  expect(await g(page, 'g.player.lane')).toBe(0);
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150);
  expect(await g(page, 'g.player.y')).toBeGreaterThan(0.3);
  await page.waitForTimeout(800);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  expect(await g(page, 'g.player.sliding')).toBe(true);
  // run until the slime gets caught (no input) — the run must end on its own
  await page.waitForFunction(() => (window as any).__game.state === 'gameover', null, { timeout: 45_000 });
  await expect(page.locator('.screen.active[data-screen=gameover]')).toBeVisible();
  expect(await g(page, 'g.distance')).toBeGreaterThan(20);
  await page.click('[data-act=retry]');
  expect(await g(page, 'g.state')).toBe('playing');
  expect((page as any).__errors).toEqual([]);
});

test('progress survives a reload', async ({ page }) => {
  await page.evaluate(() => { const g = (window as any).__game; g.save.data.coins = 4321; g.save.save(true); });
  await page.reload();
  await page.waitForFunction(() => (window as any).__game?.state === 'menu');
  expect(await g(page, 'g.save.data.coins')).toBe(4321);
});

test('graphics setting changes the renderer', async ({ page }) => {
  await page.click('[data-act=settings]');
  await page.selectOption('#set-quality', 'low');
  expect(await g(page, 'g.rs.profile.level')).toBe('low');
  expect(await g(page, 'g.rs.renderer.shadowMap.enabled')).toBe(false);
});
