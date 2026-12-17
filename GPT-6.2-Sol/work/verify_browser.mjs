import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '../game/node_modules/playwright-core/index.mjs';
import { AUGMENTS, ITEM_BY_ID, PROGRAMS } from '../game/src/items.js';
import { createPlayerPilot, PILOT_BUILD } from './bench_player.mjs';

const config = JSON.parse(await readFile(new URL('../ENVIRONMENT.json', import.meta.url), 'utf8')).browsers.automation;
const { deviceScaleFactor, ...viewport } = config.viewport;
const origin = process.env.NACHTLEITUNG_URL || 'http://localhost:4173';
const review = new URL('./review/', import.meta.url);
const temporary = new URL('./browser-tmp/', import.meta.url);
await Promise.all([mkdir(review, { recursive: true }), mkdir(temporary, { recursive: true })]);
process.env.TMPDIR = fileURLToPath(temporary);
const browser = await chromium.launch({ executablePath: config.executablePath, args: config.args });
const reports = {};
const errors = [];
let page;

async function visit() {
  const context = await browser.newContext({ viewport, deviceScaleFactor, acceptDownloads: true });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    errors.push('Externe Anfrage: ' + url.href);
    return route.abort();
  });
  page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(String(response.status()) + ' ' + response.url()); });
  const started = performance.now();
  await page.goto(origin + '/?verify=1');
  await page.getByRole('button', { name: 'Gefecht starten' }).waitFor({ timeout: 20_000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const art = new Image();
    art.src = '/assets/art/nachtleitung.webp';
    await art.decode();
  });
  reports.menu_ms = Math.round(performance.now() - started);
  assert(reports.menu_ms < 20_000);
  return context;
}

async function screenshot(name) {
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', review)), timeout: 7000 });
}

async function clickWorld(x, y, height = 0, button = 'right') {
  const point = await page.evaluate(({ x, y, height }) => window.nachtleitung.renderer.project(x, y, height), { x, y, height });
  assert(point.x > 0 && point.x < viewport.width && point.y > 0 && point.y < viewport.height, JSON.stringify(point));
  await page.mouse.click(point.x, point.y, { button });
}

async function advance(seconds) {
  await page.evaluate(seconds => {
    const g = window.nachtleitung.game;
    for (let remaining = seconds; remaining > 0 && !g.winner; remaining -= 1) g.tick(Math.min(1, remaining));
  }, seconds);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function download() {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Ereignisse laden' }).click(),
  ]);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

function verifyLog(log) {
  assert.equal(log.game, 'NACHTLEITUNG');
  assert(Number.isFinite(Date.parse(log.started_at)));
  const fields = ['t', 'type', 'actor', 'target', 'item', 'source', 'damage_type', 'amount', 'credits', 'reason'];
  const actor = /^(player|bot|drone:[^:]+|node:(player|bot):(outer|middle|inner)|core:(player|bot))$/;
  let t = -1;
  const accounts = { player: 0, bot: 0 };
  for (const event of log.events) {
    for (const name of fields) assert(Object.hasOwn(event, name), name);
    assert(actor.test(event.actor), event.actor);
    assert(event.target === null || actor.test(event.target), event.target);
    assert(event.t >= t);
    t = event.t;
    if (event.type === 'credit_award') accounts[event.actor] += event.credits;
    if (event.type === 'purchase') accounts[event.actor] -= event.credits;
    if (event.balance != null) assert.equal(accounts[event.actor], event.balance);
    if (event.type.endsWith('_denied') || event.type === 'uplink_interrupted') assert(event.reason);
  }
}

