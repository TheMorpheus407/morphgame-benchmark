// Each augment tier adds its listed values. Each Program tier replaces its previous tuning.
export const baseStats = Object.freeze({
  integrity: 630,
  integrityRegen: 2.5,
  bandwidth: 235,
  bandwidthRegen: 2.8,
  power: 36,
  compute: 0,
  plating: 17,
  firewall: 11,
  fireRate: 1.05,
  range: 7.5,
  mobility: 6.2
});

const statNames = {
  integrity: 'Integrity',
  integrityRegen: 'Integrity/s',
  bandwidth: 'Bandwidth',
  bandwidthRegen: 'Bandwidth/s',
  power: 'Weapon Power',
  compute: 'Compute',
  plating: 'Plating',
  firewall: 'Firewall',
  fireRate: 'Fire Rate',
  range: 'Reichweite',
  mobility: 'Mobility'
};
const fmt = (n) => String(n).replace('.', ',');

function augment(id, name, description, prices, additions) {
  return {
    id,
    name,
    description,
    kind: 'augment',
    tiers: prices.map((price, i) => {
      const stats = Object.fromEntries(
        Object.entries(additions).map(([stat, values]) => [stat, values[i]])
      );
      const effect = Object.entries(stats)
        .map(([stat, value]) => '+' + fmt(value) + ' ' + statNames[stat])
        .join(' · ');
      return { price, effect, stats };
    })
  };
}

function program(id, key, name, description, prices, settings) {
  return {
    id,
    key,
    name,
    description,
    kind: 'program',
    tiers: prices.map((price, i) => ({ price, ...settings[i] }))
  };
}

