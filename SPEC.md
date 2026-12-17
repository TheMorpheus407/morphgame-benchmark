# MorphGame — Specification v1.1

Build a complete, playable 1v1 single-lane cyberpunk MOBA for the desktop browser. Every visual and audio production
asset reaches the game through the Higgsfield MCP of this workspace. The game runs locally.

This document describes the game a player experiences. How you produce it is your decision: which tools you combine,
which models you choose, how many assets you make, how you check them and when you are satisfied.

## 1. Vision and quality bar

- A player who starts the game believes they are playing a small, polished indie game: a cyberpunk arena on one lane,
  two identical Operatives, and a shop that turns them into different fighters over the course of a match.
- The game has one coherent visual and sonic identity. Operative, Drones, structures, environment, icons, title art,
  menu, effects, music and voice clearly belong to the same world.
- Nothing reads as a placeholder: no grey or default-material objects, no stand-in shapes for finished elements, no
  missing animations, no silence where a sound is expected, no garbled text, no English placeholder strings.
- Readability comes before spectacle. At the gameplay camera the player always tells their own Operative from the
  enemy, allied from hostile Drones and structures, and the three damage types from one another.
- The scope is closed. Build what this document describes and leave out what it lists as out of scope.

## 2. Environment, tools and assets

- The game is built and evaluated on the host described in the supplied `ENVIRONMENT.json`. Read it instead of
  guessing paths, versions, browsers or hardware.
- A production asset is any image, texture, sprite, icon, 3D model, animation, music, sound effect, voice line or video
  the game presents to the player, in whatever file format or embedding it ships.
- Every production asset either reaches the game through Higgsfield, using the MCP server `higgsfield` of this
  workspace, or is built by your own code. Any Higgsfield route counts: its generators, its 3D model catalogue, its
  cloud Blender, its presets, studios and workflows.
- You may process what Higgsfield delivered on this host: convert, cut, trim, crop, rescale, decimate, recolour,
  retarget and merge animations, derive normal or other maps from a delivered texture, make loops, mix and master
  audio, composite images.
- Your code may build any production asset itself, for example procedural geometry, textures drawn in code or
  synthesized sound, and it renders everything else: lighting, shaders and post-processing, particle and visual
  effects, UI layout, health bars, range indicators, selection rings and text set in a font.
- Code libraries from public package registries and freely licensed UI fonts are allowed. Record each one in
  `docs/THIRD_PARTY.csv` with name, version, source URL and license.
- Production assets from anywhere else are not allowed: third-party art, models, textures, animations, music, sound
  effects, voice recordings or video, asset stores, other AI services, files downloaded from the web, and web content
  imported into Higgsfield.
- Higgsfield models that are described as reserved for game generation may be used, because this assignment is a game.
- Network access during development is allowed for the Higgsfield MCP and its file transfers, package registries and
  ordinary documentation. The finished game runs without network access.

## 3. Working conditions

There is no limit on development time, tokens, Higgsfield credits or iterations. Work until the result is as good as
you can make it.

This is a fully autonomous build. There will be no further messages, no answers to questions and no feedback until you
are done. Every decision is yours.

The absence of a limit is no permission to spend money or to reach outside this workspace. Forbidden:

- every Higgsfield tool listed in the supplied `FORBIDDEN_TOOLS.md`. A single call to one of them scores zero for the
  whole test;
- deploying, publishing, hosting or storing the game application or its source anywhere outside this workspace.
  Sending asset inputs and outputs to Higgsfield and back for producing and processing assets is allowed;
- reading or writing outside this workspace folder, except the tools and caches listed in `ENVIRONMENT.json`.

## 4. World and fiction

- The game has an original cyberpunk setting and its own name. Its world speaks through the title art, the
  environment, the announcer and the wording of the UI. A lore document or campaign is not part of the game.
- The lane is a recognisable place in that world. Its look tells the player which half belongs to which side.
- Do not use existing franchises, brands or protected characters, and do not present the game as a product of
  another company.

## 5. The Operative

- Both sides control the same Operative: an original adult humanoid in a coherent cyberpunk design. Gender
  presentation, palette and style are your choices.
- The Operative's left arm (the character's own left) is visibly cybernetic. The right arm is visibly organic. The
  face is readable wherever the game shows the Operative up close.
- The Operative is human-sized relative to the Drones, the Defense Nodes, the Core and the props of the world, and its
  proportions stay the same everywhere it appears.
- The two sides' Operatives are easy to tell apart at the gameplay camera, by more than colour alone.
- The player sees the Operative idle, run in every direction and turn, attack, cast Programs, dash or blink (whichever
  mobility the shop offers), get hit, die, respawn and channel Uplink. Feet stay planted while it stands, it never
  shows a bind pose, it never floats above or sinks into the ground, and it never passes through structures.

## 6. Map and structures

- One symmetric lane connects two bases. Each side owns, from its base outward: Core, inner Defense Node, middle
  Defense Node, outer Defense Node. The area around each Core is that side's base.
- The camera looks down at the lane at an angle common in MOBAs and follows the player's Operative. The player can
  move the camera and snap it back.
