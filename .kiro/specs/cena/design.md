# Technical Design — Stage Frankenstein

## Delivery Format

A single `index.html` file (~3 500–5 000 lines). No `import`, no `fetch`, no CDN references. All JS, CSS, and canvas graphics are inline. A companion `test.cjs` is the only other required file. An optional `pack.cjs` regenerates `index.html` from source fragments (not required for offline use).

---

## Module Architecture (all IIFE blocks inside one `<script>` tag)

```
Clock           – shared timing source (AudioContext.currentTime anchored)
ShotParser      – pure function: text → Shot[], throws ParseError[]
Storyboard      – ordered Shot[] + drag-reorder
Timeline        – Canvas ruler + 4-row track area + draggable playhead
Transport       – Play/Pause/BPM/Metronome/action buttons
Stage           – Canvas 2D composite renderer
  └ BaseLayer   – procedural night-stage background (star, lamp, shadows, ribbon)
  └ TrackV1     – keyframe-interpolated sprite layer 1
  └ TrackV2     – keyframe-interpolated sprite layer 2
  └ OverlayLayer– free-draw strokes
AudioEngine     – Web Audio graph (kick/rim/hat synth + metronome)
StepSequencer   – 16-step grid per instrument (kick, rim, hat)
ProjectStore    – serialize / deserialize + JSON schema validation
CSVExport       – Shot[] → CSV string + download
ErrorBus        – global recoverable-error display
```

---

## Clock

- Owns `AudioContext`. Created on first user gesture.
- State: `startAudioTime` (AudioContext timestamp when play began), `startWallPos` (project-time offset at that moment), `playing` boolean.
- `now()` → `playing ? audioCtx.currentTime - startAudioTime + startWallPos : startWallPos`
- `seek(t)` → sets `startWallPos = t`; if playing, restarts audio scheduling from `t`.
- `setBPM(bpm)` → updates beat interval; if playing, reschedules next step.
- Drift guard: each `requestAnimationFrame` tick compares clock to expected; corrects `startWallPos` if drift > 50 ms.

---

## ShotParser

Pure function, no side-effects:
```
parseShots(text: string): { shots: Shot[], errors: ParseError[] }
```
- Splits on newlines, trims, skips blank lines.
- Each line must have exactly 2 `|` separators → 3 fields.
- Field 2 must parse as a finite positive number.
- Returns all valid shots plus all errors; partial success is allowed.
- Cumulative `start` boundaries computed in one pass after parsing.

---

## Stage Renderer

Runs inside `requestAnimationFrame`. Each frame:
1. Clear canvas.
2. Draw `BaseLayer` — procedural scene driven by `clock.now()` (lamp flicker, ribbon drift, shadow sway).
3. For each Visual Track: interpolate position/scale between bracketing Keyframes; draw sprite.
4. Draw Overlay strokes.

Keyframe interpolation: linear between `[t0,t1]`; clamp before first / after last.

Procedural graphics for "The Star That Learned to Dance":
- Background: `#0d0d14` rectangle.
- Floor: a thin `#1a1a2e` strip.
- Hanging lamp: circle + glow, flicker amplitude driven by `sin(t*7.3)`.
- Star sprite (Track_V1): 5-pointed polygon, white/gold, rotation keyframed; during shot 4 spins 3 × 2π.
- Blue ribbon (Track_V2): cubic bezier with animated control points, blue/cyan tint.
- Two shadows: dark ellipses whose x-offset oscillates slightly.

---

## AudioEngine

Nodes:
- `masterGain` → `destination`
- `kickGain`, `rimGain`, `hatGain`, `metroGain` → `masterGain`
- `trackA1Gain`, `trackA2Gain` → `masterGain` (mute toggles set gain to 0/1)

Synth recipes (all synthesized, no samples):
- **Kick**: OscillatorNode (sine) frequency envelope 150 Hz → 40 Hz over 0.25 s + GainNode envelope.
- **Rim**: BufferSourceNode of short noise burst filtered through BiquadFilter (bandpass ~1 kHz) + decay.
- **Hat**: BufferSourceNode of short noise burst filtered through BiquadFilter (highpass ~8 kHz) + fast decay.
- **Metro**: OscillatorNode (triangle) 880 Hz, 15 ms decay.

Step scheduling: lookahead scheduler pattern (25 ms lookahead, 100 ms interval). Fires all steps whose audioTime falls within `[now, now+lookahead)`.

---

## Step Sequencer

16 columns × 3 rows (kick, rim, hat). Each cell is a `<button>` toggled active/inactive. Active cells stored as `Set<number>` per instrument. The scheduler reads these sets and schedules sounds.

Beat count is derived from total scene duration and BPM:  `beats = Math.ceil(totalDuration * BPM / 60)`. Minimum 4 beats displayed.

---

## Timeline Canvas

Height: 160 px. Rows from top:
1. Shot segments ruler (40 px) — coloured segments, text labels.
2. Track_V1 row (25 px) — keyframe diamonds.
3. Track_V2 row (25 px).
4. Track_A1 row (25 px) — step active indicators.
5. Track_A2 row (25 px).
6. Beat ruler (20 px) — tick marks at beat boundaries.

