const tier = (price, description, stats) => ({ price, description, ...stats });

function augment(id, name, description, tiers) {
  return { id, name, kind: 'augment', description, key: null, tiers };
}

function program(id, name, key, description, tiers) {
  return { id, name, kind: 'program', description, key, tiers };
}

export const AUGMENTS = [
  augment('integrity', 'Panzerkern', 'Erhöht deine maximale Integrity.', [
    tier(260, '+110 maximale Integrity', { integrity: 110 }),
    tier(490, '+245 maximale Integrity', { integrity: 245 }),
    tier(760, '+430 maximale Integrity', { integrity: 430 }),
  ]),
  augment('regen', 'Gewebepumpe', 'Regeneriert Integrity, auch außerhalb der Basis.', [
    tier(230, '+2,8 Integrity pro Sekunde', { healthRegen: 2.8 }),
    tier(410, '+6,0 Integrity pro Sekunde', { healthRegen: 6 }),
    tier(660, '+10,5 Integrity pro Sekunde', { healthRegen: 10.5 }),
  ]),
  augment('bandwidth', 'Pufferspeicher', 'Erhöht deine maximale Bandwidth.', [
    tier(240, '+34 maximale Bandwidth', { bandwidth: 34 }),
    tier(440, '+75 maximale Bandwidth', { bandwidth: 75 }),
    tier(690, '+125 maximale Bandwidth', { bandwidth: 125 }),
  ]),
  augment('bandregen', 'Taktwandler', 'Stellt Bandwidth schneller wieder her.', [
    tier(260, '+1,6 Bandwidth pro Sekunde', { bandwidthRegen: 1.6 }),
    tier(450, '+3,6 Bandwidth pro Sekunde', { bandwidthRegen: 3.6 }),
    tier(730, '+6,2 Bandwidth pro Sekunde', { bandwidthRegen: 6.2 }),
  ]),
  augment('weapon', 'Impulslauf', 'Weapon Power erhöht den Schaden von Standardangriffen.', [
    tier(310, '+17 Weapon Power', { weaponPower: 17 }),
    tier(570, '+40 Weapon Power', { weaponPower: 40 }),
    tier(910, '+74 Weapon Power', { weaponPower: 74 }),
  ]),
  augment('compute', 'Neuralspule', 'Compute verstärkt den Schaden und Schutz deiner Programs.', [
    tier(300, '+24 Compute', { compute: 24 }),
    tier(550, '+55 Compute', { compute: 55 }),
    tier(870, '+100 Compute', { compute: 100 }),
  ]),
  augment('plating', 'Keramikschicht', 'Plating reduziert eingehenden Kinetic-Schaden.', [
    tier(250, '+19 Plating', { plating: 19 }),
    tier(470, '+42 Plating', { plating: 42 }),
    tier(750, '+73 Plating', { plating: 73 }),
  ]),
  augment('firewall', 'Prismenfilter', 'Firewall reduziert eingehenden Tech-Schaden.', [
    tier(250, '+19 Firewall', { firewall: 19 }),
    tier(470, '+42 Firewall', { firewall: 42 }),
    tier(750, '+73 Firewall', { firewall: 73 }),
  ]),
  augment('fireRate', 'Taktgeber', 'Fire Rate erhöht die Geschwindigkeit von Standardangriffen.', [
    tier(290, '+21 % Fire Rate', { fireRate: 0.21 }),
    tier(540, '+46 % Fire Rate', { fireRate: 0.46 }),
    tier(850, '+75 % Fire Rate', { fireRate: 0.75 }),
  ]),
  augment('range', 'Distanzoptik', 'Vergrößert die Reichweite deiner Standardangriffe.', [
    tier(300, '+1,5 Reichweite', { range: 1.5 }),
    tier(560, '+3,2 Reichweite', { range: 3.2 }),
    tier(890, '+5,4 Reichweite', { range: 5.4 }),
  ]),
  augment('mobility', 'Servosehne', 'Mobility erhöht deine Laufgeschwindigkeit.', [
    tier(270, '+11 % Mobility', { mobility: 0.11 }),
    tier(500, '+24 % Mobility', { mobility: 0.24 }),
    tier(780, '+39 % Mobility', { mobility: 0.39 }),
  ]),
];

