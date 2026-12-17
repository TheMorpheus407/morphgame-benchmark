// Original line symbols on a common 24-unit grid. Item silhouettes match their function.
const shapes = {
  play: '<path fill="currentColor" stroke="none" d="m7 4 13 8-13 8z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  diagonal: '<path d="M5 19 19 5M7 5h12v12"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  sliders: '<path d="M3 6h8m4 0h6M3 12h2m4 0h12M3 18h11m4 0h3"/><path d="M11 3v6M8 9v6m7 0v6"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q5 4 0 8m3-11q8 7 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  time: '<circle cx="12" cy="12" r="8"/><path d="M12 6v6l4 2"/>',
  duel: '<circle cx="8" cy="8" r="3"/><path d="M2 19v-2q1-5 6-5t6 5v2M15 5q7 0 4 6m-3 2q6 0 6 6"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zm0 10 9-5m-9 15V12L3 7"/>',
  lane: '<path d="m2 18 4 4 6-6-4-4ZM12 8l4 4 6-6-4-4zM9 15l6-6"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 2v4m6-4v4m-6 12v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4m-12-5h4v4h-4z"/>',
  credits: '<path d="m8 3-6 9 6 9h8l6-9-6-9z"/><path d="M15 8H9l-3 4 3 4h6"/>',
  book: '<path d="M12 6Q8 3 2 4v14q6-1 10 2 4-3 10-2V4q-6-1-10 2zm0 0v14"/>',
  pause: '<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  lock: '<path d="M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  home: '<path d="m2 12 10-9 10 9m-16-2v10h12V10"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  download: '<path d="M12 2v14m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  bars: '<path d="M3 17v4m5-9v9m5-13v13m5-18v18"/>',
  check: '<path d="m3 12 6 6L21 6"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  bolt: '<path d="M4 19 14 4l-1 7 8-4-12 14 2-8z" fill="currentColor" fill-opacity=".28"/>',
  dash: '<path d="m5 3 10 9L5 21l4-9Zm9 2 7 7-7 7M2 8h3m-4 7h3"/>',
  shield:
    '<path d="m12 2 9 4-2 9q-2 5-7 7-5-2-7-7L3 6z"/><path d="m7 8 5-2 5 2-1 5q-1 4-4 6V7" fill="currentColor" fill-opacity=".3"/>',
  root: '<path d="m2 2 7 2-5 5Zm20 0-2 7-5-5ZM2 22l2-7 5 5Zm20 0-7-2 5-5ZM6 6l4 4m4 4 4 4M6 18l4-4m4-4 4-4"/><circle cx="12" cy="12" r="3"/>',
  field:
    '<ellipse cx="12" cy="16" rx="10" ry="4"/><ellipse cx="12" cy="14" rx="6" ry="3"/><path d="m12 2 3 6-3 5-3-5zM5 9V6m14 5V7"/>',
  override:
    '<path d="m9 2 9 1-5 7h7L8 23l2-9H4z" fill="currentColor" fill-opacity=".35"/><path d="m3 3 3 2m15 11-3 4"/>',
  uplink: '<path d="M4 18v3h16v-3M12 17V3m-6 6 6-6 6 6M4 13l3-3m13 3-3-3"/>',
  chassis: '<path d="m9 2-6 5 2 12 7 3 7-3 2-12-6-5-3 6z"/><path d="m7 9 5 3 5-3m-5 3v7"/>',
  cache: '<path d="M6 5h12v16H6zm3-3h6v3m-6 5h6m-6 4h6m-6 4h4"/>',
  amplifier: '<path d="m3 17 8-12 10-2-3 9-12 9zM7 17l10-10M2 12l4-6m6 15 5-4"/>',
  processor:
    '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="m12 8 4 4-4 4-4-4zM8 2v3m8-3v3M8 19v3m8-3v3M2 8h3m-3 8h3m14-8h3m-3 8h3"/>',
  armor: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  relay: '<path d="m3 17 7-13h4L7 17zm7 3L20 4h2L12 20z"/>',
  optics:
    '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4m0 12v4"/>',
  drive: '<path d="m12 3 8 1-3 10-4 2-3 4H3l1-4 6-4zM3 6h5m-7 5h5m9 8h5"/>',
};
export function icon(id, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${shapes[id] || shapes.chip}</svg>`;
}
export const logo =
  '<svg aria-hidden="true" viewBox="0 0 60 45" class="sign"><path fill="currentColor" d="M2 40 19 5h11l10 20L50 5h9L42 40H32L21 20l-9 20Zm20 0 5-11 5 11Z"/></svg>';
