// Fixed economic and ability data shared by the shop, combat resolver and AI.
// All lists are indexed by tier - 1. Augment bonuses stack additively.
export const BASE = {
  maxHp: 950, hpRegen: 3, maxBp: 360, bpRegen: 4, power: 64, compute: 0,
  plating: 18, firewall: 14, rate: 1.05, range: 5.2, speed: 4.4,
}

const de = n => String(n).replace('.', ',')
function augment(id, name, stat, prices, bonuses, label = name, unit = '') {
  return { id, name, stat, prices, bonuses,
    effects: bonuses.map(v => '+' + de(v) + ' ' + label + unit) }
}

export const AUGMENTS = [
  augment('hp',      'Panzerhaut',       'maxHp',    [330,580,910], [190,240,330], 'Integrity'),
  augment('hpRegen', 'Selbstreparatur',  'hpRegen',  [210,360,600], [3,5,8],       'Integrity/s'),
  augment('bp',      'Pufferspeicher',   'maxBp',    [220,370,580], [85,110,155],  'Bandwidth'),
  augment('bpRegen', 'Rückkopplung',     'bpRegen',  [230,420,660], [1.8,2.4,3.8], 'Bandwidth/s'),
  augment('power',   'Impulskern',       'power',    [370,650,990], [18,22,32],    'Weapon Power'),
  augment('compute', 'Koprozessor',      'compute',  [340,590,950], [32,43,65],    'Compute'),
  augment('plating', 'Titanlamellen',    'plating',  [290,510,820], [19,26,35],    'Plating'),
  augment('firewall','Datenfilter',      'firewall', [280,490,810], [20,27,38],    'Firewall'),
  augment('rate',    'Übertaktung',      'rate',     [350,640,960], [0.2,0.24,0.31], 'Fire Rate', ' (Angriffe/s)'),
  augment('range',   'Ziellinse',        'range',    [410,700,980], [0.45,0.5,0.6], 'm Reichweite'),
  augment('speed',   'Servosehnen',      'speed',    [250,470,760], [0.4,0.5,0.7], 'Mobility', ' (m/s)'),
]

export const PROGRAMS = [
  { id: 'bolt', name: 'Lichtlanze', key: 'Q', aim: 'direction',
    prices: [390,590,900], cost: 50, cooldowns: [5,4.4,3.8], ranges: [8,9,10], radii: [0.25,0.33,0.42],
    strength: [145,210,285], scale: 0.9,
    describe: (p,i) => p.strength[i] + ' Tech + 90 % Compute · erster Treffer' },
  { id: 'blink', name: 'Phasensprung', key: 'W', aim: 'point',
    prices: [400,550,850], cost: 45, cooldowns: [12,9,6], ranges: [4,5,6], radii: [0,0,0],
    describe: (p,i) => 'Bis zu ' + p.ranges[i] + ' m zum Zielpunkt springen' },
  { id: 'shield', name: 'Prisma', key: 'E', aim: 'self',
    prices: [380,620,960], cost: 60, cooldowns: [14,12,10], ranges: [0,0,0], radii: [0,0,0],
    strength: [170,265,380], scale: 1, durations: [3,4,5],
    describe: (p,i) => p.strength[i] + ' Schild + 100 % Compute für ' + p.durations[i] + ' s' },
  { id: 'snare', name: 'Drossel', key: 'R', aim: 'point',
    prices: [460,640,950], cost: 55, cooldowns: [11,9,8], ranges: [7,7.5,8], radii: [2,2.4,2.8],
    strength: [65,110,165], scale: 0.5, durations: [2,2.5,3], slow: [40,50,60],
    describe: (p,i) => p.strength[i] + ' Tech + 50 % Compute · −' + p.slow[i] + ' % Tempo für ' + de(p.durations[i]) + ' s' },
  { id: 'field', name: 'Sturmfeld', key: 'F', aim: 'point',
    prices: [600,790,1150], cost: 85, cooldowns: [14,12,10], ranges: [6,6.5,7], radii: [2.4,2.8,3.2],
    strength: [55,76,99], scale: 0.3, durations: [3,4,5],
    describe: (p,i) => '(' + p.strength[i] + ' Tech + 30 % Compute)/s für ' + p.durations[i] + ' s' },
  { id: 'override', name: 'Durchbruch', key: 'D', aim: 'point',
    prices: [1800,1450,1900], cost: 120, cooldowns: [26,23,20], ranges: [6,7,8], radii: [1.4,1.8,2.2],
    strength: [225,330,460], scale: 0.75,
    describe: (p,i) => p.strength[i] + ' Override + 75 % Compute · ignoriert Abwehr' },
  { id: 'uplink', name: 'Uplink', key: 'B', aim: 'self',
    prices: [220,420,750], cost: 0, cooldowns: [19,16,12], ranges: [0,0,0], radii: [0,0,0], durations: [4,3,1.8],
    describe: (p,i) => 'Zur Basis in ' + de(p.durations[i]) + ' s · ' + (i ? 'störfest' : 'Schaden bricht ab') },
]
for (const p of PROGRAMS) p.effects = p.prices.map((_, i) => p.describe(p, i))

export const ITEMS = [...PROGRAMS, ...AUGMENTS]
export const SHOP = Object.fromEntries(ITEMS.map(item => [item.id, item]))
