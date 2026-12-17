// Balance sweep. Usage: node game/tools/tune.mjs [passive|strong|duel|weak|easy|hard|all] [seeds]
// passive: nobody plays the player side; strong/duel/weak: that skill on the player side against the Normal bot;
// easy: Normal skill against the Leicht bot; passiveWeak: nobody against the Leicht bot; hard: strong skill against the Schwer bot.
// Optional env OV='{"drones.droneVsDrone":1.5,"waves.interval":24}' overrides BAL constants for the run.
import fs from 'node:fs';
import { World } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
import { BAL } from '../src/config.js';
const shop = JSON.parse(fs.readFileSync(new URL('../src/data/shop.json', import.meta.url), 'utf8'));
if (process.env.OV) {
  for (const [k, v] of Object.entries(JSON.parse(process.env.OV))) {
    const parts = k.split('.');
    let o = BAL;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = v;
  }
}
const DT = 1 / 60;
function run(playerSkill, botSkill, seed, maxT = 2400, opts = {}) {
  const w = new World({ mode: 'match', shop, seed });
  const bot = new Bot(w, 1, Object.assign({ skill: botSkill }, opts.bot || {}));
  const pb = playerSkill ? new Bot(w, 0, Object.assign({ skill: playerSkill }, opts.player || {})) : null;
  const falls = [];
  let deadTime = [0, 0], maxDrones = 0;
  while (!w.ended && w.time < maxT) {
    if (pb) pb.update(DT);
    bot.update(DT);
    w.step(DT);
    for (const op of w.ops) if (!op.alive) deadTime[op.team] += DT;
    if (w.drones.length > maxDrones) maxDrones = w.drones.length;
    for (const ev of w.fx.splice(0)) {
      if (ev.type === 'structure_destroyed') falls.push((ev.team === 0 ? 'K' : 'B') + (ev.structureType === 'core' ? 'C' : ev.slot[0]) + '@' + (w.time / 60).toFixed(1));
    }
  }
  return { winner: w.winner === null ? '-' : w.ops[w.winner].key, min: (w.time / 60).toFixed(1), falls: falls.join(' '), dead: deadTime.map((t) => Math.round(t)).join('/'), maxDrones,
    items: w.ops.map((o) => Object.values(o.items).reduce((a, b) => a + b, 0)).join('/'), earned: w.ops.map((o) => Math.round(o.creditsEarned)).join('/'),
    lh: w.ops.map((o) => o.lastHits).join('/'), k: w.ops.map((o) => o.kills).join('/') };
}
const which = process.argv[2] || 'all';
const nSeeds = Number(process.argv[3] || 3);
const seeds = Array.from({ length: nSeeds }, (_, i) => i + 1);
const show = (label, r) => console.log(label.padEnd(16) + ' w=' + r.winner.padEnd(6) + ' ' + r.min.padStart(5) + 'min  ' + r.falls.padEnd(46) + ' items ' + r.items.padEnd(6) + ' earned ' + r.earned.padEnd(9) + ' lh ' + r.lh.padEnd(7) + ' k ' + r.k.padEnd(5) + ' dead ' + r.dead.padEnd(9) + ' maxD ' + r.maxDrones);
if (which === 'all' || which === 'passive') for (const s of seeds) show('passive s' + s, run(null, 'normal', s));
if (which === 'all' || which === 'strong') for (const s of seeds) show('strong s' + s, run('strong', 'normal', s));
if (which === 'all' || which === 'duel') for (const s of seeds) show('duel s' + s, run('normal', 'normal', s));
if (which === 'all' || which === 'weak') for (const s of seeds) show('weak s' + s, run('weak', 'normal', s));
if (which === 'all' || which === 'easy') for (const s of seeds) show('easy s' + s, run('normal', 'weak', s));
if (which === 'all' || which === 'passiveWeak') for (const s of seeds) show('passiveWeak s' + s, run(null, 'weak', s));
if (which === 'all' || which === 'hard') for (const s of seeds) show('hard s' + s, run('strong', 'strong', s));
