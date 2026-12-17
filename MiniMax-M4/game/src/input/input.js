// NAHT — mouse and keyboard. Right-click moves or attacks, left-click attack-moves, keys cast Programs
// (hold to aim, release to cast, right-click cancels), P opens the shop, B is the Uplink.
const PROGRAM_KEYS = {
  q: 'prog_bolt', w: 'prog_dash', e: 'prog_shield', r: 'prog_jam', f: 'prog_zone', c: 'prog_lance', b: 'prog_uplink'
};
const SELF_CAST = new Set(['prog_shield', 'prog_uplink']);
const PAN_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export class Input {
  constructor(canvas, handlers, getSettings) {
    this.canvas = canvas;
    this.h = handlers;
    this.getSettings = getSettings;
    this.mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, inside: false };
    this.keys = new Set();
    this.aim = null;
    this.drag = null;
    this.enabled = false;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    canvas.addEventListener('pointerenter', () => { this.mouse.inside = true; });
    canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.enabled) this.h.zoom(Math.sign(e.deltaY));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.cancelAim(); this.drag = null; });
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) { this.keys.clear(); this.cancelAim(); this.drag = null; }
  }

  cancelAim() {
    if (this.aim) { this.aim = null; this.h.aimEnd(); }
  }

  onDown(e) {
    if (!this.enabled) return;
    this.h.gesture();
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    if (e.button === 1) {
      e.preventDefault();
      this.drag = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 2) {
      e.preventDefault();
      if (this.aim) { this.cancelAim(); return; }
      const target = this.h.pick(e.clientX, e.clientY);
      if (target) this.h.attack(target);
      else {
        const p = this.h.ground(e.clientX, e.clientY);
        if (p) this.h.move(p);
      }
      return;
    }
    if (e.button === 0) {
      if (this.aim) {
        const id = this.aim.id;
        this.aim = null;
        this.h.aimEnd();
        this.h.program(id, this.h.ground(e.clientX, e.clientY));
        return;
      }
      const target = this.h.pick(e.clientX, e.clientY);
      if (target) this.h.attack(target);
      else {
        const p = this.h.ground(e.clientX, e.clientY);
        if (p) this.h.attackMove(p);
      }
    }
  }

  onUp(e) {
    if (e.button === 1) this.drag = null;
  }

  onKey(e, down) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (!down) {
      this.keys.delete(k);
      if (this.aim && this.aim.key === k) {
        const id = this.aim.id;
        this.aim = null;
        this.h.aimEnd();
        if (this.enabled) this.h.program(id, this.h.ground(this.mouse.x, this.mouse.y));
      }
      return;
    }
    if (e.repeat) { if (PAN_KEYS[k] || k === ' ') e.preventDefault(); return; }
    this.h.gesture();
    if (k === 'Escape') {
      if (this.aim) this.cancelAim();
      else this.h.escape();
      return;
    }
    if (!this.enabled) return;
    if (PROGRAM_KEYS[k]) {
      e.preventDefault();
      const id = PROGRAM_KEYS[k];
      if (!this.h.owns(id)) { this.h.denied(id); return; }
      if (SELF_CAST.has(id)) { this.h.program(id, null); return; }
      this.aim = { id, key: k };
      this.h.aimStart(id);
      return;
    }
    if (k === 'p' || k === 'Tab') { e.preventDefault(); this.h.shop(); return; }
    if (k === 'a') { this.h.attackMove(this.h.ground(this.mouse.x, this.mouse.y)); return; }
    if (k === 's') { this.h.stop(); return; }
    if (k === ' ') { e.preventDefault(); this.h.snap(); return; }
    if (k === 'y') { this.h.lock(); return; }
    if (k === 'h' || k === 'F1') { e.preventDefault(); this.h.help(); return; }
    if (PAN_KEYS[k] || k === 'Shift') e.preventDefault();
    this.keys.add(k);
  }

  update(dt) {
    if (!this.enabled) return;
    let px = 0, pz = 0;
    for (const k of Object.keys(PAN_KEYS)) {
      if (this.keys.has(k)) { px += PAN_KEYS[k][0]; pz += PAN_KEYS[k][1]; }
    }
    if (this.drag) {
      const dx = this.mouse.x - this.drag.x, dy = this.mouse.y - this.drag.y;
      this.drag.x = this.mouse.x;
      this.drag.y = this.mouse.y;
      if (dx || dy) this.h.pan(-dx * 0.035, -dy * 0.05);
      return;
    }
    const s = this.getSettings();
    if (s.edgePan && this.mouse.inside && !this.aim) {
      const w = window.innerWidth, hgt = window.innerHeight, m = 8;
      if (this.mouse.x <= m) px -= 1; else if (this.mouse.x >= w - m) px += 1;
      if (this.mouse.y <= m) pz -= 1; else if (this.mouse.y >= hgt - m) pz += 1;
    }
    if (px || pz) this.h.pan(px * 40 * dt, pz * 40 * dt);
  }
}