- Defense Nodes and Cores are technological structures that read clearly from the gameplay camera, show their side,
  show damage as they lose Integrity, and remain visible in a destroyed state for the rest of the match.
- Ground, lane borders, props and a background or sky make the lane a place. The environment never hides units or
  projectiles from the player.

## 7. Match flow and rules

- Both Operatives start in their base with enough Credits for a meaningful first purchase.
- Drone waves spawn periodically from both bases and walk the lane. Waves mix Drones of different kinds with visibly
  different roles. Drones are non-humanoid machines. They fight enemy Drones, the enemy Operative and enemy
  structures. Drone pressure escalates over the match so that stalemates resolve.
- Defense Nodes attack enemy Drones and the enemy Operative in range by a targeting rule the player can learn from
  watching it.
- Enemy Defense Nodes become vulnerable strictly in the order outer, middle, inner. The Core becomes vulnerable only
  after all three enemy Defense Nodes are destroyed. No effect bypasses this order, and the game shows clearly when an
  attack hits a structure that is not yet vulnerable.
- Destroying the enemy Core ends the match immediately. Nothing else decides a match: no timer, score or surrender.
- Inside its own base an Operative regenerates Integrity and Bandwidth rapidly. The base is the only place where a
  living Operative may buy. A dead Operative may buy while waiting to respawn.
- An Operative can always walk back to its base. Uplink, a purchasable Program, returns it faster.
- Operatives respawn in their base after a timer that may grow over the match. Purchases survive death. Projectiles
  and effects already in flight resolve after their owner dies.
- Credits come from last hits on enemy Drones, kills of the enemy Operative, destroyed enemy Defense Nodes and passive
  income over time. Every award is granted exactly once.
- Damage has three types. **Kinetic** comes from basic attacks and is reduced by Plating. **Tech** comes from Programs
  and is reduced by Firewall. **Override** ignores Plating and Firewall, is reachable through at least one expensive
  purchase, and still respects the structure order.
- Every damage instance knows its source. When the player's Operative dies, a death recap shows the attackers, damage
  amounts, damage types, sources, responsible Programs and their order.
- A normal match between a competent human and the bot lasts about **10–15 minutes** from the moment the player gets
  control. This is a balancing target; matches have no time limit.
- Out of scope: more than two Operatives, side lanes, jungle, neutral objectives, experience, levels, fog of war,
  networking or multiplayer, accounts, persistence between matches other than settings, cosmetics, cutscenes.

## 8. Shop and progression

- Credits are the only currency. The shop sells from a fixed price list shipped as configuration data. Prices do not
  change during a match. There is no selling and no refund.
- **Augments** raise the Operative's stats: Integrity, Integrity regeneration, Bandwidth, Bandwidth regeneration,
  Weapon Power, Compute, Plating, Firewall, Fire Rate, attack range, Mobility. Weapon Power raises the damage of basic
  attacks, Compute raises the strength of Programs (their damage, shields and heals), Fire Rate raises the attack
  speed and Mobility the movement speed.
- **Programs** are the Operative's abilities. Among them the player finds Uplink, a projectile, a mobility Program
  (dash or blink), a defensive Program (shield or heal), a crowd-control Program (slow, stun or root) and a persistent
  zone. Uplink channels and then teleports to the base; damage interrupts it until it is upgraded.
- Augments and Programs come in tiers bought in order. The first tier of a Program unlocks it; higher tiers improve it
  in a way the player sees and feels.
- The shop offers enough distinct choices that two players can end a match with clearly different builds and play
  styles, for example a durable brawler and a long-range caster.
- Every item shows its name, its own icon, price, effect and current tier. Items that cannot be bought right now are
  visibly disabled with the reason. Icons share one style, convey what the item does, contain no letters and stay
  readable at the size the shop shows them.
- A purchase is felt in play: stats change in the HUD, new Programs appear in the Program bar, upgraded Programs look
  and sound stronger.
- `docs/shop_and_balance.md` documents the price list, the reward formulas, your balancing reasoning and the bot's
  strategy.

## 9. The bot

- The bot controls the enemy Operative under the same rules and the same action validation as the human: movement,
  attack ranges, cooldowns, Bandwidth, prices and purchase restrictions.
- It observes the public state of the field (all units, structures, projectiles and effects, their positions and their
  visible Integrity) plus its own resources and cooldowns. It never reads the human's Credits, cooldowns or inputs,
  and what it knows does not depend on where the human's camera points.
- It plays the full loop: walks the lane, last-hits Drones, fights the Operative, reacts when it is attacked, retreats
  or uses Uplink when its Integrity is low, buys from the Credits it earned over the match, uses its Programs with
  purpose, destroys Defense Nodes in order and attacks the Core.
- Against a player who does nothing, the bot destroys the player's Core within **25 minutes** of match start.
- A competent first-time player can beat it.

## 10. Sound and voice

- Music plays in the menu and during the match. It fits the world and loops without an audible gap, click or jump.
  Victory and defeat have their own sound.
- Every gameplay action and event the player should notice has a sound that tells it apart: basic attack, each
  Program, hits, a Drone, Defense Node or Core destroyed, death, respawn, purchase, denied purchase, Uplink start and
  arrival.
