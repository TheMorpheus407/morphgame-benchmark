# SEKTOR NULL

[Gemini 4 Neon · MorphGame](../README.md) · [Game source](game/) · [Dependencies and licenses](docs/THIRD_PARTY.csv)

The repository contains the game code. Supply the files in [ASSETS.txt](ASSETS.txt) at the paths listed relative to this folder before starting. Use files you have permission to use.

## Local setup

Use Node.js 22, npm and a desktop browser with WebGL 2. Run these commands from this folder.

```sh
node ../check-assets.mjs Gemini-4-Neon
cd game
npm ci
npm run build
npm start
```

Open [the local server](http://127.0.0.1:4173/).

## Steuerung

| Taste / Eingabe | Aktion |
|---|---|
| **Rechtsklick** | Bewegen oder gegnerische Einheit / Struktur angreifen |
| **Q** | **Impuls-Lanze** (Projektil-Program — Tech, Stufe III + Override) |
| **W** | **Phasen-Sprung** (Mobilitäts-Program — Dash, Stufe III Schockwelle) |
| **E** | **Aegis-Barriere** (Defensiv-Program — Schild & Integrity-Heilung) |
| **R** | **Stasis-Fessel** (Kontroll-Program — Root, Verlangsamung, Stufe III Stun) |
| **F** | **Kortex-Feld** (Dauerhafte Zone — Tech-Pulse, Stufe III + Override) |
| **B** | **Uplink** (Rückkehr-Kanalisierung zur Basis; Stufe III ununterbrechbar) |
| **P** | **Shop** öffnen / schließen (Kauf in eigener Basis oder während Respawn) |
| **Leertaste** | Kamera sofort auf deinen Operative zentrieren & fixieren |
| **Pfeiltasten / Mittlere Maustaste / Lane-Radar** | Kamera frei über die Lane bewegen |
| **S** | Sofort anhalten (bricht Uplink ab) |
| **ESC** | Pause-Menü (mit getrennten Reglern für Musik, Effekte und Stimme) |

---
