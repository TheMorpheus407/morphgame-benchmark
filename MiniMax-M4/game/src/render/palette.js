// NAHT — colours shared by the renderer, the effects and the interface.
// Sector Kobalt (the player) is cyan, sector Kupfer (the bot) is amber. The three damage types each own a hue
// that is used for projectiles, impact sparks, damage numbers and the practice meter.
export const TEAM_HEX = [0x19b8ff, 0xff8a2a];
export const TEAM_CSS = ['#19b8ff', '#ff8a2a'];
export const TEAM_NAMES = ['Kobalt', 'Kupfer'];
export const DTYPE_HEX = { kinetic: 0xffe6a0, tech: 0xb46bff, override: 0x9dff3a };
export const DTYPE_CSS = { kinetic: '#ffe6a0', tech: '#b46bff', override: '#9dff3a' };
export const DTYPE_NAMES = { kinetic: 'Kinetic', tech: 'Tech', override: 'Override' };