async function practice() {
  await screenshot('menu');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  const sliders = page.getByRole('slider');
  assert.equal(await sliders.count(), 3);
  await sliders.first().fill('56');
  await sliders.nth(1).fill('74');
  await sliders.last().fill('88');
  await screenshot('settings');
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.getByRole('button', { name: 'Steuerung' }).click();
  assert(await page.getByText('Kamera zentrieren', { exact: true }).isVisible());
  await screenshot('controls');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Übungsmodus' }).click();
  await page.waitForFunction(() => window.nachtleitung?.game?.time > 0.15);
  await screenshot('practice');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.nachtleitung.renderer.cameraLocked === false);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Space');
  assert(await page.evaluate(() => window.nachtleitung.renderer.cameraLocked));
  await clickWorld(-94, 6);
  await page.waitForFunction(() => window.nachtleitung.game.player.x > -96);
  await page.keyboard.press('q');
  await page.keyboard.press('p');
  for (const [index, items] of [PROGRAMS, AUGMENTS].entries()) {
    if (index === 1) await page.getByRole('button', { name: 'Augments', exact: true }).click();
    for (const item of items) {
      await page.locator('[data-select-item="' + item.id + '"]').click();
      const purchase = page.locator('[data-buy="' + item.id + '"]');
      for (let tier = 1; tier <= 3; tier++) {
        assert.equal(await purchase.getAttribute('aria-disabled'), 'false');
        await purchase.click();
        assert.equal(await page.evaluate(id => window.nachtleitung.game.player.tiers[id], item.id), tier);
      }
    }
    await screenshot(index === 0 ? 'shop-programs' : 'shop-augments');
  }
  await page.keyboard.press('p');
  await page.evaluate(() => window.nachtleitung.setRate(0));
  const point = await page.evaluate(() => {
    const { renderer, game } = window.nachtleitung;
    return renderer.project(game.bot.x, game.bot.y, 1.4);
  });
  await page.mouse.move(point.x, point.y);
  await page.keyboard.press('q');
  await advance(2);
  await page.keyboard.press('r');
  await advance(2.8);
  await page.keyboard.press('t');
  await advance(1.2);
  await page.keyboard.press('e');
  await page.keyboard.press('f');
  await advance(4.6);
  await page.keyboard.press('w');
  await advance(0.5);
  await page.keyboard.press('b');
  await advance(1.6);
  assert(await page.evaluate(() => window.nachtleitung.game.events.some(event => event.type === 'uplink_arrived')));
  for (const item of PROGRAMS) {
    assert(await page.evaluate(id => window.nachtleitung.game.events.some(event => event.type === 'program_activated' && event.item === id + ':3'), item.id), item.id);
  }
  const dummyPoint = await page.evaluate(() => [window.nachtleitung.game.bot.x, window.nachtleitung.game.bot.y]);
  await clickWorld(...dummyPoint, 1.35);
  await advance(5);
  for (const name of ['Feindliche Drones einsetzen', 'Verbündete Drones einsetzen']) await page.getByRole('button', { name }).click();
  await advance(0.2);
  await screenshot('practice-damage');
  let log = await download();
  assert.equal(log.mode, 'practice');
  assert.equal(log.winner, null);
  assert.equal(log.events.filter(event => event.type === 'purchase').length, 54);
  assert.deepEqual(new Set(log.events.filter(event => event.type === 'damage' && event.target === 'bot').map(event => event.damage_type)), new Set(['kinetic', 'tech', 'override']));
  verifyLog(log);

  await page.getByRole('button', { name: 'Ausrüstung zurücksetzen' }).click();
  assert.deepEqual(await page.evaluate(() => window.nachtleitung.game.player.tiers), {});
  const overview = await page.locator('#radar').boundingBox();
  await page.mouse.click(overview.x + overview.width * 0.61, overview.y + overview.height / 2);
  await page.waitForFunction(() => Math.abs(window.nachtleitung.renderer.cameraX - 24) < 10);
  await clickWorld(23, 3);
  for (let step = 0; step < 28 && await page.evaluate(() => window.nachtleitung.game.player.alive); step++) await advance(1);
  await page.getByRole('dialog', { name: 'Schadensbericht' }).waitFor();
  assert(await page.getByText('Defense Node', { exact: true }).count() > 0);
  await screenshot('recap');
  await page.getByRole('button', { name: 'Werkstatt öffnen' }).click();
  await page.getByRole('button', { name: 'Augments', exact: true }).click();
  await page.locator('[data-select-item="integrity"]').click();
  await page.locator('[data-buy="integrity"]').click();
  await page.keyboard.press('p');
  await advance(4);
  assert(await page.evaluate(() => window.nachtleitung.game.player.alive && window.nachtleitung.game.player.tiers.integrity === 1));
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('slider').first().inputValue(), '56');
  await screenshot('pause');
  await page.getByRole('button', { name: 'Zum Hauptmenü' }).click();
  reports.practice = { purchases: 54, programs: 7, types: ['kinetic', 'tech', 'override'], log_events: log.events.length };
}