export const PROGRAMS = [
  program('bolt', 'Störimpuls', 'Q', 'Verschießt einen Impuls auf den ersten Gegner in der Schussbahn.', [
    tier(380, '101 Tech · 14 Reichweite · 21 Bandwidth · 5,4 s Ladezeit', { damage: 101, scale: 0.9, range: 14, cost: 21, cooldown: 5.4, speed: 26, radius: 0.48 }),
    tier(550, '158 Tech · 16 Reichweite · 25 Bandwidth · 4,8 s Ladezeit', { damage: 158, scale: 1.02, range: 16, cost: 25, cooldown: 4.8, speed: 30, radius: 0.62 }),
    tier(850, '230 Tech · 18 Reichweite · 30 Bandwidth · 4,2 s Ladezeit', { damage: 230, scale: 1.18, range: 18, cost: 30, cooldown: 4.2, speed: 34, radius: 0.8 }),
  ]),
  program('dash', 'Vektorsprung', 'W', 'Schnellt in Richtung des Cursors. Bauten stoppen den Sprung.', [
    tier(370, '6,8 Distanz · 20 Bandwidth · 8,4 s Ladezeit', { range: 6.8, cost: 20, cooldown: 8.4, duration: 0.23 }),
    tier(480, '9,2 Distanz · 22 Bandwidth · 7,2 s Ladezeit', { range: 9.2, cost: 22, cooldown: 7.2, duration: 0.24 }),
    tier(710, '12 Distanz · 24 Bandwidth · 6,0 s Ladezeit', { range: 12, cost: 24, cooldown: 6, duration: 0.26 }),
  ]),
  program('shield', 'Phasenschild', 'E', 'Absorbiert eingehenden Schaden für kurze Zeit.', [
    tier(350, '116 Schild · 2,8 s Schutz · 25 Bandwidth · 10 s Ladezeit', { shield: 116, scale: 0.85, duration: 2.8, cost: 25, cooldown: 10 }),
    tier(520, '196 Schild · 3,5 s Schutz · 28 Bandwidth · 9 s Ladezeit', { shield: 196, scale: 1.02, duration: 3.5, cost: 28, cooldown: 9 }),
    tier(810, '304 Schild · 4,2 s Schutz · 32 Bandwidth · 8 s Ladezeit', { shield: 304, scale: 1.2, duration: 4.2, cost: 32, cooldown: 8 }),
  ]),
  program('snare', 'Haltefaden', 'R', 'Verlangsamt den ersten getroffenen Gegner.', [
    tier(400, '60 Tech · 42 % langsamer für 1,8 s · 25 Bandwidth · 9 s Ladezeit', { damage: 60, scale: 0.52, slow: 0.42, duration: 1.8, range: 13, radius: 0.48, speed: 24, cost: 25, cooldown: 9 }),
    tier(550, '96 Tech · 54 % langsamer für 2,2 s · 27 Bandwidth · 8 s Ladezeit', { damage: 96, scale: 0.65, slow: 0.54, duration: 2.2, range: 15, radius: 0.59, speed: 28, cost: 27, cooldown: 8 }),
    tier(790, '150 Tech · 66 % langsamer für 2,6 s · 30 Bandwidth · 7 s Ladezeit', { damage: 150, scale: 0.8, slow: 0.66, duration: 2.6, range: 17, radius: 0.72, speed: 32, cost: 30, cooldown: 7 }),
  ]),
  program('zone', 'Störfeld', 'F', 'Legt ein Störfeld aus, das Gegnern mit jedem Impuls Schaden zufügt.', [
    tier(490, '34 Tech je Impuls · 4 Impulse · 3,4 Radius · 32 Bandwidth · 11 s Ladezeit', { damage: 34, scale: 0.24, pulses: 4, radius: 3.4, range: 12, cost: 32, cooldown: 11 }),
    tier(650, '48 Tech je Impuls · 5 Impulse · 4,2 Radius · 35 Bandwidth · 10 s Ladezeit', { damage: 48, scale: 0.31, pulses: 5, radius: 4.2, range: 14, cost: 35, cooldown: 10 }),
    tier(900, '61 Tech je Impuls · 6 Impulse · 5,0 Radius · 39 Bandwidth · 9 s Ladezeit', { damage: 61, scale: 0.38, pulses: 6, radius: 5, range: 16, cost: 39, cooldown: 9 }),
  ]),
  program('override', 'Nullsignal', 'T', 'Durchdringt Plating und Firewall. Die Reihenfolge der Defense Nodes gilt weiterhin.', [
    tier(1450, '208 Override · 16 Reichweite · 39 Bandwidth · 12 s Ladezeit', { damage: 208, scale: 0.72, range: 16, cost: 39, cooldown: 12, speed: 31, radius: 0.7 }),
    tier(1100, '288 Override · 18 Reichweite · 45 Bandwidth · 11 s Ladezeit', { damage: 288, scale: 0.9, range: 18, cost: 45, cooldown: 11, speed: 38, radius: 0.9 }),
    tier(1470, '391 Override · 21 Reichweite · 53 Bandwidth · 10 s Ladezeit', { damage: 391, scale: 1.08, range: 21, cost: 53, cooldown: 10, speed: 44, radius: 1.12 }),
  ]),
  program('uplink', 'Uplink', 'B', 'Kanalisiert eine Rückkehr in die Basis.', [
    tier(230, '2,8 s Kanalisierung · Schaden unterbricht · 24 s Ladezeit', { duration: 2.8, cost: 0, cooldown: 24, protected: false }),
    tier(380, '2,1 s Kanalisierung · Schaden unterbricht nicht · 19 s Ladezeit', { duration: 2.1, cost: 0, cooldown: 19, protected: true }),
    tier(560, '1,4 s Kanalisierung · Schaden unterbricht nicht · 14 s Ladezeit', { duration: 1.4, cost: 0, cooldown: 14, protected: true }),
  ]),
];

export const ITEMS = [...AUGMENTS, ...PROGRAMS];
export const ITEM_BY_ID = Object.assign(
  Object.create(null),
  Object.fromEntries(ITEMS.map(item => [item.id, item])),
);
