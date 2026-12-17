/**
 * Fixed shop catalog configuration for SEKTOR NULL.
 * Prices NEVER change during a match. No selling and no refunds.
 * Every Augment and Program has 3 tiers bought strictly in order (T1 -> T2 -> T3).
 *
 * Mandatory English terms preserved verbatim everywhere:
 * Operative, Program, Augment, Integrity, Bandwidth, Credits, Drone, Defense Node,
 * Core, Uplink, Plating, Firewall, Weapon Power, Compute, Fire Rate, Mobility,
 * Kinetic, Tech, Override.
 */

export type ItemCategory = 'augment' | 'program';

export type ProgramKey = 'Q' | 'W' | 'E' | 'R' | 'F' | 'B';

export interface AugmentStatBonus {
  maxIntegrity?: number;
  integrityRegen?: number;
  maxBandwidth?: number;
  bandwidthRegen?: number;
  weaponPower?: number;
  compute?: number;
  plating?: number;
  firewall?: number;
  fireRatePct?: number; // e.g., 0.22 = +22%
  attackRange?: number;
  mobility?: number;
  overrideBonusFlat?: number; // flat Override bonus damage on attacks & Program hits
  overrideConvertPct?: number; // converts % of Kinetic/Tech damage into pure Override damage
}

export interface AugmentTierConfig {
  tier: 1 | 2 | 3;
  price: number;
  summary: string;
  bonus: AugmentStatBonus; // Cumulative bonus at this tier!
}

export interface AugmentItemConfig {
  id: string;
  category: 'augment';
  name: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  tiers: [AugmentTierConfig, AugmentTierConfig, AugmentTierConfig];
}

export interface ProgramTierConfig {
  tier: 1 | 2 | 3;
  price: number;
  bandwidthCost: number;
  cooldown: number;
  range: number;
  summary: string;
  /** Program-specific numerical parameters */
  baseDamage?: number;
  computeRatio?: number;
  overrideDamage?: number;
  shieldBase?: number;
  shieldComputeRatio?: number;
  healBase?: number;
  healComputeRatio?: number;
  shieldDuration?: number;
  retaliationBase?: number;
  retaliationComputeRatio?: number;
  dashDistance?: number;
  speedBuff?: number;
  speedBuffDuration?: number;
  rootDuration?: number;
  stunDuration?: number;
  slowPct?: number;
  slowDuration?: number;
  radius?: number;
  zoneDuration?: number;
  tickInterval?: number;
  pierceDrones?: boolean;
  channelDuration?: number;
  interruptMode?: 'any' | 'operative_or_node' | 'none';
  arrivalRestorePct?: number;
}

export interface ProgramItemConfig {
  id: 'pulse_lance' | 'phase_dash' | 'aegis_shell' | 'stasis_lock' | 'cortex_zone' | 'uplink';
  category: 'program';
  key: ProgramKey;
  name: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  targetType: 'direction' | 'point' | 'self';
  tiers: [ProgramTierConfig, ProgramTierConfig, ProgramTierConfig];
}

export type ShopItemConfig = AugmentItemConfig | ProgramItemConfig;

