// End-to-end multiplayer test: starts the built server and plays complete
// matches of every mode with several independent browser contexts.
//
//   npm run build && npm run test:e2e
//
// Uses the `playwright` package directly. Set PW_CHROMIUM=/path/to/chrome to
// use a specific browser binary.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 18000 + Math.floor(Math.random() * 2000);
const BASE = `http://localhost:${PORT}`;
const results = [];
const consoleErrors = [];

if (!existsSync('dist/server/node.mjs') || !existsSync('dist/client/index.html')) {
  console.error('Build first: npm run build');
  process.exit(1);
}

const server = spawn(process.execPath, ['dist/server/node.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server did not start')), 10_000);
  server.stdout.on('data', (d) => {
    if (String(d).includes('listening')) {
      clearTimeout(t);
      resolve();
    }
  });
});

const launchOpts = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
const browser = await chromium.launch(launchOpts);

async function newPlayer(label, viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] ${e.message}`));
  page.setDefaultTimeout(15_000);
  return page;
}

async function createRoom(page, name, mode) {
  await page.goto(BASE);
  await page.fill('[data-testid=name-input]', name);
  await page.click(`[data-testid=mode-${mode}]`);
  await page.click('.segmented [role=radio] >> nth=0'); // short match
  await page.click('[data-testid=create-room]');
  await page.waitForSelector('[data-testid=room-code]');
  return (await page.textContent('[data-testid=room-code]')).replace(/\D/g, '');
}

async function joinByLink(page, code, name) {
  await page.goto(`${BASE}/room/${code}`);
  const gate = await page.waitForSelector('[data-testid=gate-join], [data-testid=ready]');
  if ((await gate.getAttribute('data-testid')) === 'gate-join') {
    await page.fill('[data-testid=name-input]', name);
    await page.click('[data-testid=gate-join]');
  }
  await page.waitForSelector('[data-testid=ready]');
}

async function readyAll(pages) {
  for (const p of pages) await p.click('[data-testid=ready]');
}

async function waitAny(page, selectors, timeout = 20_000) {
  return page.waitForSelector(selectors.join(', '), { timeout });
}

async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.log(`  ✗ ${name}\n    ${e.stack?.split('\n').slice(0, 3).join('\n    ')}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

console.log(`E2E against ${BASE}`);

await test('API health and catalog', async () => {
  const h = await fetch(`${BASE}/api/health`).then((r) => r.json());
  assert(h.ok, 'health');
  const c = await fetch(`${BASE}/api/catalog`).then((r) => r.json());
  assert(c.players.length > 300 && c.clubs.length > 300, 'catalog size');
  assert(!JSON.stringify(c).includes('"honours"'), 'catalog must not leak answers');
  const missing = await fetch(`${BASE}/api/rooms/999999`).then((r) => r.json());
  assert(missing.exists === false, 'unknown room reports exists:false');
});

await test('Club Guesser: full short match for 2 players + rematch', async () => {
  const a = await newPlayer('club-A');
  const b = await newPlayer('club-B', { width: 390, height: 844 });
  const code = await createRoom(a, 'Alice', 'club');
  await joinByLink(b, code, 'Bob');
  await readyAll([a, b]);
  for (let round = 1; round <= 3; round++) {
    for (const p of [a, b]) {
      await p.waitForSelector('[data-testid=club-target]', { timeout: 20_000 });
      await p.fill('[data-testid=club-search]', round % 2 ? 'real' : 'united');
      await p.keyboard.press('Enter');
      await p.click('[data-testid=club-lock]');
    }
    await a.waitForSelector('[data-testid=career]');
    await b.waitForSelector('[data-testid=career]');
    await a.click('[data-testid=next]');
    await b.click('[data-testid=next]');
    if (round < 3) await a.waitForSelector('[data-testid=career]', { state: 'detached' });
  }
  await a.waitForSelector('[data-testid=results-title]');
  await b.waitForSelector('[data-testid=results-title]');
  await a.click('[data-testid=play-again]');
  await a.waitForSelector('[data-testid=ready]');
  await b.waitForSelector('[data-testid=ready]');
  await a.context().close();
  await b.context().close();
});

await test('Who is he?: 3 players, chat reactions, spoiler shield, all guesses', async () => {
  const pages = [await newPlayer('who-A'), await newPlayer('who-B'), await newPlayer('who-C', { width: 390, height: 844 })];
  const code = await createRoom(pages[0], 'Ann', 'who');
  await joinByLink(pages[1], code, 'Ben');
  await joinByLink(pages[2], code, 'Cat');
  await readyAll(pages);
  for (let round = 1; round <= 2; round++) {
    await pages[0].waitForSelector('[data-testid=who-cards]', { timeout: 20_000 });
    // Each player can see exactly one hidden card: their own.
    for (const p of pages) {
      await p.waitForSelector('[data-testid=who-search]');
      assert((await p.locator('.who-card .mystery').count()) === 1, 'exactly one mystery card per player');
    }
    if (round === 1) {
      const otherName = (await pages[0].locator('.who-card:not(.me) .pcard-name').first().textContent()).trim();
      const surname = otherName.split(' ').pop();
      await pages[0].fill('[data-testid=chat-input]', `Is it ${surname}?`);
      await pages[0].keyboard.press('Enter');
      await pages[1].waitForSelector('.chat-msg .chat-text >> text=/Is it/');
      const shown = await pages[1].locator('.chat-msg .chat-text').last().textContent();
      if (surname.length >= 3) assert(shown.includes('•••') && !shown.includes(surname), `spoiler not masked: ${shown}`);
      await pages[1].locator('.chat-msg .react.no').last().click();
      await pages[0].waitForSelector('.react.no b');
    }
    for (const p of pages) {
      await p.fill('[data-testid=who-search]', 'lionel');
      await p.keyboard.press('Enter');
      await p.click('[data-testid=confirm-guess]');
    }
    for (const p of pages) await p.waitForSelector('[data-testid=next]');
    for (const p of pages) await p.click('[data-testid=next]');
  }
  await pages[0].waitForSelector('[data-testid=results-title]');
  for (const p of pages) await p.context().close();
});