Playhead: red vertical line drawn last. Drag via `pointerdown` → `pointermove` on canvas. Time range = total shot duration, minimum 20 s. Pixels-per-second = `canvas.width / totalDuration`.

---

## Project JSON Schema

```json
{
  "version": 1,
  "bpm": 96,
  "sceneText": "...",
  "shots": [...],
  "keyframes": {
    "v1": [{ "t": 0, "x": 0.5, "y": 0.5, "scale": 1 }, ...],
    "v2": [{ "t": 0, "x": 0.3, "y": 0.6, "scale": 1 }, ...]
  },
  "overlayStrokes": [[{ "x": 10, "y": 20 }, ...]],
  "stepPattern": {
    "kick": [0, 4, 8, 12],
    "rim":  [4, 12],
    "hat":  [0,2,4,6,8,10,12,14]
  },
  "trackMutes": { "a1": false, "a2": false }
}
```

Validation checks: `version === 1`, `bpm` in `[20, 300]`, arrays present, keyframe values finite and in range, stepPattern indices in `[0,15]`.

---

## CSV Export

```
index,type,start,duration,text
0,WIDE,0.0,5.0,"A paper star in a dark rehearsal room"
```

Fields with commas or newlines are quoted. Download via `URL.createObjectURL(new Blob(...))` + synthetic `<a>` click.

---

## Tests (`test.cjs`)

Uses `node:test` + `node:assert/strict`. All logic under test is embedded in the test file or `require`d from a thin extracted module. Covers:

1. `parseShots` with 3 valid lines → 3 shots, correct cumulative starts.
2. `parseShots` with invalid duration → error, valid lines still returned.
3. `parseShots` with missing delimiter → error on that line.
4. `parseShots` with empty string → empty arrays.
5. BPM-to-beat-interval: `60 / bpm`.
6. Timeline range: sum of shot durations.
7. `validateProject` with missing `version` field → error.
8. `validateProject` with `bpm` out of range → error.
9. `validateProject` with valid minimal document → passes.
10. `csvRow` quoting for fields containing commas.

---

## Gaps and Intentional Omissions

- **Clip input on two visual lanes**: the UI accepts a local file via `<input type="file">` and renders it in a `<video>` element scrubbed via `video.currentTime`; asset reference is session-only (stated in UI per Req 6.9). Not persisted in project JSON.
- **Storyboard drag-reorder**: implemented via `dragstart`/`dragover`/`drop` on card divs. No third-party lib.
- **Audio drift over 60 s**: Web Audio lookahead scheduler keeps drift well under 50 ms in practice; `rAF` drift guard provides secondary correction.
- **Safari compatibility**: Web Audio and Canvas 2D are supported in Safari ≥ 15.4; no polyfills needed for the target feature set.

## Kiro round 4 addendum

- Pure logic added to Section 1 of `index.html`: `validateNotes`, `normalizeNotes`, `noteCursor`, `normalizeTakes`, `closeGesture`, `easeSplitPoints`. Tests extract them from the HTML.
- Notes are scheduled by `Scheduler.scheduleNotes` with a forward cursor, so seek and loop do not double trigger.
- `between.html` is generated by `examples/build_between.cjs`: the template plus engine functions copied between `BETWEEN_ENGINE_BEGIN` and `BETWEEN_ENGINE_END`. The simulation block is deterministic, uses a fixed 1/60 step, and has no random source. Replay feeds logged touches to the same step function.
- Programmed material (rules, clocks, scales, the Dog piece) is separate from human performance (touches, recorded notes, replays).

## Kiro round 5 addendum (Atelier and Confluence)

- Layout: palette as CSS variables, no gradients or shadows. Wide: library rail, stage over timeline, inspector. Narrow (900 px or portrait): library and inspector are bottom sheets, one open at a time.
- Timeline: view model `{pxPerSec, scrollSec}` with Fit. Hit testing (`tlHit`) is a pure function. Edits recompute from the gesture start and record one history entry on release. Undo snapshots also hold shots and `seam`; BPM, look, transitions and media stay outside history.
- Replace flow: `replaceProject` validates, asks if `needsReplaceConfirm(dirty, hasContent)`, then `loadProjectObject`. The dirty flag is set by history pushes and recorded notes, and cleared on reset, Open, replace and Save.
- Notes: `dur` flows from the recorder to the scheduler and voice (sustain, then a 0.12 s release). The exported player plays notes with its own sawtooth voice.
- The Seam: one engine in `index.html` SECTION 1 (`SEAM_ENGINE_BEGIN/END`) and one drawing block (`SEAM_DRAW_BEGIN/END`), copied into `between.html` by `build_between.cjs`. A performance stores the touch log and rules, and replays by running a fresh room at 1/60 s steps inside its window `[t0, t0 + dur]`. Replay rooms are rebuilt silently on seek, Play, edit or undo. Voices go through one Seam bus into the master on the single AudioContext.
- Event recording, rule replay and audio recording are separate. Audio recording does not exist.
- Portability: `examples/textio.cjs` normalises line endings for reads and writes. `.gitattributes` fixes LF.
- Tools: `tools/stage-inspector.cjs` and `tools/stage-inspector-mcp.cjs` extract `validateProject` from SECTION 1 and only read. The Open Seam data design (source tags, envelope, verbs) is documented in README only, not implemented.
