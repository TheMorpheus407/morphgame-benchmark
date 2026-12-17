// NAHT — full-screen views: loading, main menu, settings, pause, controls and the end screen.
import { h, fmtTime, num, ROMAN } from './dom.js';
import { TEAM_NAMES, TEAM_CSS } from '../render/palette.js';
import { TEAM_PLAYER, TEAM_BOT } from '../config.js';

export class Screens {
  constructor(root, assets, settings, handlers) {
    this.assets = assets;
    this.settings = settings;
    this.h = handlers;
    this.el = h('div', { class: 'screens' });
    root.appendChild(this.el);
    this.settingsEl = this.buildSettings();
    this.buildLoading();
    this.buildMenu();
    this.buildPause();
    this.buildHelp();
    this.buildEnd();
    this.buildError();
  }

  // Bring the toggles in line with the settings after a change made by a key or the camera.
  syncSettings() {
    for (const k of Object.keys(this.toggles)) this.toggles[k].classList.toggle('on', !!this.settings[k]);
  }

  show(name) {
    for (const c of this.el.children) c.classList.toggle('hidden', c.dataset.screen !== name);
    this.current = name;
  }

  hideAll() {
    for (const c of this.el.children) c.classList.add('hidden');
    this.current = null;
  }

  buildSettings() {
    const s = this.settings;
    const slider = (label, key) => {
      const val = h('span', { class: 'set-val', text: Math.round(s[key] * 100) + ' %' });
      const input = h('input', {
        type: 'range', min: '0', max: '100', value: String(Math.round(s[key] * 100)),
        oninput: (e) => { s[key] = Number(e.target.value) / 100; val.textContent = e.target.value + ' %'; this.h.settingsChanged(key); }
      });
      return h('label', { class: 'set-row' }, [h('span', { class: 'set-label', text: label }), input, val]);
    };
    this.toggles = {};
    const toggle = (label, key) => {
      const b = h('button', { class: 'set-toggle' + (s[key] ? ' on' : ''), onclick: () => { s[key] = !s[key]; b.classList.toggle('on', s[key]); this.h.settingsChanged(key); } }, [h('span', { text: label }), h('i')]);
      this.toggles[key] = b;
      return b;
    };
    return h('div', { class: 'settings' }, [
      h('h3', { text: 'Lautstärke' }),
      slider('Musik', 'music'), slider('Effekte', 'sfx'), slider('Stimme', 'voice'),
      h('h3', { text: 'Darstellung und Kamera' }),
      toggle('Bloom', 'bloom'), toggle('Schatten', 'shadows'), toggle('Schadenszahlen', 'damageNumbers'),
      toggle('Kamera fixieren', 'cameraLock'), toggle('Kamera am Bildschirmrand bewegen', 'edgePan')
    ]);
  }

  buildLoading() {
    this.loadBar = h('i');
    this.loadText = h('div', { class: 'load-text', text: 'Lade …' });
    this.loading = h('div', { class: 'screen loading', 'data-screen': 'loading' }, [
      h('div', { class: 'load-box' }, [
        h('div', { class: 'logo' }, [h('span', { text: 'NA' }), h('i', { class: 'logo-seam' }), h('span', { text: 'HT' })]),
        h('div', { class: 'load-bar' }, [this.loadBar]),
        this.loadText
      ])
    ]);
    this.el.appendChild(this.loading);
  }

  setLoading(p, text) {
    this.loadBar.style.width = Math.round(p * 100) + '%';
    if (text) this.loadText.textContent = text;
  }