export const AUGMENTS: AugmentItemConfig[] = [
  {
    id: 'vital_matrix',
    category: 'augment',
    name: 'Vital-Matrix',
    subtitle: 'Integrity & Regeneration',
    icon: './assets/icons/vital_matrix.webp',
    accentColor: '#10b981',
    tiers: [
      {
        tier: 1,
        price: 250,
        summary: '+160 Integrity, +2,5 Integrity/s',
        bonus: { maxIntegrity: 160, integrityRegen: 2.5 },
      },
      {
        tier: 2,
        price: 475,
        summary: '+420 Integrity, +6,5 Integrity/s',
        bonus: { maxIntegrity: 420, integrityRegen: 6.5 },
      },
      {
        tier: 3,
        price: 750,
        summary: '+820 Integrity, +13,0 Integrity/s',
        bonus: { maxIntegrity: 820, integrityRegen: 13.0 },
      },
    ],
  },
  {
    id: 'synapse_bus',
    category: 'augment',
    name: 'Synapsen-Bus',
    subtitle: 'Bandwidth & Regeneration',
    icon: './assets/icons/synapse_bus.webp',
    accentColor: '#38bdf8',
    tiers: [
      {
        tier: 1,
        price: 225,
        summary: '+120 Bandwidth, +3,0 Bandwidth/s',
        bonus: { maxBandwidth: 120, bandwidthRegen: 3.0 },
      },
      {
        tier: 2,
        price: 425,
        summary: '+320 Bandwidth, +8,0 Bandwidth/s',
        bonus: { maxBandwidth: 320, bandwidthRegen: 8.0 },
      },
      {
        tier: 3,
        price: 675,
        summary: '+640 Bandwidth, +16,0 Bandwidth/s',
        bonus: { maxBandwidth: 640, bandwidthRegen: 16.0 },
      },
    ],
  },
  {
    id: 'rail_core',
    category: 'augment',
    name: 'Rail-Kern',
    subtitle: 'Weapon Power (Kinetic)',
    icon: './assets/icons/rail_core.webp',
    accentColor: '#f59e0b',
    tiers: [
      {
        tier: 1,
        price: 300,
        summary: '+18 Weapon Power',
        bonus: { weaponPower: 18 },
      },
      {
        tier: 2,
        price: 550,
        summary: '+48 Weapon Power',
        bonus: { weaponPower: 48 },
      },
      {
        tier: 3,
        price: 875,
        summary: '+96 Weapon Power',
        bonus: { weaponPower: 96 },
      },
    ],
  },
  {
    id: 'neural_amp',
    category: 'augment',
    name: 'Neural-Verstärker',
    subtitle: 'Compute (Tech & Schilde)',
    icon: './assets/icons/neural_amp.webp',
    accentColor: '#a855f7',
    tiers: [
      {
        tier: 1,
        price: 300,
        summary: '+24 Compute',
        bonus: { compute: 24 },
      },
      {
        tier: 2,
        price: 550,
        summary: '+62 Compute',
        bonus: { compute: 62 },
      },
      {
        tier: 3,
        price: 875,
        summary: '+125 Compute',
        bonus: { compute: 125 },
      },
    ],
  },
  {
    id: 'titanium_shell',
    category: 'augment',
    name: 'Titan-Hülle',
    subtitle: 'Plating gegen Kinetic',
    icon: './assets/icons/titanium_shell.webp',
    accentColor: '#d97706',
    tiers: [
      {
        tier: 1,
        price: 250,
        summary: '+28 Plating, +60 Integrity',
        bonus: { plating: 28, maxIntegrity: 60 },
      },
      {
        tier: 2,
        price: 475,
        summary: '+73 Plating, +170 Integrity',
        bonus: { plating: 73, maxIntegrity: 170 },
      },
      {
        tier: 3,
        price: 750,
        summary: '+143 Plating, +350 Integrity',
        bonus: { plating: 143, maxIntegrity: 350 },
      },
    ],
  },
  {
    id: 'cipher_ward',
    category: 'augment',
    name: 'Chiffre-Schirm',
    subtitle: 'Firewall gegen Tech',
    icon: './assets/icons/cipher_ward.webp',
    accentColor: '#06b6d4',
    tiers: [
      {
        tier: 1,
        price: 250,
        summary: '+28 Firewall, +50 Bandwidth',
        bonus: { firewall: 28, maxBandwidth: 50 },
      },
      {
        tier: 2,
        price: 475,
        summary: '+73 Firewall, +140 Bandwidth',
        bonus: { firewall: 73, maxBandwidth: 140 },
      },
      {
        tier: 3,
        price: 750,
        summary: '+143 Firewall, +280 Bandwidth',
        bonus: { firewall: 143, maxBandwidth: 280 },
      },
    ],
  },
  {
    id: 'overclock_trigger',
    category: 'augment',
    name: 'Übertakt-Auslöser',
    subtitle: 'Fire Rate',
    icon: './assets/icons/overclock_trigger.webp',
    accentColor: '#fb923c',
    tiers: [
      {
        tier: 1,
        price: 275,
        summary: '+22 % Fire Rate',
        bonus: { fireRatePct: 0.22 },
      },
      {
        tier: 2,
        price: 525,
        summary: '+57 % Fire Rate',
        bonus: { fireRatePct: 0.57 },
      },
      {
        tier: 3,
        price: 825,
        summary: '+112 % Fire Rate',
        bonus: { fireRatePct: 1.12 },
      },
    ],
  },
  {
    id: 'optic_rail',
    category: 'augment',
    name: 'Optik-Visier',
    subtitle: 'Angriffsreichweite & Weapon Power',
    icon: './assets/icons/optic_rail.webp',
    accentColor: '#eab308',
    tiers: [
      {
        tier: 1,
        price: 300,
        summary: '+1,4 m Reichweite, +6 Weapon Power',
        bonus: { attackRange: 1.4, weaponPower: 6 },
      },
      {
        tier: 2,
        price: 550,
        summary: '+3,2 m Reichweite, +18 Weapon Power',
        bonus: { attackRange: 3.2, weaponPower: 18 },
      },
      {
        tier: 3,
        price: 850,
        summary: '+5,4 m Reichweite, +38 Weapon Power',
        bonus: { attackRange: 5.4, weaponPower: 38 },
      },
    ],
  },
  {
    id: 'servo_drive',
    category: 'augment',
    name: 'Servo-Antrieb',
    subtitle: 'Mobility',
    icon: './assets/icons/servo_drive.webp',
    accentColor: '#22d3ee',
    tiers: [
      {
        tier: 1,
        price: 225,
        summary: '+0,9 Mobility',
        bonus: { mobility: 0.9 },
      },
      {
        tier: 2,
        price: 425,
        summary: '+2,2 Mobility',
        bonus: { mobility: 2.2 },
      },
      {
        tier: 3,
        price: 675,
        summary: '+4,0 Mobility',
        bonus: { mobility: 4.0 },
      },
    ],
  },
  {
    id: 'override_kernel',
    category: 'augment',
    name: 'Override-Kernel',
    subtitle: 'Override-Schaden (ignoriert Plating & Firewall)',
    icon: './assets/icons/override_kernel.webp',
    accentColor: '#f43f9e',
    tiers: [
      {
        tier: 1,
        price: 650,
        summary: '+18 Override-Schaden pro Treffer',
        bonus: { overrideBonusFlat: 18, overrideConvertPct: 0 },
      },
      {
        tier: 2,
        price: 950,
        summary: '+36 Override-Schaden & 14 % Override-Konvertierung',
        bonus: { overrideBonusFlat: 36, overrideConvertPct: 0.14 },
      },
      {
        tier: 3,
        price: 1350,
        summary: '+64 Override-Schaden & 28 % Override-Konvertierung',
        bonus: { overrideBonusFlat: 64, overrideConvertPct: 0.28 },
      },
    ],
  },
];

