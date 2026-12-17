import assert from 'node:assert/strict';
import { Game } from '../game/src/sim.js';
import { ITEMS, ITEM_BY_ID, PROGRAMS } from '../game/src/items.js';

import { createPlayerPilot, PILOT_BUILD } from './bench_player.mjs';

const orderedTargets = side => ['outer', 'middle', 'inner'].map(tier => `node:${side}:${tier}`).concat(`core:${side}`);

function verifyLedger(game) {
  const balances = { player: 0, bot: 0 };
  for (const event of game.exportLog().events) {
    if (event.type === 'credit_award') balances[event.actor] += event.credits;
    if (event.type === 'purchase') balances[event.actor] -= event.credits;
    if (event.balance != null) assert.equal(balances[event.actor], event.balance);
  }
  for (const side of Object.keys(balances)) assert.equal(balances[side], game[side].credits);
}

function verifyMatch(game, winner, lessThanSeconds) {
  assert.equal(game.winner, winner);
  assert(game.time < lessThanSeconds);
  const log = game.exportLog();
  const loser = winner === 'player' ? 'bot' : 'player';
  assert.deepEqual(log.events.filter(event => event.type === 'structure_destroyed' && event.target.includes(':' + loser))
    .map(event => event.target), orderedTargets(loser));
  assert.equal(log.events.at(-1).type, 'match_end');
  assert.equal(log.events.at(-1).t, log.duration_s);
  game.tick(10);
  assert.equal(log.duration_s, game.exportLog().duration_s);
  for (const event of log.events.filter(event => event.type === 'damage')) {
    assert(event.actor && event.target && event.source && event.damage_type);
    assert.equal(typeof event.amount, 'number');
  }
  verifyLedger(game);
  return { winner, seconds: log.duration_s, events: log.events.length,
    objectives: log.events.filter(event => event.type === 'structure_destroyed').map(({ t, target }) => [t, target]),
    deaths: log.events.filter(event => event.type === 'death' && ['player', 'bot'].includes(event.target))
      .reduce((counts, event) => ({ ...counts, [event.target]: (counts[event.target] ?? 0) + 1 }), {}),
  };
}

function passiveMatch() {
  const game = new Game();
  while (!game.winner && game.time < 1500) game.tick(0.1);
  return verifyMatch(game, 'bot', 1500);
}

function activeMatch() {
  const game = new Game();
  const play = createPlayerPilot(game, PILOT_BUILD, ITEM_BY_ID);
  while (!game.winner && game.time < 1500) {
    play();
    game.tick(0.3);
  }
  if (game.winner !== 'player') {
    console.error(JSON.stringify({
      time: game.time,
      sides: ['player', 'bot'].map(side => ({
        side, x: game[side].x, y: game[side].y, hp: game[side].hp,
        credits: game[side].credits, tiers: game[side].tiers, order: game[side].order,
        structures: Object.fromEntries(Object.entries(game.structures[side]).map(([id, unit]) => [id, unit.hp])),
      })),
      objectives: game.events.filter(event => event.type === 'structure_destroyed'),
      lastEvents: game.events.slice(-15),
    }, null, 2));
  }
  return verifyMatch(game, 'player', 1500);
}

function practiceChecklist() {
  const game = new Game('practice');
  assert(!game.cast('player', 'bolt'));
  assert.equal(game.events.at(-1).type, 'program_denied');
  for (const item of ITEMS) {
    for (let tier = 1; tier <= item.tiers.length; tier++) {
      assert.equal(game.purchaseState('player', item.id).price, item.tiers[tier - 1].price);
      assert(game.buy('player', item.id));
      assert.equal(game.player.tiers[item.id], tier);
    }
    assert(!game.buy('player', item.id));
    assert.equal(game.events.at(-1).type, 'purchase_denied');
  }
  for (const program of PROGRAMS) {
    game.tick(8);
    if (!game.bot.alive) game.tick(3.5);
    assert(game.cast('player', program.id, game.bot.x, game.bot.y, game.bot.id), program.id);
    assert(game.events.some(event => event.type === 'program_activated' && event.item === `${program.id}:3`), program.id);
  }
  game.tick(4);
  assert(game.events.some(event => event.type === 'uplink_arrived'));
  assert(game.attack('player', game.bot.id));
  game.tick(8);
  assert(game.events.some(event => event.type === 'damage' && event.damage_type === 'kinetic'));
  assert(game.events.some(event => event.type === 'damage' && event.damage_type === 'tech'));
  assert(game.events.some(event => event.type === 'damage' && event.damage_type === 'override'));
  assert(game.spawnPractice('player'));
  assert(game.spawnPractice('bot'));
  assert.equal(game.units.filter(unit => unit.kind === 'drone').length, 8);
  assert(game.resetPractice());
  assert.deepEqual(game.player.tiers, {});
  assert.equal(game.player.maxHp, 560);
  assert.equal(game.player.maxBw, 92);
  verifyLedger(game);
  return { itemCount: ITEMS.length, tiersBought: game.events.filter(event => event.type === 'purchase').length,
    programsUsed: PROGRAMS.length, damageTypes: [...new Set(game.events.map(event => event.damage_type).filter(Boolean))].sort() };
}

function rulesFixtures() {
  const game = new Game('match', { bot: false, waves: false });
  assert(game.buy('player', 'uplink'));
  assert(game.buy('player', 'bolt'));
  game.move('player', -67, -4);
  game.tick(5);
  assert(!game.buy('player', 'plating'));
  assert(game.cast('player', 'uplink'));
  const enemyAttack = game.damageProfile(game.bot, 'basic_attack', 'kinetic', 35);
  game.applyDamage(game.player, enemyAttack);
  assert.equal(game.events.filter(event => event.type === 'uplink_interrupted').length, 1);
  assert(game.cast('player', 'bolt', -35, -4));
  const inFlight = game.projectiles[0];
  assert(inFlight);
  game.applyDamage(game.player, { ...enemyAttack, damage: 2000 });
  assert(!game.player.alive);
  assert.equal(game.recap.at(-1).attackerLabel, 'Operative · Rotvolt');
  game.tick(0.1);
  assert(game.projectiles.includes(inFlight));
  game.tick(9.5);
  assert(game.player.alive);
  assert.equal(game.player.tiers.bolt, 1);
  game.award('player', 500, 'passive');
  assert(game.buy('player', 'uplink'));
  game.tick(9.5);
  game.tick(5);
  assert(game.cast('player', 'uplink'));
  game.applyDamage(game.player, enemyAttack);
  assert(game.player.casting);
  game.tick(2.2);
  assert(game.events.some(event => event.type === 'uplink_arrived' && event.item === 'uplink:2'));

  const override = game.damageProfile(game.player, 'program:override', 'override', 10000, 1);
  for (const target of [game.structures.bot.core, game.structures.bot.inner, game.structures.bot.middle]) {
    assert(!game.applyDamage(target, override));
    assert.equal(target.hp, target.maxHp);
  }
  for (const id of ['outer', 'middle', 'inner', 'core']) {
    const target = game.structures.bot[id];
    assert(target.vulnerable);
    assert(game.applyDamage(target, override));
    assert(!target.alive);
  }
  verifyMatch(game, 'player', 300);
  return 'Sperrfolge, Schadensanalyse, Uplink, Respawn, Projektil nach dem Tod und Credits geprüft';
}

console.log(JSON.stringify({ practice: practiceChecklist(), rules: rulesFixtures(), passive: passiveMatch(), active: activeMatch() }, null, 2));
