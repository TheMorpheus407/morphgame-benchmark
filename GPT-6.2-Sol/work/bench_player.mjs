export const PILOT_BUILD = ['weapon', 'fireRate', 'uplink', 'range', 'shield', 'plating', 'weapon', 'fireRate',
    'range', 'bolt', 'shield', 'zone', 'integrity', 'range', 'fireRate', 'weapon',
    'override', 'bandregen', 'snare', 'plating', 'integrity', 'firewall', 'uplink', 'mobility'];

export function createPlayerPilot(game, build, catalog) {
  const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let nextPurchase = 0;
  let retreating = false;

  function use(id, target) {
    const spec = catalog[id].tiers[(game.player.tiers[id] ?? 0) - 1];
    if (!spec || (game.player.cooldowns[id] ?? 0) > 0 || game.player.bw < spec.cost) return false;
    if (target && length(game.player, target) > (spec.range ?? Infinity) + (target.radius ?? 0) * 0.45) return false;
    return game.cast('player', id, target?.x, target?.y, target?.id);
  }

  return () => {
    const unit = game.player;
    if (!unit.alive || game.inBase('player')) {
      while (nextPurchase < build.length && game.purchaseState('player', build[nextPurchase]).ok) {
        game.buy('player', build[nextPurchase++]);
      }
    }
    if (!unit.alive || unit.casting || unit.dash) return;
    const enemy = game.bot;
    const foeDist = enemy.alive ? length(unit, enemy) : Infinity;
    const hp = unit.hp / unit.maxHp;
    const canShop = build[nextPurchase] && unit.credits >= game.purchaseState('player', build[nextPurchase]).price;
    if (hp < 0.33 || (canShop && unit.credits >= 730 && foeDist > 13 && unit.x < 40 && game.time - unit.lastDamage > 3)) retreating = true;
    if (game.inBase('player')) {
      if (retreating && hp < 0.91) return;
      retreating = false;
    }
    if (retreating) {
      if (foeDist > 14 && use('uplink')) return;
      if (foeDist < 9.5) use('shield');
      game.move('player', -98, 5.3);
      return;
    }

    const building = ['outer', 'middle', 'inner', 'core'].map(id => game.structures.bot[id]).find(unit => unit.alive);
    const foes = game.units.filter(candidate => candidate.alive && candidate.kind === 'drone' && candidate.side === 'bot' && length(unit, candidate) < 12);
    const allies = game.units.filter(candidate => candidate.alive && candidate.kind === 'drone' && candidate.side === 'player');
    const towerRange = building.range + unit.radius;
    const alliedCover = allies.some(drone => length(drone, building) <= building.range + drone.radius);
    const distanceToBuilding = length(unit, building);
    if (building.kind === 'core' && unit.stats.range + building.radius > towerRange + 0.8) {
      const wing = 9.7;
      const firingDistance = unit.stats.range + building.radius - 0.3;
      if (foeDist < 8 || foes.length > 1 || hp < 0.72) use('shield');
      if (foeDist < 6.2 && enemy.hp < unit.hp * 0.88) {
        use('snare', enemy);
        use('bolt', enemy);
        game.attack('player', enemy.id);
      } else if (distanceToBuilding <= firingDistance + 0.3) {
        use('override', building) || use('bolt', building);
        game.attack('player', building.id);
      } else {
        game.move('player', building.x - Math.sqrt(firingDistance ** 2 - wing ** 2), unit.y < 0 ? -wing : wing);
      }
      return;
    }
    if (foeDist < 9.7 && (alliedCover || distanceToBuilding > towerRange || hp > 0.84) &&
        (building.kind === 'core' || enemy.x < 89) && (enemy.hp < unit.hp * 1.18 || hp > 0.71)) {
      if (foeDist <= 8.5 && (hp < 0.88 || foes.length > 1)) use('shield');
      use('snare', enemy);
      use('override', enemy) || use('bolt', enemy);
      if (foeDist < 9 && foes.length + 1 >= 3) use('zone', enemy);
      if (foeDist < 8.4 && unit.basicCooldown > 0.24 && hp < 0.85) {
        const dx = (unit.x - enemy.x) / Math.max(foeDist, 0.01);
        const dy = (unit.y - enemy.y) / Math.max(foeDist, 0.01);
        game.move('player', unit.x + dx * 4, unit.y + dy * 4);
        return;
      }
      game.attack('player', enemy.id);
      return;
    }
    const lastHit = foes.find(drone => drone.hp < unit.stats.weaponPower * 100 / (100 + drone.plating) && length(unit, drone) < unit.stats.range + drone.radius);
    if (lastHit && foes.length > 1) {
      game.attack('player', lastHit.id);
      return;
    }
    if (distanceToBuilding <= unit.stats.range + building.radius + 2) {
      use('override', building) || use('bolt', building);
      const safeToFire = unit.stats.range + building.radius > towerRange + 0.6;
      if (safeToFire || alliedCover || (hp > 0.87 && foes.length < 2)) {
        if (alliedCover) use('zone', building);
        if (distanceToBuilding < towerRange && hp < 0.78) use('shield');
        game.attack('player', building.id);
        return;
      }
    }
    if (foes.length) {
      foes.sort((a, b) => (a.hp + 10 * length(unit, a)) - (b.hp + 10 * length(unit, b)));
      if (foes.length >= 3) use('zone', foes[0]);
      use('bolt', foes[0]);
      game.attack('player', foes[0].id);
      return;
    }
    game.move('player', Math.min(building.x - (alliedCover ? 6.3 : towerRange + 0.6), unit.x + 16), -3.3);
  };
}