  buildMenu() {
    const s = this.settings;
    this.startBtn = h('button', { class: 'btn primary', onclick: () => this.h.startMatch() }, 'Lade …');
    this.practiceBtn = h('button', { class: 'btn', onclick: () => this.h.startPractice() }, 'Übung');
    this.practiceBtn.disabled = true;
    const seg = h('div', { class: 'seg' });
    const segBtns = {};
    for (const [key, label] of [['weak', 'Leicht'], ['normal', 'Normal'], ['strong', 'Schwer']]) {
      const b = h('button', { class: s.difficulty === key ? 'on' : '', onclick: () => {
        s.difficulty = key;
        for (const k of Object.keys(segBtns)) segBtns[k].classList.toggle('on', k === key);
        this.h.settingsChanged('difficulty');
      } }, label);
      segBtns[key] = b;
      seg.appendChild(b);
    }
    // The settings block is one element that lives in the menu modal or in the pause screen.
    this.menuSlot = h('div', { class: 'pause-settings' });
    this.settingsModal = h('div', { class: 'modal hidden' }, [
      h('div', { class: 'panel' }, [
        h('h2', { text: 'Einstellungen' }),
        this.menuSlot,
        h('button', { class: 'btn', onclick: () => this.settingsModal.classList.add('hidden') }, 'Schließen')
      ])
    ]);
    this.titleArt = h('div', { class: 'title-art' });
    this.menu = h('div', { class: 'screen menu', 'data-screen': 'menu' }, [
      this.titleArt,
      h('div', { class: 'menu-shade' }),
      h('div', { class: 'menu-col' }, [
        h('div', { class: 'logo big' }, [h('span', { text: 'NA' }), h('i', { class: 'logo-seam' }), h('span', { text: 'HT' })]),
        h('div', { class: 'tagline', text: 'Ein Datenkanal. Zwei Operative. Ein Core.' }),
        h('div', { class: 'menu-buttons' }, [
          this.startBtn,
          h('div', { class: 'seg-row' }, [h('span', { text: 'Gegner' }), seg]),
          this.practiceBtn,
          h('button', { class: 'btn', onclick: () => this.showHelp() }, 'Steuerung'),
          h('button', { class: 'btn', onclick: () => this.settingsModal.classList.remove('hidden') }, 'Einstellungen')
        ]),
        h('div', { class: 'menu-foot', text: 'NAHT 1.0 · läuft lokal und ohne Netzwerk' })
      ]),
      this.settingsModal
    ]);
    this.el.appendChild(this.menu);
  }

  setTitle(img) {
    const im = h('img', { class: 'title-art', src: img.src, alt: '' });
    this.titleArt.replaceWith(im);
    this.titleArt = im;
  }

  setReady(p) {
    if (p >= 1) {
      this.startBtn.disabled = false;
      this.startBtn.textContent = 'Gefecht starten';
      this.practiceBtn.disabled = false;
    } else {
      this.startBtn.disabled = true;
      this.startBtn.textContent = 'Lade … ' + Math.round(p * 100) + ' %';
    }
  }

  buildPause() {
    this.pauseSlot = h('div', { class: 'pause-settings' });
    this.pause = h('div', { class: 'screen pause', 'data-screen': 'pause' }, [
      h('div', { class: 'panel wide' }, [
        h('h2', { text: 'Pause' }),
        h('div', { class: 'pause-cols' }, [
          h('div', { class: 'pause-left' }, [
            h('button', { class: 'btn primary', onclick: () => this.h.resume() }, 'Fortsetzen'),
            h('button', { class: 'btn', onclick: () => this.showHelp() }, 'Steuerung'),
            h('button', { class: 'btn', onclick: () => this.h.restart() }, 'Gefecht neu starten'),
            h('button', { class: 'btn', onclick: () => this.h.toMenu() }, 'Zum Hauptmenü')
          ]),
          this.pauseSlot
        ])
      ])
    ]);
    this.el.appendChild(this.pause);
  }

  showMenu() {
    this.menuSlot.appendChild(this.settingsEl);
    this.settingsModal.classList.add('hidden');
    this.show('menu');
  }

  showPause() {
    this.pauseSlot.appendChild(this.settingsEl);
    this.show('pause');
  }

  buildHelp() {
    const rows = [
      ['Rechte Maustaste', 'bewegen / angreifen'],
      ['Linke Maustaste', 'Angriff bewegen: greift Gegner in der Nähe an'],
      ['A', 'Angriff bewegen auf den Mauszeiger'],
      ['Q W E R F C', 'Programs: halten = zielen, loslassen = wirken, Rechtsklick bricht ab'],
      ['B', 'Uplink: kanalisiert und bringt dich in die Basis'],
      ['P oder Tab', 'Laden öffnen und schließen'],
      ['S', 'anhalten'],
      ['Leertaste', 'Kamera auf den Operative'],
      ['Y', 'Kamera fixieren an / aus'],
      ['Pfeiltasten, mittlere Maustaste, Bildschirmrand', 'Kamera bewegen'],
      ['Mausrad', 'Zoom'],
      ['H', 'diese Übersicht'],
      ['Esc', 'Pause']
    ];
    this.help = h('div', { class: 'screen help', 'data-screen': 'help' }, [
      h('div', { class: 'panel wide' }, [
        h('h2', { text: 'Steuerung' }),
        h('p', { class: 'help-goal', text: 'Ziel: Zerstöre die drei Defense Nodes von Kupfer in der Reihenfolge außen, Mitte, innen und danach den Core. Kaufe im Laden in deiner Basis oder während du ausgeschaltet bist.' }),
        h('div', { class: 'help-rows' }, rows.map(([k, v]) => h('div', { class: 'help-row' }, [h('kbd', { text: k }), h('span', { text: v })]))),
        h('button', { class: 'btn primary', onclick: () => this.hideHelp() }, 'Schließen')
      ])
    ]);
    this.el.appendChild(this.help);
  }