async function fullMatch(active) {
  await page.evaluate(() => window.nachtleitung.setRate(0));
  await page.getByRole('button', { name: 'Gefecht starten' }).click();
  await page.waitForFunction(() => window.nachtleitung.game?.mode === 'match');
  assert.equal(await page.locator('#practice-tools').isVisible(), false);
  if (active) await preparePlayerPolicy();

  let winner;
  for (let block = 0; block < 80 && !winner; block++) {
    winner = await page.evaluate(async active => {
      const g = window.nachtleitung.game;
      for (let step = 0; step < (active ? 67 : 200) && !g.winner; step++) {
        if (active) window.runPlayerPolicy();
        g.tick(active ? 0.3 : 0.1);
      }
      return g.winner;
    }, active);
  }
  assert.equal(winner, active ? 'player' : 'bot');
  const title = active ? 'Sieg' : 'Niederlage';
  await page.getByRole('dialog', { name: title }).waitFor();
  await screenshot(active ? 'victory' : 'defeat');
  const log = await download();
  verifyLog(log);
  assert.equal(log.winner, winner);
  const loser = active ? 'bot' : 'player';
  assert.deepEqual(log.events.filter(event => event.type === 'structure_destroyed' && event.target.split(':')[1] === loser).map(event => event.target),
    ['outer', 'middle', 'inner'].map(key => 'node:' + loser + ':' + key).concat('core:' + loser));
  assert.equal(log.events.at(-1).type, 'match_end');
  assert.equal(log.events.at(-1).t, log.duration_s);
  assert(log.duration_s < 1500);
  await page.getByRole('button', { name: 'Zum Hauptmenü' }).click();
  reports[active ? 'active' : 'passive'] = { duration_s: log.duration_s, winner, log_events: log.events.length };
}

async function preparePlayerPolicy() {
  await page.evaluate(({ source, build, catalog }) => {
    const buildPolicy = (0, eval)('(' + source + ')');
    window.runPlayerPolicy = buildPolicy(window.nachtleitung.game, build, catalog);
  }, { source: createPlayerPilot.toString(), build: PILOT_BUILD, catalog: ITEM_BY_ID });
}

async function sampleFrames() {
  return page.evaluate(() => new Promise(resolve => {
    const rows = [];
    let previous = 0;
    const first = performance.now();
    const startSim = window.nachtleitung.game.time;
    const tick = time => {
      if (previous) rows.push(time - previous);
      previous = time;
      if (time - first < 24_000) return requestAnimationFrame(tick);
      rows.sort((a, b) => a - b);
      const p = q => +rows[Math.ceil((rows.length - 1) * q)].toFixed(3);
      const gl = window.nachtleitung.renderer.renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      resolve({
        samples: rows.length, median_ms: p(0.50), p95_ms: p(0.95), p99_ms: p(0.99),
        gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        elapsed_ms: time - first, start_sim_s: startSim, end_sim_s: window.nachtleitung.game.time,
        render_calls: window.nachtleitung.renderer.renderer.info.render.calls,
        triangles: window.nachtleitung.renderer.renderer.info.render.triangles,
      });
    };
    requestAnimationFrame(tick);
  }));
}

async function performanceTest() {
  await page.getByRole('button', { name: 'Gefecht starten' }).click();
  await page.waitForFunction(() => window.nachtleitung.game?.time > 0.5);
  await page.evaluate(() => {
    const { renderer, game } = window.nachtleitung;
    while (game.time < 117) game.tick(1);
    game.cues.length = 0;
    renderer.focusAt(-20);
  });
  await page.waitForTimeout(8500);
  const early = await sampleFrames();
  await screenshot('live-combat');

  await page.goto(origin + '/?verify=1');
  await page.evaluate(() => window.nachtleitung.setRate(0));
  await page.getByRole('button', { name: 'Gefecht starten' }).click();
  await preparePlayerPolicy();
  await page.evaluate(() => {
    const { game } = window.nachtleitung;
    while (game.time < 560) {
      window.runPlayerPolicy();
      game.tick(0.3);
    }
    game.cues.length = 0;
    window.nachtleitung.setRate(1);
    window.testPilotTimer = setInterval(window.runPlayerPolicy, 300);
  });
  await page.waitForTimeout(8500);
  const late = await sampleFrames();
  await page.evaluate(() => clearInterval(window.testPilotTimer));
  await screenshot('late-combat');
  reports.performance = { early, late };
}

try {
  let context = await visit();
  if (!process.argv.includes('--performance-only')) {
    await practice();
    await fullMatch(true);
    await fullMatch(false);
    await context.close();
    context = await visit();
  }
  await performanceTest();
  await context.close();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(reports, null, 2));
  await writeFile(new URL('browser-report.json', review), JSON.stringify(reports, null, 2) + '\n');
} finally {
  await browser.close();
}