await test('He is Him: turn-based tiles, wrong guesses, reveal', async () => {
  const a = await newPlayer('him-A');
  const b = await newPlayer('him-B', { width: 390, height: 844 });
  const code = await createRoom(a, 'Art', 'him');
  await joinByLink(b, code, 'Bee');
  await readyAll([a, b]);
  for (let round = 1; round <= 3; round++) {
    for (const p of [a, b]) await p.waitForSelector('[data-testid=him-board]', { timeout: 20_000 });
    // Open four tiles, alternating turns.
    for (let k = 0; k < 4; k++) {
      // Make sure both browsers show the same server state before comparing them.
      const before = await a.locator('.tile.open').count();
      await b.waitForFunction((n) => document.querySelectorAll('.tile.open').length === n, before);
      const mover = (await a.locator('.turn-banner.mine').count()) ? a : b;
      const other = mover === a ? b : a;
      assert((await other.locator('.tile:not(.open):not([disabled])').count()) === 0, 'only the turn holder can open tiles');
      await mover.locator('.tile:not(.open)').first().click();
      for (const p of [a, b]) await p.waitForFunction((n) => document.querySelectorAll('.tile.open').length > n, before);
    }
    // Both guess a (most likely) wrong player.
    for (const [p, q] of [
      [a, 'pele'],
      [b, 'cafu'],
    ]) {
      if (await p.locator('[data-testid=him-search]').count()) {
        await p.fill('[data-testid=him-search]', q);
        await p.keyboard.press('Enter');
        await p.click('[data-testid=confirm-guess]');
      }
    }
    await a.waitForSelector('[data-testid=him-reveal]');
    await b.waitForSelector('[data-testid=him-reveal]');
    await a.click('[data-testid=next]');
    await b.click('[data-testid=next]');
    if (round < 3) await a.waitForSelector('[data-testid=him-reveal]', { state: 'detached' });
  }
  await a.waitForSelector('[data-testid=results-title]');
  await a.context().close();
  await b.context().close();
});

await test('Refresh mid-round keeps your seat; leaving ends the round for the others', async () => {
  const a = await newPlayer('re-A');
  const b = await newPlayer('re-B');
  const code = await createRoom(a, 'Ray', 'club');
  await joinByLink(b, code, 'Sam');
  await readyAll([a, b]);
  await a.waitForSelector('[data-testid=club-target]', { timeout: 20_000 });
  const target = await a.textContent('[data-testid=club-target]');
  await a.fill('[data-testid=club-search]', 'arsenal');
  await a.keyboard.press('Enter');
  // Wait until the server has echoed the pick back before refreshing.
  await a.waitForSelector('[data-synced-picks="1"]');
  await a.reload();
  await a.waitForSelector('[data-testid=club-target]');
  assert((await a.textContent('[data-testid=club-target]')) === target, 'same round after reload');
  assert((await a.locator('.pick-slot.filled').count()) === 1, 'picks survive a reload');
  assert((await b.locator('.standings li').count()) === 2, 'still two players');
  await a.click('[data-testid=club-lock]');
  // Bob leaves: the round must not wait for him.
  await b.goto(BASE);
  await b.waitForTimeout(200);
  await a.waitForSelector('[data-testid=career]', { timeout: 20_000 });
  await a.context().close();
  await b.context().close();
});

await test('Thai UI and join errors', async () => {
  const p = await newPlayer('th', { width: 390, height: 844 });
  await p.goto(BASE);
  await p.click('[data-testid=lang-toggle]');
  await p.waitForSelector('text=สร้างห้อง');
  await p.fill('[data-testid=name-input]', 'ก้อง');
  await p.fill('[data-testid=code-input]', '999999');
  await p.click('[data-testid=join-room]');
  await p.waitForSelector('.form-error');
  await p.context().close();
});

await browser.close();
server.kill();

const failed = results.filter((r) => !r.ok);
const errs = consoleErrors.filter((e) => !/WebSocket is closed before the connection is established/.test(e));
console.log(`\n${results.length - failed.length}/${results.length} scenarios passed`);
if (errs.length) {
  console.log(`\nBrowser console errors (${errs.length}):`);
  for (const e of errs) console.log('  ' + e);
}
process.exit(failed.length || errs.length ? 1 : 0);
