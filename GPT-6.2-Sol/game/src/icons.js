const designs = {
  integrity: 'M12 20S3 15 3 8a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 7-9 12-9 12Z M5 11h4l2-3 2 6 2-3h4',
  regen: 'M5 8a8 8 0 1 1-1 7 M4 4v5h5 M12 8v8 M8 12h8',
  bandwidth: 'M15 2 5 13h6l-2 9 10-12h-6l2-8Z',
  bandregen: 'M5 6h9l-3-3 M14 6l-3 3 M19 18h-9l3 3 M10 18l3-3 M5 10v4 M8 9v6 M12 10v4 M16 9v6 M19 10v4',
  weapon: 'M3 15l11-10 6-1-1 6L8 20H3v-5Z M6 16l3 2 M13 9l3 3 M17 4l3 3',
  compute: 'M7 7h10v10H7z M10 10h4v4h-4z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4',
  plating: 'M3 6l4-3h8l4 3-4 4H7L3 6z M3 11l4-3 M19 11l-4 4H7l-4-4 M3 16l4-3 M19 16l-4 4H7l-4-4',
  firewall: 'M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6l8-3Z M7 9h10 M7 13h10 M9 17h6 M11 9v4 M14 13v4',
  fireRate: 'M6 5l6 7-6 7 M12 5l6 7-6 7 M3 8l3 4-3 4',
  range: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5 M12 7v10 M7 12h10 M12 10l2 2-2 2-2-2 2-2Z',
  mobility: 'M3 14h7l3-8 6 7-4 7H5l-2-2v-4Z M5 16h3 M1 9h7 M4 5h5 M17 13l4 2',
  bolt: 'M4 20 15 9 M8 21l8-8 M3 16l8-8 M13 7l2 2 2 2 4-7-8 3Z',
  dash: 'M3 18h5l6-6-3-3h6l4-5-2 10-5 1-4 6H3v-3Z M3 11h5 M2 15h3',
  shield: 'M12 2l8 4v9l-8 7-8-7V6l8-4Z M12 6l4 3v4l-4 4-4-4V9l4-3Z',
  snare: 'M4 4l16 16 M20 4 4 20 M7 3 3 7 M21 7l-4-4 M7 21l-4-4 M21 17l-4 4 M12 7l5 5-5 5-5-5 5-5Z',
  zone: 'M12 8l4 2v4l-4 2-4-2v-4l4-2Z M12 3l8 4v10l-8 4-8-4V7l8-4Z M12 3v5 M20 17l-4-3 M4 17l4-3',
  override: 'M12 2l10 10-10 10L2 12 12 2Z M13 6l-5 7h4l-1 5 5-7h-4l1-5Z',
  uplink: 'M12 3l-5 5 M12 3l5 5 M12 3v12 M4 13a9 5 0 1 0 16 0 M7 14a6 3 0 1 0 10 0',
  credits: 'M12 2 20 7v10l-8 5-8-5V7l8-5Z M15 7h-4l-3 3v4l3 3h4',
  settings: 'M9 3h6l1 3 3 1 2 4-2 2v4l-4 3-3-1-3 1-4-3v-4l-2-2 2-4 3-1 1-3Z M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z',
  shop: 'M5 8h14l2 13H3L5 8Z M8 8V6a4 4 0 0 1 8 0v2 M9 13h6',
  pause: 'M8 5v14 M16 5v14',
  target: 'M12 2v5 M12 17v5 M2 12h5 M17 12h5 M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z',
  sound: 'M4 10h4l5-4v12l-5-4H4v-4Z M16 9q4 3 0 6 M19 6q6 6 0 12',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z M9 9a3 3 0 1 1 4 2.7q-1 1-1 2.3 M12 17h.01',
  close: 'M6 6l12 12 M18 6 6 18',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
  lock: 'M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3 M12 14v2',
  core: 'M12 2l8 5v10l-8 5-8-5V7l8-5Z M12 6l4 6-4 6-4-6 4-6Z',
  node: 'M12 3l6 5-2 12H8L6 8l6-5Z M7 8h10 M9 15h6',
  match: 'M4 20 18 6 M4 16l4 4 M13 5h6v6 M5 5l5 5 M4 9V4h5 M14 14l6 6 M16 20l4-4',
  lab: 'M9 3h6 M10 3v6l-6 9q-1 3 2 3h12q3 0 2-3l-6-9V3 M7 14h10 M10 17h.01 M14 18h.01',
  mouse: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0V9Z M6 10h12 M12 3v7',
  skull: 'M3 10a9 8 0 0 1 18 0q0 4-4 6v4H7v-4q-4-2-4-6Z M8 10h1 M15 10h1 M10 17v3 M14 17v3',
  check: 'M5 12l4 4L19 6',
};

const cache = new Map();

export function icon(name, color = '#b9f8de') {
  const key = name + color;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 72;
  const ctx = canvas.getContext('2d');
  ctx.scale(3, 3);
  ctx.lineWidth = 1.46;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  const path = new Path2D(designs[name] || designs.compute);
  ctx.stroke(path);
  const html = '<span aria-hidden="true" class="icon" style="--icon:url(' + canvas.toDataURL() + ')"></span>';
  cache.set(key, html);
  return html;
}