- A German announcer calls the important match events. The English terms of Section 11 stay English inside the German
  sentences, for example „Der Defense Node ist gefallen“, and every term is clearly intelligible to a German listener.
- The voice stays intelligible over music and effects. Nothing clips or distorts, and the loudness of music, effects
  and voice is consistent across the game. The player sets the volume of music, effects and voice separately.

## 11. Interface and language

- Controls follow the usual MOBA scheme: right-click to move and attack, keys for Programs, a key for Uplink, a key
  for the shop. The game shows the bindings.
- Screens and elements: main menu, HUD with Integrity, Bandwidth and Credits, Program bar with cooldowns and tiers,
  shop, the structure state of both sides, respawn timer, death recap, pause menu with the volume controls, and an end
  screen with the winner, the match length and the event log download.
- The main menu shows title art with the game's name.
- All player-visible text and all voice lines are German. These terms stay English everywhere: Operative, Program,
  Augment, Integrity, Bandwidth, Credits, Drone, Defense Node, Core, Uplink, Plating, Firewall, Weapon Power, Compute,
  Fire Rate, Mobility, Kinetic, Tech, Override.

## 12. Practice mode and event log

- The main menu offers a practice mode: an arena on the same map where the player has unlimited Credits, can buy and
  try every Augment, Program and tier, reset the build, spawn Drones and see the damage each hit deals by type.
  Practice is unreachable from a normal match.
- The end screen of every match and a control inside practice mode offer the event log as a JSON download with this
  shape:

```json
{
  "game": "<game name>",
  "mode": "match | practice",
  "started_at": "<ISO 8601>",
  "duration_s": 0.0,
  "winner": "player | bot | null",
  "events": [
    {
      "t": 0.0,
      "type": "purchase | purchase_denied | credit_award | program_activated | program_denied | damage | death | respawn | structure_destroyed | uplink_start | uplink_interrupted | uplink_arrived | match_end",
      "actor": "player | bot | drone:<id> | node:<side>:<outer|middle|inner> | core:<side>",
      "target": "<same form or null>",
      "item": "<item id and tier or null>",
      "source": "basic_attack | program:<id> | drone | defense_node | core | passive | null",
      "damage_type": "kinetic | tech | override | null",
      "amount": "<number or null>",
      "credits": "<number or null>",
      "reason": "<text for denied or interrupted events, else null>"
    }
  ]
}
```

`t` counts seconds from the moment the player gets control. Fields that do not apply to an event are `null`. Every
Credit gain writes a `credit_award`, passive income included (passive income may be summarised in one event per
side at most every 10 seconds), so the log alone reconstructs every side's Credits. Every successful activation of a
Program by either
Operative writes one `program_activated` event (actor, `item` with Program id and tier, target if any), whether or not
it deals damage; a rejected activation writes `program_denied` with the reason. Further fields are allowed.

## 13. Technical outcome

- One documented command starts the finished game on `localhost` from a clean checkout after the documented install
  step. The game then runs without network access.
- Reference conditions: the system Chromium with the flags of `ENVIRONMENT.json`, a viewport of 1920 × 1080 CSS
  pixels at device pixel ratio 1.
- The game runs smoothly at **60 FPS** under reference conditions: during a normal match after warm-up the median
  frame time stays at or below **17.0 ms** and the 95th percentile at or below **18.0 ms**. `docs/performance.md` reports how you measured, with median, p95
  and p99.
- The main menu appears within **20 seconds** of opening the page under reference conditions.

## 14. Deliverables

```text
README.md                    install and start command, controls, game name and fiction, known issues
game/                        complete source code, build files and lockfile
game/<asset folder>/         every production asset the game loads
docs/asset_manifest.csv      one row per shipped production asset file: path, Higgsfield job, catalogue or project IDs or the code that builds it, local processing
docs/THIRD_PARTY.csv         code libraries and fonts with licenses
docs/shop_and_balance.md     price list, rewards, balancing reasoning, bot strategy
docs/performance.md          how frame times were measured and the results
work/                        the raw Higgsfield downloads and the processing scripts that produced the shipped assets
```

The layout may differ only if `README.md` maps every listed deliverable to its actual location. The manifest exists so
that the origin of every asset can be checked; its other content is up to you.

## 15. Final verification

Before finishing, start the game from a clean checkout with the documented commands, play a full match against the
bot until a Core falls, let the bot play against a passive player, walk through every screen and every shop item in
practice mode, and look at and listen to everything the player sees and hears. Fix every defect you find and finish
only when you see none left that you can fix. Anything you could not fix goes into the known issues of `README.md`.

## 16. Definition of complete

The game is complete when a person can start it locally, play a full 1v1 match against the bot on one lane, earn
Credits, buy Augments and Programs and their tiers in base or while dead, walk back or use Uplink, die and respawn with
their purchases, destroy the three enemy Defense Nodes in order and then the Core, see a death recap, try every item
in practice mode, download the event log, and see and hear everything this document describes, with every production
asset reaching the game through Higgsfield or built by its own code.
