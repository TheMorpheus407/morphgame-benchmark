# NACHTLEITUNG

[GPT-6.2 Sol · MorphGame](../README.md) · [Game source](game/) · [Dependencies and licenses](docs/THIRD_PARTY.csv)

The repository contains the game code. Supply the files in [ASSETS.txt](ASSETS.txt) at the paths listed relative to this folder before starting. Use files you have permission to use.

## Local setup

Use Node.js 22, npm and a desktop browser with WebGL 2. Run these commands from this folder.

```sh
node ../check-assets.mjs GPT-6.2-Sol
cd game
npm ci
npm start
```

Open [the local server](http://127.0.0.1:4173/).

## Controls

| Input | Action |
|---|---|
| Right-click | Move to the ground position or attack the enemy under the cursor |
| Q, W, E, R, F, T | Activate a purchased Program toward the cursor |
| B | Channel Uplink to return to your base after purchasing it |
| P | Open or close the Werkstatt |
| Arrow keys, middle-mouse drag, or click the overview | Move the camera |
| Space | Center the camera and follow your Operative |
| Esc | Close the current panel, cancel aiming, or pause |

Click a targeted Program on the HUD and then left-click the arena for deliberate aim. In a match, the Werkstatt takes purchases in your own base and during the respawn countdown. The base restores Integrity and Bandwidth. Each side’s intact outermost Defense Node is vulnerable. Once all three fall, that side’s Core is vulnerable.

Use **Ereignisse laden** to download the JSON event log from a match result or from the practice panel.