export const PROGRAMS: ProgramItemConfig[] = [
  {
    id: 'pulse_lance',
    category: 'program',
    key: 'Q',
    name: 'Impuls-Lanze',
    subtitle: 'Projektil-Program (Tech / T3 Override)',
    icon: './assets/icons/pulse_lance.webp',
    accentColor: '#38bdf8',
    targetType: 'direction',
    tiers: [
      {
        tier: 1,
        price: 200,
        bandwidthCost: 55,
        cooldown: 5.8,
        range: 13.5,
        baseDamage: 78,
        computeRatio: 0.78,
        overrideDamage: 0,
        pierceDrones: false,
        summary: 'Schnelle Tech-Lanze (78 + 78 % Compute Tech-Schaden).',
      },
      {
        tier: 2,
        price: 425,
        bandwidthCost: 65,
        cooldown: 5.0,
        range: 15.5,
        baseDamage: 135,
        computeRatio: 0.98,
        overrideDamage: 0,
        pierceDrones: true,
        summary: 'Durchschlägt Drones; stärkerer Doppel-Helix-Strahl (135 + 98 % Compute Tech).',
      },
      {
        tier: 3,
        price: 750,
        bandwidthCost: 75,
        cooldown: 4.2,
        range: 17.5,
        baseDamage: 195,
        computeRatio: 1.18,
        overrideDamage: 75,
        pierceDrones: true,
        summary: 'Quanten-Lanze: durchschlägt Drones + 75 reiner Override-Schaden.',
      },
    ],
  },
  {
    id: 'phase_dash',
    category: 'program',
    key: 'W',
    name: 'Phasen-Sprung',
    subtitle: 'Mobilitäts-Program (Dash)',
    icon: './assets/icons/phase_dash.webp',
    accentColor: '#00e5ff',
    targetType: 'direction',
    tiers: [
      {
        tier: 1,
        price: 200,
        bandwidthCost: 50,
        cooldown: 8.5,
        range: 6.5,
        dashDistance: 6.5,
        speedBuff: 0,
        speedBuffDuration: 0,
        baseDamage: 0,
        computeRatio: 0,
        summary: 'Schneller kybernetischer 6,5 m Phasen-Dash in Zielrichtung.',
      },
      {
        tier: 2,
        price: 425,
        bandwidthCost: 55,
        cooldown: 7.2,
        range: 8.5,
        dashDistance: 8.5,
        speedBuff: 1.4,
        speedBuffDuration: 2.0,
        baseDamage: 0,
        computeRatio: 0,
        summary: '8,5 m Dash mit Holo-Echos und +1,4 Mobility für 2 s.',
      },
      {
        tier: 3,
        price: 725,
        bandwidthCost: 60,
        cooldown: 5.8,
        range: 10.5,
        dashDistance: 10.5,
        speedBuff: 2.0,
        speedBuffDuration: 2.5,
        baseDamage: 88,
        computeRatio: 0.6,
        radius: 3.6,
        summary: '10,5 m Dash + Ziel-Schockwelle (88 + 60 % Compute Tech) & +2,0 Mobility.',
      },
    ],
  },
  {
    id: 'aegis_shell',
    category: 'program',
    key: 'E',
    name: 'Aegis-Barriere',
    subtitle: 'Defensiv-Program (Schild & Heilung)',
    icon: './assets/icons/aegis_shell.webp',
    accentColor: '#10b981',
    targetType: 'self',
    tiers: [
      {
        tier: 1,
        price: 200,
        bandwidthCost: 60,
        cooldown: 10.5,
        range: 0,
        shieldBase: 115,
        shieldComputeRatio: 0.72,
        healBase: 48,
        healComputeRatio: 0.32,
        shieldDuration: 3.5,
        summary: 'Schild (115 + 72 % Compute) für 3,5 s und Integrity-Heilung (48 + 32 % Compute).',
      },
      {
        tier: 2,
        price: 425,
        bandwidthCost: 70,
        cooldown: 9.2,
        range: 0,
        shieldBase: 205,
        shieldComputeRatio: 0.96,
        healBase: 92,
        healComputeRatio: 0.48,
        shieldDuration: 4.0,
        summary: 'Doppel-Hex-Schild (205 + 96 % Compute, 4 s) & starke Heilung (92 + 48 % Compute).',
      },
      {
        tier: 3,
        price: 725,
        bandwidthCost: 80,
        cooldown: 7.8,
        range: 0,
        shieldBase: 320,
        shieldComputeRatio: 1.25,
        healBase: 148,
        healComputeRatio: 0.68,
        shieldDuration: 4.5,
        retaliationBase: 95,
        retaliationComputeRatio: 0.55,
        radius: 4.2,
        summary: 'Max-Barriere (320 + 125 % Compute), Heilung & Tech-Entladung beim Auslaufen.',
      },
    ],
  },
  {
    id: 'stasis_lock',
    category: 'program',
    key: 'R',
    name: 'Stasis-Fessel',
    subtitle: 'Kontroll-Program (Root / Slow / T3 Stun)',
    icon: './assets/icons/stasis_lock.webp',
    accentColor: '#8b5cf6',
    targetType: 'point',
    tiers: [
      {
        tier: 1,
        price: 225,
        bandwidthCost: 65,
        cooldown: 11.5,
        range: 11.0,
        radius: 2.7,
        baseDamage: 62,
        computeRatio: 0.55,
        rootDuration: 1.25,
        stunDuration: 0,
        slowPct: 0.35,
        slowDuration: 2.0,
        summary: '1,25 s Bewegungs-Root, 2 s 35 % Verlangsamung & Tech-Schaden (2,7 m).',
      },
      {
        tier: 2,
        price: 450,
        bandwidthCost: 75,
        cooldown: 10.0,
        range: 12.2,
        radius: 3.4,
        baseDamage: 115,
        computeRatio: 0.78,
        rootDuration: 1.65,
        stunDuration: 0,
        slowPct: 0.45,
        slowDuration: 2.5,
        summary: 'Stasis-Käfig (3,4 m): 1,65 s Root, 45 % Slow & erhöhter Tech-Schaden.',
      },
      {
        tier: 3,
        price: 750,
        bandwidthCost: 85,
        cooldown: 8.6,
        range: 13.5,
        radius: 4.1,
        baseDamage: 175,
        computeRatio: 1.02,
        rootDuration: 2.1,
        stunDuration: 1.0,
        slowPct: 0.55,
        slowDuration: 3.0,
        summary: 'EMP-Stasis (4,1 m): 1,0 s Betäubung + 2,1 s Root, 55 % Slow & hoher Tech-Schaden.',
      },
    ],
  },
  {
    id: 'cortex_zone',
    category: 'program',
    key: 'F',
    name: 'Kortex-Feld',
    subtitle: 'Dauerhafte Zone (Tech / T3 Override)',
    icon: './assets/icons/cortex_zone.webp',
    accentColor: '#c084fc',
    targetType: 'point',
    tiers: [
      {
        tier: 1,
        price: 250,
        bandwidthCost: 75,
        cooldown: 13.5,
        range: 11.5,
        radius: 3.3,
        zoneDuration: 4.0,
        tickInterval: 0.5,
        baseDamage: 24,
        computeRatio: 0.24,
        overrideDamage: 0,
        slowPct: 0.22,
        summary: '4 s Datensturm-Zone (3,3 m): pulsiert Tech-Schaden alle 0,5 s & 22 % Slow.',
      },
      {
        tier: 2,
        price: 475,
        bandwidthCost: 85,
        cooldown: 12.0,
        range: 12.5,
        radius: 4.2,
        zoneDuration: 5.0,
        tickInterval: 0.5,
        baseDamage: 42,
        computeRatio: 0.34,
        overrideDamage: 0,
        slowPct: 0.3,
        summary: '5 s verstärktes Feld (4,2 m): höhere Tech-Pulse, 30 % Slow & Daten-Pylonen.',
      },
      {
        tier: 3,
        price: 800,
        bandwidthCost: 95,
        cooldown: 10.5,
        range: 13.5,
        radius: 5.0,
        zoneDuration: 6.0,
        tickInterval: 0.5,
        baseDamage: 62,
        computeRatio: 0.44,
        overrideDamage: 18,
        slowPct: 0.38,
        summary: '6 s Kortex-Kuppel (5,0 m): Tech + 18 Override pro Puls & 38 % Slow.',
      },
    ],
  },
  {
    id: 'uplink',
    category: 'program',
    key: 'B',
    name: 'Uplink',
    subtitle: 'Rückkehr-Program zur Basis',
    icon: './assets/icons/uplink.webp',
    accentColor: '#00e5ff',
    targetType: 'self',
    tiers: [
      {
        tier: 1,
        price: 150,
        bandwidthCost: 30,
        cooldown: 22.0,
        range: 0,
        channelDuration: 4.8,
        interruptMode: 'any',
        arrivalRestorePct: 0,
        summary: '4,8 s Kanalisierung -> Teleport zur Basis. Jeder Schaden unterbricht Uplink.',
      },
      {
        tier: 2,
        price: 350,
        bandwidthCost: 25,
        cooldown: 18.0,
        range: 0,
        channelDuration: 3.4,
        interruptMode: 'operative_or_node',
        shieldBase: 90,
        shieldComputeRatio: 0.3,
        arrivalRestorePct: 0.15,
        summary: '3,4 s Kanalisierung, immun gegen Drone-Schaden + leichter Schutzschild.',
      },
      {
        tier: 3,
        price: 600,
        bandwidthCost: 20,
        cooldown: 14.0,
        range: 0,
        channelDuration: 2.2,
        interruptMode: 'none',
        shieldBase: 160,
        shieldComputeRatio: 0.45,
        arrivalRestorePct: 0.35,
        summary: '2,2 s ununterbrechbarer Uplink + 35 % Sofort-Wiederherstellung bei Ankunft.',
      },
    ],
  },
];

export const ALL_SHOP_ITEMS: ShopItemConfig[] = [...AUGMENTS, ...PROGRAMS];

export const SHOP_BY_ID: Record<string, ShopItemConfig> = Object.fromEntries(
  ALL_SHOP_ITEMS.map((item) => [item.id, item])
);

export const PROGRAM_BY_ID: Record<ProgramItemConfig['id'], ProgramItemConfig> = Object.fromEntries(
  PROGRAMS.map((p) => [p.id, p])
) as Record<ProgramItemConfig['id'], ProgramItemConfig>;
