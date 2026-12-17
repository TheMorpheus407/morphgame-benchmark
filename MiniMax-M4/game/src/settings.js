// NAHT — player settings, kept in localStorage (the only thing that persists between matches).
const KEY = 'naht.settings.v1';

export const DEFAULT_SETTINGS = {
  music: 0.7,
  sfx: 0.8,
  voice: 1.0,
  bloom: true,
  shadows: true,
  edgePan: true,
  damageNumbers: true,
  cameraLock: true,
  difficulty: 'normal'
};

export function loadSettings() {
  const s = Object.assign({}, DEFAULT_SETTINGS);
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (typeof o[k] === typeof DEFAULT_SETTINGS[k]) s[k] = o[k];
      }
    }
  } catch (e) { /* private mode or blocked storage: defaults */ }
  return s;
}

export function saveSettings(s) {
  try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
}
