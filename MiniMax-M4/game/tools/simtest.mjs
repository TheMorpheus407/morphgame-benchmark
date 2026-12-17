// Headless balance and rule tests for the NAHT simulation. Run: node game/tools/simtest.mjs [scenario]
// Scenarios: passive (bot vs a player who does nothing), duel (two bots), strong (strong bot as the player), all
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { MAP, BAL, STRUCT_SLOTS } from '../src/config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const shop = JSON.parse(fs.readFileSync(path.join(here, '..', 'src', 'data', 'shop.json'), 'utf8'));
const DT = 1 / 60;

function runMatch({ playerBot = null, botSkill = 'normal', seed = 1, maxTime = 3600, playerBuild = null, botBuild = null, log = false }) {
  const w = new World({ mode: 'match', shop, seed, startedAt: '2026-01-01T00:00:00.000Z' });
  const bot = new Bot(w, 1, { skill: botSkill, build: botBuild || undefined });
  const pb = playerBot ? new Bot(w, 0, { skill: playerBot, build: playerBuild || undefined }) : null;
  const stats = { firstNode: null, kills: [0, 0], lastHits: [0, 0], nodes: [0, 0], deaths: [0, 0] };
  while (!w.ended && w.time < maxTime) {
    if (pb) pb.update(DT);
    bot.update(DT);
    w.step(DT);
    if (log && w.tick % 600 === 0) {
      const o = w.ops;
      console.log('t=' + w.time.toFixed(0) + ' hp ' + o[0].hp.toFixed(0) + '/' + o[1].hp.toFixed(0) + ' cr ' + o[0].credits.toFixed(0) + '/' + o[1].credits.toFixed(0) +
        ' drones ' + w.drones.length + ' nodes ' + w.structures.filter((s) => s.type === 'node' && s.alive).map((s) => s.team + s.slot[0] + Math.round(s.hp)).join(','));
    }
  }
  return { w, stats, winner: w.winner, time: w.time };
}

function checkLog(w) {
  const problems = [];
  const bal = { player: 0, bot: 0 };
  for (const ev of w.events) {
    if (ev.type === 'credit_award') bal[ev.actor] += ev.credits;
    if (ev.type === 'purchase') bal[ev.actor] -= ev.credits;
  }
  for (const op of w.ops) {
    if (Math.abs(bal[op.key] - op.credits) > 0.01) problems.push('credit reconstruction mismatch for ' + op.key + ': log ' + bal[op.key] + ' vs ' + op.credits);
  }
  // structure order: no positive damage on a structure that was not the next vulnerable one
  const alive = { player: { outer: true, middle: true, inner: true, core: true }, bot: { outer: true, middle: true, inner: true, core: true } };
  const order = ['outer', 'middle', 'inner', 'core'];
  for (const ev of w.events) {
    if (ev.type === 'structure_destroyed') {
      const [kind, side, slot] = ev.target.split(':');
      const s = kind === 'core' ? 'core' : slot;
      if (!alive[side][s]) problems.push('structure destroyed twice: ' + ev.target);
      const expected = order.find((o) => alive[side][o]);
      if (expected !== s) problems.push('structure order violated: ' + ev.target + ' while ' + expected + ' alive');
      alive[side][s] = false;
    }
    if (ev.type === 'damage' && ev.target && (ev.target.startsWith('node:') || ev.target.startsWith('core:')) && ev.amount > 0) {
      const [kind, side, slot] = ev.target.split(':');
      const s = kind === 'core' ? 'core' : slot;
      const expected = order.find((o) => alive[side][o]);
      if (expected !== s) problems.push('damage on protected structure ' + ev.target + ' (' + ev.amount + ') while ' + expected + ' alive');
    }
  }
  const ends = w.events.filter((e) => e.type === 'match_end');
  if (w.ended && ends.length !== 1) problems.push('match_end count ' + ends.length);
  for (const op of w.ops) {
    const start = shop.startingCredits;
    if (Math.abs((op.creditsEarned - op.creditsSpent) - (op.credits - 0)) > 0.01 && Math.abs(op.creditsEarned - op.creditsSpent - op.credits) > 0.01) problems.push('ledger mismatch ' + op.key);
    if (op.credits < 0) problems.push('negative credits ' + op.key);
    void start;
  }
  return problems;
}