export const items = [
  program(
    'bolt',
    'Q',
    'Lichtspieß',
    'Ein gerichteter Impuls trifft den ersten Gegner in seiner Flugbahn.',
    [240, 380, 590],
    [
      {
        power: 110,
        scaling: 0.85,
        cost: 30,
        cd: 5.6,
        range: 16,
        radius: 0.5,
        effect: '110 Tech + 85 % Compute · 16 m'
      },
      {
        power: 167,
        scaling: 1,
        cost: 34,
        cd: 5,
        range: 18,
        radius: 0.64,
        effect: '167 Tech + 100 % Compute · 18 m'
      },
      {
        power: 235,
        scaling: 1.2,
        cost: 37,
        cd: 4.4,
        range: 20,
        radius: 0.83,
        effect: '235 Tech + 120 % Compute · 20 m'
      }
    ]
  ),
  program(
    'dash',
    'W',
    'Phasenschritt',
    'Ein kurzer Vorstoß in Zielrichtung. Bauwerke halten dich auf.',
    [210, 330, 480],
    [
      { cost: 28, cd: 11, range: 5, effect: '5 m Vorstoß · alle 11 s' },
      { cost: 24, cd: 9, range: 7, effect: '7 m Vorstoß · alle 9 s' },
      { cost: 20, cd: 7, range: 9, effect: '9 m Vorstoß · alle 7 s' }
    ]
  ),
  program(
    'shield',
    'E',
    'Gegenhaut',
    'Ein temporärer Schild fängt eingehenden Schaden ab.',
    [220, 350, 510],
    [
      {
        power: 105,
        scaling: 0.65,
        cost: 33,
        cd: 14,
        duration: 4,
        effect: '105 Schild + 65 % Compute · 4 s'
      },
      {
        power: 170,
        scaling: 0.8,
        cost: 38,
        cd: 12,
        duration: 5,
        effect: '170 Schild + 80 % Compute · 5 s'
      },
      {
        power: 245,
        scaling: 1,
        cost: 43,
        cd: 11,
        duration: 6,
        effect: '245 Schild + 100 % Compute · 6 s'
      }
    ]
  ),
  program(
    'root',
    'R',
    'Fesseldraht',
    'Ein Drahtimpuls beschädigt sein erstes Ziel und hält bewegliche Gegner fest.',
    [250, 370, 530],
    [
      {
        power: 56,
        scaling: 0.45,
        cost: 33,
        cd: 11,
        range: 13,
        radius: 0.66,
        duration: 1.15,
        effect: '56 Tech + 45 % Compute · 1,15 s Halt'
      },
      {
        power: 90,
        scaling: 0.55,
        cost: 36,
        cd: 10,
        range: 15,
        radius: 0.76,
        duration: 1.65,
        effect: '90 Tech + 55 % Compute · 1,65 s Halt'
      },
      {
        power: 135,
        scaling: 0.7,
        cost: 40,
        cd: 9,
        range: 16,
        radius: 0.9,
        duration: 2.2,
        effect: '135 Tech + 70 % Compute · 2,2 s Halt'
      }
    ]
  ),
  program(
    'field',
    'F',
    'Sperrkreis',
    'Das markierte Gebiet trifft alle Gegner einmal pro Sekunde.',
    [400, 500, 670],
    [
      {
        power: 34,
        scaling: 0.24,
        cost: 55,
        cd: 16,
        range: 12,
        radius: 3.8,
        duration: 4,
        effect: '4 × (34 Tech + 24 % Compute) · 3,8 m Radius'
      },
      {
        power: 47,
        scaling: 0.3,
        cost: 60,
        cd: 15,
        range: 13,
        radius: 4.5,
        duration: 5,
        effect: '5 × (47 Tech + 30 % Compute) · 4,5 m Radius'
      },
      {
        power: 61,
        scaling: 0.34,
        cost: 65,
        cd: 14,
        range: 14,
        radius: 5.2,
        duration: 6,
        effect: '6 × (61 Tech + 34 % Compute) · 5,2 m Radius'
      }
    ]
  ),
  program(
    'override',
    'T',
    'Nullbefehl',
    'Ein gezielter Override durchdringt Plating und Firewall.',
    [1120, 940, 1250],
    [
      {
        power: 158,
        scaling: 0.55,
        cost: 65,
        cd: 21,
        range: 13,
        effect: '158 Override + 55 % Compute · 13 m'
      },
      {
        power: 235,
        scaling: 0.7,
        cost: 70,
        cd: 18,
        range: 14,
        effect: '235 Override + 70 % Compute · 14 m'
      },
      {
        power: 325,
        scaling: 0.9,
        cost: 75,
        cd: 16,
        range: 15,
        effect: '325 Override + 90 % Compute · 15 m'
      }
    ]
  ),
  program(
    'uplink',
    'B',
    'Uplink',
    'Halte die Verbindung, um zum eigenen Core zurückzukehren.',
    [150, 320, 480],
    [
      { cost: 12, cd: 24, duration: 4, effect: '4 s Aufbau · Schaden unterbricht' },
      { cost: 10, cd: 20, duration: 3, effect: '3 s Aufbau · gegen Schaden geschützt' },
      { cost: 6, cd: 15, duration: 1.8, effect: '1,8 s Aufbau · gegen Schaden geschützt' }
    ]
  ),
  augment('chassis', 'Stützskelett', 'Mehr Integrity und schnellere Selbstreparatur.', [220, 360, 560], {
    integrity: [160, 220, 290],
    integrityRegen: [1.5, 2, 3]
  }),
  augment('cache', 'Pufferspeicher', 'Mehr Bandwidth und schnellere Rückgewinnung.', [180, 310, 460], {
    bandwidth: [85, 115, 155],
    bandwidthRegen: [1.8, 2.4, 3.2]
  }),
  augment(
    'amplifier',
    'Spulenverstärker',
    'Erhöht den Kinetic-Schaden jedes Grundangriffs.',
    [240, 370, 560],
    { power: [17, 24, 33] }
  ),
  augment('processor', 'Koprozessor', 'Verstärkt Program-Schaden und die Gegenhaut.', [230, 360, 560], {
    compute: [32, 44, 62]
  }),
  augment(
    'armor',
    'Verbundpanzer',
    'Dämpft Kinetic und Tech durch zwei Schutzschichten.',
    [215, 340, 535],
    { plating: [18, 25, 35], firewall: [14, 23, 31] }
  ),
  augment('relay', 'Schaltrelais', 'Erhöht die Zahl der Grundangriffe pro Sekunde.', [210, 340, 540], {
    fireRate: [0.22, 0.32, 0.44]
  }),
  augment('optics', 'Zieloptik', 'Vergrößert die Reichweite der Grundangriffe.', [205, 350, 570], {
    range: [1.25, 1.5, 1.75]
  }),
  augment('drive', 'Servosehnen', 'Erhöht das Lauftempo in jede Richtung.', [175, 300, 470], {
    mobility: [0.65, 0.8, 1]
  })
];

export const itemById = Object.fromEntries(items.map((item) => [item.id, item]));