  showHelp() {
    this.helpReturn = this.current;
    this.show('help');
  }

  hideHelp() {
    this.show(this.helpReturn || null);
    this.helpReturn = null;
    if (this.h.helpClosed) this.h.helpClosed();
  }

  buildEnd() {
    this.endTitle = h('h1');
    this.endSub = h('div', { class: 'end-sub' });
    this.endStats = h('div', { class: 'end-stats' });
    this.end = h('div', { class: 'screen end', 'data-screen': 'end' }, [
      h('div', { class: 'panel wide' }, [
        this.endTitle,
        this.endSub,
        this.endStats,
        h('div', { class: 'end-buttons' }, [
          h('button', { class: 'btn primary', onclick: () => this.h.downloadLog() }, 'Ereignisprotokoll herunterladen'),
          h('button', { class: 'btn', onclick: () => this.h.restart() }, 'Revanche'),
          h('button', { class: 'btn', onclick: () => this.h.toMenu() }, 'Zum Hauptmenü')
        ])
      ])
    ]);
    this.el.appendChild(this.end);
  }

  showEnd(world) {
    const win = world.winner === TEAM_PLAYER;
    this.endTitle.textContent = win ? 'SIEG' : 'NIEDERLAGE';
    this.endTitle.className = win ? 'win' : 'loss';
    this.endSub.textContent = win ? 'Der Core von Kupfer ist zerstört.' : 'Der Core von Kobalt ist gefallen.';
    const p = world.ops[TEAM_PLAYER], b = world.ops[TEAM_BOT];
    const build = (op) => {
      const names = Object.keys(op.items).map((id) => {
        const it = world.items.get(id);
        return (it ? it.name : id) + ' ' + ROMAN[op.items[id]];
      });
      return names.length ? names.join(', ') : 'keine Käufe';
    };
    const row = (label, a, c) => h('div', { class: 'end-row' }, [h('span', { text: label }), h('b', { text: String(a) }), h('b', { text: String(c) })]);
    this.endStats.innerHTML = '';
    this.endStats.appendChild(h('div', { class: 'end-row head' }, [
      h('span', { text: 'Dauer ' + fmtTime(world.time) }),
      h('b', { text: TEAM_NAMES[0], style: { color: TEAM_CSS[0] } }),
      h('b', { text: TEAM_NAMES[1], style: { color: TEAM_CSS[1] } })
    ]));
    this.endStats.appendChild(row('Ausschaltungen', p.kills, b.kills));
    this.endStats.appendChild(row('Ausfälle', p.deaths, b.deaths));
    this.endStats.appendChild(row('Letzte Treffer', p.lastHits, b.lastHits));
    this.endStats.appendChild(row('Zerstörte Defense Nodes', p.nodesDestroyed, b.nodesDestroyed));
    this.endStats.appendChild(row('Verdiente Credits', num(p.creditsEarned), num(b.creditsEarned)));
    this.endStats.appendChild(row('Ausgegebene Credits', num(p.creditsSpent), num(b.creditsSpent)));
    this.endStats.appendChild(h('div', { class: 'end-builds' }, [h('div', null, [h('b', { text: 'Build Kobalt', style: { color: TEAM_CSS[0] } }), h('span', { text: build(p) })]), h('div', null, [h('b', { text: 'Build Kupfer', style: { color: TEAM_CSS[1] } }), h('span', { text: build(b) })])]));
    this.show('end');
  }

  buildError() {
    this.errText = h('div', { class: 'err-text' });
    this.error = h('div', { class: 'screen error', 'data-screen': 'error' }, [
      h('div', { class: 'panel' }, [h('h2', { text: 'Fehler beim Start' }), this.errText, h('p', { text: 'Starte den Server neu und lade die Seite neu. Fehlt eine Datei, hilft ein Blick in die Konsole.' })])
    ]);
    this.el.appendChild(this.error);
  }

  showError(msg) {
    this.errText.textContent = msg;
    this.show('error');
  }
}
