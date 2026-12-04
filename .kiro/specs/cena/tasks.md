# Tasks — Stage Frankenstein

All tasks target the workspace root. The only deliverables are `index.html`, `test.cjs`, and `README.md`.

## T1 — Core logic module (embedded in index.html and mirrored in test.cjs)
- [ ] ShotParser: `parseShots(text)` → `{ shots, errors }`
- [ ] Cumulative boundary computation
- [ ] BPM utilities: `beatInterval(bpm)`, `beatsInDuration(dur, bpm)`
- [ ] Project JSON validator: `validateProject(obj)` → `{ ok, errors }`
- [ ] CSV builder: `buildCSV(shots)` → string

## T2 — Clock
- [ ] `Clock` class with `now()`, `play()`, `pause()`, `seek(t)`, `setBPM(bpm)`, `onTick(cb)` callback loop
- [ ] AudioContext lifecycle (create on gesture, suspend/resume)
- [ ] Drift correction in rAF loop

## T3 — AudioEngine + StepSequencer
- [ ] Synth functions: `playKick`, `playRim`, `playHat`, `playMetro`
- [ ] Lookahead scheduler tied to Clock
- [ ] Step grid state (kick/rim/hat, 16 steps)
- [ ] Track A1/A2 gain nodes + mute
- [ ] Metronome toggle

## T4 — Stage Canvas Renderer
- [ ] `drawBase(ctx, t)` — background, lamp, shadows, ribbon
- [ ] Star sprite at interpolated position/rotation
- [ ] TrackV1 / TrackV2 keyframe interpolation + draw
- [ ] Overlay stroke recording and rendering
- [ ] rAF loop calling all layers

## T5 — Timeline Canvas
- [ ] Shot-segment ruler row
- [ ] Four track rows (V1, V2, A1, A2)
- [ ] Beat tick ruler
- [ ] Playhead draw + drag seek
- [ ] Redraw on BPM change, shot list change, clock tick

## T6 — Storyboard UI
- [ ] Shot card render (type, duration, text)
- [ ] Drag-reorder with dragstart/dragover/drop
- [ ] Update Timeline on reorder

## T7 — Scene Editor UI
- [ ] `<textarea>` for scene text
- [ ] "Build storyboard" button → parseShots → update Storyboard + Timeline
- [ ] "Load demo" button → set demo scene text + BPM 96 → parse

## T8 — Transport UI
- [ ] Play / Pause buttons with ARIA labels
- [ ] Timeline position range input (seek)
- [ ] BPM numeric input
- [ ] Metronome toggle
- [ ] Save project / Open project / Export timing CSV buttons

## T9 — Keyframe Editor UI
- [ ] Table rows for V1 and V2 keyframes (t, x, y, scale inputs)
- [ ] Add/remove keyframe row
- [ ] Live update stage on edit

## T10 — Project Save / Open
- [ ] Serialize all state to JSON
- [ ] Download via Blob URL
- [ ] File input → read → validateProject → restore state

## T11 — Error Bus
- [ ] `showError(msg)` appends dismissible error card
- [ ] Errors do not block stage or transport

## T12 — Visual Polish
- [ ] Dark theme, amber accents CSS
- [ ] Responsive layout (min-width 320 px)
- [ ] Consistent control styling

## T13 — Deterministic Node Tests (`test.cjs`)
- [ ] 10 test cases per design
- [ ] `node --test test.cjs` runs green with observable output

## T14 — README
- [ ] Open offline instructions
- [ ] Node test command
- [ ] Usability walkthrough
- [ ] Media asset session-only note

## Kiro round 4 addendum

- [x] Note recorder, validation, undo, Save/Open (Node tests pass; browser unverified)
- [x] Adaptive take split, 0.2 percent bound (Node tests pass)
- [x] Take normalisation on load (Node tests pass)
- [x] Interrupted gesture closing (pure helper tested; real pointer behaviour unverified)
- [x] The Seam, `between.html` and `build_between.cjs` (Node tests pass; rendering, touch and sound unverified)
- [x] Manual test path `MANUAL_TEST_ROUND4.md`
- [ ] Browser, audio, iPad and Safari checks (not done)
- [ ] Notes in the exported player (not done)
- [ ] Undo for BPM, look, transitions, media (not done)

## Kiro round 5 addendum

- [x] LF/CRLF portability (Node tests pass, Linux CRLF simulation)
- [x] Atelier layout and one timeline contract (fake-DOM and pure tests pass; rendering and touch unverified)
- [x] Load demo piece vs Rebuild storyboard, unsaved-work dialog (logic tests pass; dialog unverified)
- [x] Held note length in the studio and in the exported player (tests pass; sound unverified)
- [x] Stage tool exclusivity
- [x] The Seam as an instrument: Rec, lane, replay, save/open (engine harness tests pass; sound, Fullscreen and touch unverified)
- [x] Stage Inspector CLI and MCP server (Node tests pass; no MCP client run)
- [x] Manual test path `MANUAL_TEST_ROUND5.md`
- [x] 277 tests pass
- [ ] Browser, audio, iPad, Safari and real Windows checks (not done)
- [ ] Open Seam and Mutate (data design only)
- [ ] The Seam in the exported player (not done)
- [ ] Undo for BPM, look, transitions, media (not done)

## Round 6 addendum: the Living Theatre (branch `feature/stage-theatre`, base `b8a292d`)

Commits: `e353e8b`, `567aa39`, `684374d`, plus the docs commit.

- [x] Theatre data model: layers, actors, defs, instance vs independent copy, cycle and depth 4 limits, `migrateTheatre` (Node tests pass)
- [x] Stage Inspector counts and counterproofs for theatre
- [x] Theatre UI: compact bar, Backstage, layers, quick edit, open inside, full screen (fake DOM tests only)
- [x] Actors drawn on the stage, tap and drag (fake DOM tests only)
- [x] Manual test path `MANUAL_TEST_ROUND6.md`
- [x] 387 tests pass across the nine test files
- [ ] Browser, audio, iPad, Safari and Windows checks (not done)
- [ ] Speed control, vertical drag between layers, hide and lock chips on timeline labels (not done)
- [ ] Internal actor timelines beyond loop mapping, separate stores for media, drawing and sound (not reached)
- [ ] Sound Centrifuge, sound workshop evolution (not reached)
- [ ] Audio and video export (not implemented or verified; no ffmpeg)
- [ ] Stagehand, non-AI contextual help from Stage Inspector analysis (not built)
- [ ] Qualification of the Inspector MCP with a real client (not done)

## Round 7 addendum: less interface, more stage (branch `feature/stage-workspaces`, base `7fcdf12`)

Commits are marked `(Kiro)`. Base verified by Riana: 395 tests on Windows.

- [x] Workspaces, floating windows, three levels, collapsible timeline (Node tests, fake DOM)
- [x] Global Stop sound, honest controls, compact quick edit, one-row top bar
- [x] Read-only bench probe `window.__stageProbe`
- [x] `test.workspaces.cjs`: move and trim, Preview, workspace switching, floating windows, Select scoping, each with a naive counterexample
- [x] `MANUAL_TEST_ROUND7.md`, `review/round7/README.md`
- [x] 444 tests pass across the nine test files
- [x] Headless Chromium measurements by the architect: `review/round7/RESULTS.md`
- [ ] Audible output, real touch, Safari, iPad (not done)
- [ ] Sound Centrifuge, internal timelines, `materials`, audiovisual export, Stagehand (not implemented in Round 7)
- [ ] MCP qualification with a real client (only a stdio spawn test was run)

