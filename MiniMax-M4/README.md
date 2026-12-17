# NAHT

[MiniMax M4 · MorphGame](../README.md) · [Game source](game/) · [Dependencies and licenses](docs/THIRD_PARTY.csv)

The repository contains the game code. Supply the files in [ASSETS.txt](ASSETS.txt) at the paths listed relative to this folder before starting. Use files you have permission to use.

The original inline SVG favicon is an external file in this edition. The vendored Three.js files retain their [MIT license](game/vendor/three/LICENSE).

## Local setup

Use Node.js 22, npm and a desktop browser with WebGL 2. Run these commands from this folder.

```sh
node ../check-assets.mjs MiniMax-M4
cd game
npm ci
npm start
```

Open [the local server](http://127.0.0.1:5173/).

## Fiction

Neu-Kaskade is a megacity of rain and neon. Deep in it runs die Naht, a sunken data canal that keeps both halves of the
city alive, and two sectors claim it: Kobalt (cobalt blue, the player's side) and Kupfer (copper, the bot's side). Each
side sends one Operative down into the canal. Whoever destroys the other side's three Defense Nodes and then its Core
owns the Naht.

The menu says it in one line: "Ein Datenkanal. Zwei Operative. Ein Core."

## How a match works

- **Goal:** destroy the three enemy Defense Nodes in the order outer, middle, inner, then the Core. A node can only be
  damaged once the one in front of it has fallen. The match ends when a Core is destroyed.
- **Drones:** both sides send waves of Drones down the lane (Wespe, Schütze, Brecher). Every third wave is a
  reinforcement wave with a Brecher.
- **Credits:** you start with 700. Drones, the enemy Operative and Defense Nodes pay Credits, and each side gets 26
  Credits every 10 seconds.
- **Shop:** press P in your own base or while you are dead. There are 11 Augments and 7 Programs, each with up to three
  tiers that are bought in order. There is no selling and no refund. Prices, rewards and the bot's builds are in
  the game source.
- **Damage:** Kinetic comes from basic attacks and is reduced by Plating, Tech comes from Programs and is reduced by
  Firewall, Override ignores both.
- **Death:** you see a recap of the damage of the last 14 seconds, can shop, and respawn in your base.
- **Difficulty:** Leicht, Normal or Schwer, chosen in the main menu. The bot plays by the same rules as you and sees only
  what is public.

## Controls

| Input | Action |
|---|---|
| Right mouse button | Move; attack the enemy under the cursor |
| Left mouse button | Attack-move: go there and attack enemies on the way |
| A | Attack-move to the cursor |
| Q W E R F C | Programs: hold to aim, release to cast; right-click or Esc cancels |
| B | Uplink: channel, then teleport to your base |
| P or Tab | Open and close the shop |
| S | Stop |
| Space | Centre the camera on your Operative |
| Y | Camera lock on or off |
| Arrow keys, middle mouse button, screen edge | Move the camera |
| Mouse wheel | Zoom |
| H or F1 | Controls overview |
| Esc | Pause |

The Programs are Impulsbolzen (Q, projectile), Phasensprung (W, dash), Schutzfeld (E, shield), Störsignal (R, stun),
Sengfeld (F, damage zone), Override-Lanze (C, line attack) and Uplink (B). A Program appears in the bar once its first
tier is bought.

## Screens and modes

- **Main menu:** start a match, choose the difficulty, open the practice mode, the controls overview and the settings.
- **Settings:** volumes for music, effects and voice; Bloom, shadows, damage numbers, camera lock and edge panning. They
  are kept in the browser's localStorage.
- **Match:** HUD with Integrity and Bandwidth, the Program bar, Credits, minimap, kill feed, structure status and
  announcer.
- **Shop:** Augments, Programs and the Operative's current stats. Every item shows its icon, tier, effect and price, and
  why it cannot be bought right now.
- **Pause, controls overview, death recap, end screen** with the statistics of both sides.
- **Practice mode (Übung):** unlimited Credits, buying anywhere, no bot. A panel spawns Drones and waves, a dummy, resets
  the build or the field, shows the damage per type and offers the event log.
- **Event log:** the end screen and the practice panel download the match as JSON (`naht-<mode>-<start time>.json`).
