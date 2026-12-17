# MorphGame benchmark

Five models built a single-lane, 1v1 browser game from the same [specification](SPEC.md). Each game includes an AI opponent, a shop and a training mode. Compare the source to see how each model implemented the same rules.

**This is a source-only release.** The games require separate art, models, audio and fonts. Each file list gives the paths a local copy expects. No game media or download links are included.

| Model | Game | Implementation | Required files |
| --- | --- | --- | --- |
| [GPT-6.2 Astra](GPT-6.2-Astra/) | NULLLINIE | [Source](GPT-6.2-Astra/game/) | [File list](GPT-6.2-Astra/ASSETS.txt) |
| [GPT-6.2 Sol](GPT-6.2-Sol/) | NACHTLEITUNG | [Source](GPT-6.2-Sol/game/) | [File list](GPT-6.2-Sol/ASSETS.txt) |
| [Gemini 4 Neon](Gemini-4-Neon/) | SEKTOR NULL | [Source](Gemini-4-Neon/game/) | [File list](Gemini-4-Neon/ASSETS.txt) |
| [MiniMax M4](MiniMax-M4/) | NAHT | [Source](MiniMax-M4/game/) | [File list](MiniMax-M4/ASSETS.txt) |
| [GPT-6.3 Astra](GPT-6.3-Astra/) | NACHTSTROM | [Source](GPT-6.3-Astra/game/) | [File list](GPT-6.3-Astra/ASSETS.txt) |

MiniMax M4 used M3.1 Flash subagents in its run. The two GPT-6.2 variants ran separately.

## Benchmark inputs

The five runs share the [prompt](prompt.txt), [task](SPEC.md), [reference environment](ENVIRONMENT.json) and [tool restrictions](FORBIDDEN_TOOLS.md). These describe the original runs. The deliverables in the task include files that are excluded from this public edition.

## Run locally

Use Node.js 22, npm and a desktop browser with WebGL 2. Place your own compatible, licensed files under the selected folder using its file list. The checker reports missing or empty files. It does not download anything or validate the contents of replacement files.

For example, from the repository root, run the following for NACHTSTROM.

```sh
node check-assets.mjs GPT-6.3-Astra
cd GPT-6.3-Astra/game
npm ci
npm start
```

Open [localhost on port 4173](http://127.0.0.1:4173/). Each model folder has its own instructions and controls. SEKTOR NULL requires a build step. NAHT uses port 5173 by default.

## Credits and scope

The games are AI-generated benchmark submissions. Higgsfield was used in the original production workflow. This edition excludes raw generations, media, private evaluation material, account configuration and job records.

Each model folder contains a `docs/THIRD_PARTY.csv` listing the dependencies and licenses reported by the model. Third-party code retains its own license, including the [Three.js files bundled with NAHT](MiniMax-M4/game/vendor/three/LICENSE). No rights to the separately held game media are granted here.
