# Contributing

intergr8 is a static site. There is nothing to install, compile or bundle — the files in `instrument/dist/` are the program.

## Run it

```bash
cd instrument/dist
npx serve .          # or any static server, e.g. python3 -m http.server 8000
```

Open the URL the server prints and press **▶**. AudioWorklet needs a secure context, so `localhost` or HTTPS only — `file://` will load the interface but never start audio.

Recommended browsers for development are Chrome or Edge: they have Web MIDI and the best DevTools audio tooling.

## Test before you commit

```bash
cd instrument
node check-bass.cjs
node check-patches.cjs
node check-audio.cjs
node check.cjs
```

All four must print `PASS` and exit 0. They use only Node built-ins (`node:assert/strict`, `vm`, `fs`) and were last run on Node 22; no packages are involved.

If you change DSP in `bass-core.js`, extend `check-bass.cjs` rather than testing by ear only: assert on bounds, silence, pitch or a measurable difference between two renders. If you change patch state, saving or loading, extend `check-patches.cjs`, which drives the real `controls.js`, `app.js`, and `patch-ui.js` in a `vm` sandbox with a stub DOM.

Manual checks that the harnesses cannot cover: click through all ten sound modules (Routes needs Advanced), play with the computer keyboard and (if available) hardware MIDI, capture a phrase, export the WAV, save and reload a patch, and confirm the browser console stays clean.

## House style

- **No build step, no dependencies, no frameworks.** Plain ES2020 in classic `<script>` tags. Do not add npm packages, TypeScript, JSX or bundler config.
- **Keep `bass-core.js` browser-free.** No `document`, `window`, `AudioContext` or callbacks. That constraint is what lets Node load the same code the worklet runs.
- **Icons first, words in the strip.** Controls carry an icon and no visible label. Each one needs an entry in the `guide` table in `dist/controls.js`: a name, one plain sentence, a colour group, and a 24 by 24 icon path. The strip at the bottom shows it.
- **Colour carries meaning.** Coral is the low end, yellow the upper voice, mint anything that moves another control, and white everything else. Do not use them for decoration.
- **Draw what a setting does.** If a module changes a shape, show that shape in `dist/drawings.js` or `dist/scenes.js`, and let `dist/light.js` do the glow.
- **Preserve accessibility.** Build controls with `dial`, `chooser`, `toggle`, and `action` from `dist/controls.js`. They keep a real input, an `aria-label`, and the right role under the drawn face.
- **Never let a non-finite value reach the output.** Recursive filters, feedback and grain readers all guard with `Number.isFinite` and clamp; keep that pattern.
- **Do not re-run the legacy `*.cjs` migration scripts.** They performed one-off string replacements on `dist/index.html` and `dist/app.js` and some are not idempotent. Edit `dist/` directly. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for what each one did.
- **Match the existing formatting.** The code is dense and semicolon-heavy by design; two-space indentation, `const`/`let`, arrow functions, no trailing-comma churn.

## Adding a bass parameter

1. Add the default to `defaults()` in `dist/bass-core.js`.
2. Use it in `modulation()` (control rate, for coefficients) or `sample()` (per sample, for audible results).
3. Add a range spec entry to `rangeSpec` in `dist/bass-ui.js` — `[label, min, max, step, unit]` — then add its `guide` entry in `dist/controls.js` and list the key in the right `bassPage` call.
4. Make sure the value survives `syncAudio()`'s patch serialisation; it serialises the whole `state.bass`, so new keys are included automatically. Backup files are validated in `dist/patch-file.js`: a key with a `rangeSpec` entry needs nothing more, but a new select or other unranged number must be added to `patchChoices` or `patchLimits` there.
5. Add an assertion to `check-bass.cjs` if the parameter changes measurable output.

## Adding a generator type

1. Add the name to `types` and `definitions` in `dist/app.js`, plus its defaults.
2. Handle the type in `modulation()` in `dist/bass-core.js` and in the legacy `tick()` visualiser in `dist/app.js`.
3. Add a `type:<name>` entry to the `guide` table in `dist/controls.js`, and a `param:<name>` entry for each new parameter.
4. Provide destinations for it in `renderRoutes()` inside `dist/bass-ui.js` (it derives targets from `definitions`).

## Debugging notes

- Worklet errors appear in the page console prefixed with the module URL; a thrown error inside `process()` silences audio permanently until reload.
- If audio starts but the meters stay flat, check that the analysers are connected to output 0 and that `ensureAudio()` completed `addModule`.
- The `status` message from the worklet is the fastest way to see whether the sequencer, gate and cutoff are advancing.
- Patches live in `localStorage` under `blackbox-patch` (working state) and `motherbox-library` (saved patches). Clear them to reset to factory defaults.

## Submitting changes

Small, focused commits are preferred. Include what changed and why, and mention which checks you ran (`node check-bass.cjs`, manual browser checks, and which browser). If you touched audio DSP, note whether you listened to the result through speakers or headphones — subjective verification is useful information, not a formality.