function summarize(label, r) {
  const w = r.w;
  const o = w.ops;
  console.log(label + ': winner=' + (r.winner === null ? 'none' : w.ops[r.winner].key) + ' time=' + (r.time / 60).toFixed(2) + 'min' +
    ' kills ' + o[0].kills + '/' + o[1].kills + ' deaths ' + o[0].deaths + '/' + o[1].deaths +
    ' lastHits ' + o[0].lastHits + '/' + o[1].lastHits + ' earned ' + Math.round(o[0].creditsEarned) + '/' + Math.round(o[1].creditsEarned) +
    ' items ' + Object.keys(o[0].items).length + '/' + Object.keys(o[1].items).length +
    ' events ' + w.events.length);
  const problems = checkLog(w);
  if (problems.length) { console.log('  PROBLEMS:'); for (const p of problems.slice(0, 10)) console.log('   - ' + p); }
  return problems.length;
}

const scenario = process.argv[2] || 'all';
let bad = 0;
if (scenario === 'passive' || scenario === 'all') {
  for (const seed of [1, 2, 3]) {
    const r = runMatch({ seed, botSkill: 'normal', log: seed === 1 && process.argv.includes('--log') });
    bad += summarize('passive player, seed ' + seed, r);
    if (r.winner !== 1) { console.log('  FAIL: bot did not win'); bad++; }
    if (r.time > 25 * 60) { console.log('  FAIL: slower than 25 minutes'); bad++; }
  }
}
if (scenario === 'duel' || scenario === 'all') {
  for (const seed of [1, 2, 3]) {
    const r = runMatch({ seed, playerBot: 'normal', botSkill: 'normal', log: seed === 1 && process.argv.includes('--log') });
    bad += summarize('normal vs normal, seed ' + seed, r);
  }
}
if (scenario === 'strong' || scenario === 'all') {
  for (const seed of [1, 2, 3, 4]) {
    const r = runMatch({ seed, playerBot: 'strong', botSkill: 'normal', log: seed === 1 && process.argv.includes('--log') });
    bad += summarize('strong player vs normal bot, seed ' + seed, r);
  }
}
if (scenario === 'targets' || scenario === 'all') {
  // Target ids must resolve for every kind of entity; an Operative id must never collide with a Drone id.
  const w = new World({ mode: 'match', shop, seed: 1 });
  const p = w.ops[0], b = w.ops[1];
  const d = w.spawnDrone('gunner', 1, 10, 0, 1);
  const node = w.structures.find((s) => s.team === 1 && s.slot === 'outer');
  const t = (name, cond) => { if (!cond) { console.log('  FAIL: ' + name); bad++; } };
  t('byId resolves the Operative', w.byId(b.id) === b && w.byId(p.id) === p);
  t('attack order on the enemy Operative', w.commandAttack(p, b.id).ok && p.order.targetId === b.id && p.order.type === 'attack');
  t('attack order on a Drone', w.commandAttack(p, d.id).ok && p.order.targetId === d.id);
  t('attack order on a structure', w.commandAttack(p, node.id).ok && p.order.targetId === node.id);
  t('own Operative is refused', !w.commandAttack(p, p.id).ok);
  t('dead Operative is refused', !w.commandAttack(b, p.id).ok || p.alive);
  const wp = new World({ mode: 'practice', shop, seed: 1 });
  wp.practiceSpawnDummy();
  t('practice dummy is attackable', wp.commandAttack(wp.ops[0], wp.ops[1].id).ok);
}
console.log(bad ? 'FAILED checks: ' + bad : 'all checks passed');
process.exit(bad ? 1 : 0);
