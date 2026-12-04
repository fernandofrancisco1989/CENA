# Requirements Document

## Introduction

D.O.G.S. Stage — Frankenstein is an original creative instrument for Kiroween 2026. It combines an animation stage, a beat sequencer, and a shot editor into a single offline HTML file. The instrument lets a user load or edit a fictitious scene, parse its lines into reorderable storyboard cards, place those cards on a shared timeline, animate canvas layers and play synthesized Web Audio on the same clock, then export or save the whole project. The default demo is "The Star That Learned to Dance" at 96 BPM. The interface uses a dark editing-room aesthetic: near-white type, matte visible stage, and restrained amber timing accents.

## Glossary

- **App**: The single-file offline instrument delivered as one HTML document.
- **Stage**: The canvas preview area that renders procedurally drawn scene graphics and overlay drawings.
- **Shot**: One parsed line from the Scene_Editor, carrying a shot type, duration, and display text.
- **Storyboard**: The ordered list of Shot cards derived from the Scene_Editor text.
- **Timeline**: The horizontal ruler and playhead area where all tracks and Shot boundaries are displayed.
- **Transport**: The playback control set — Play, Pause, seek, BPM, and metronome toggle.
- **Clock**: The shared timing source that drives the Transport, Timeline, Stage animation, and Audio_Engine simultaneously.
- **Scene_Editor**: The text area where the user types or edits scene lines in the format `SHOT_TYPE | DURATION | TEXT`.
- **Shot_Parser**: The module that converts Scene_Editor text into an ordered list of Shot objects.
- **Storyboard_Card**: A draggable UI card representing one Shot, showing shot type, duration, and text.
- **Visual_Track**: One of the two canvas-rendered animation layers shown in the Stage. The two tracks are Track_V1 and Track_V2.
- **Audio_Track**: One of the two audible synthesized tracks shown in the Timeline. The two tracks are Track_A1 and Track_A2.
- **Step_Sequencer**: The grid UI that programs rhythmic patterns for kick, rim, and hat sounds per beat.
- **Audio_Engine**: The Web Audio API graph that renders all synthesized sound with no mocked output.
- **Keyframe**: A time-stamped record of a position or scale value on a Visual_Track that the Stage interpolates during playback.
- **Overlay**: A user-drawn gesture or placed image rendered on top of the Stage canvas.
- **Project**: The complete serialized state of the App — scene text, storyboard, keyframes, overlays, step sequencer pattern, BPM, and timeline arrangement — stored as a validated JSON document.
- **Export**: The act of writing shot timing data as a CSV file.
- **BPM**: Beats per minute; the tempo that governs the Clock, the Step_Sequencer grid, and the metronome.
- **Metronome**: An audible click on every beat produced by the Audio_Engine.
- **Demo**: The built-in scene "The Star That Learned to Dance" at 96 BPM with four predefined Shots.

---

## Requirements

### Requirement 1: Offline Single-File Delivery

**User Story:** As a user, I want to open the instrument directly in Chromium or Safari without a server or build step, so that it works fully offline.

#### Acceptance Criteria

1. THE App SHALL be delivered as a single self-contained HTML file that uses no ES module `import` statements and no `fetch` calls.
2. THE App SHALL load and operate correctly when opened from a `file://` URL in Chromium and Safari without any external network requests.
3. THE App SHALL embed all scripts, styles, and canvas-drawn graphics inline; no external CDN, font, or asset reference SHALL appear in the file.
4. WHERE a local build command is provided, THE App SHALL produce the same single-file output that passes all requirements without altering offline behaviour.

---

### Requirement 2: Scene Editor and Shot Parser

**User Story:** As a user, I want to type or edit scene lines and see them parsed into storyboard cards, so that I can author a shot sequence without learning a separate tool.

#### Acceptance Criteria

1. THE Scene_Editor SHALL accept text lines in the format `SHOT_TYPE | DURATION_SECONDS | DISPLAY_TEXT`, one line per Shot.
2. WHEN the user activates "Build storyboard", THE Shot_Parser SHALL convert each valid line into a Shot object containing a shot type string, a positive numeric duration in seconds, and a display text string.
3. WHEN a line contains a non-positive or non-numeric duration, THEN THE Shot_Parser SHALL reject that line and surface a recoverable validation error identifying the line number and the invalid value, without discarding valid lines.
4. WHEN a line is missing the required `|` delimiters or has fewer than three fields, THEN THE Shot_Parser SHALL reject that line and surface a recoverable validation error identifying the line number.
5. THE App SHALL load the Demo scene with four Shots — WIDE 5.0 s, CLOSE 5.0 s, TRACKING 5.0 s, WIDE 5.0 s — and BPM 96 when the user activates "Load demo".
6. THE Shot_Parser SHALL produce a deterministic ordered list of Shot objects from any given valid input text, with cumulative start boundaries matching the sum of preceding durations.

---

### Requirement 3: Storyboard

**User Story:** As a user, I want to view and reorder parsed shots as cards, so that I can arrange the sequence before placing it on the timeline.

#### Acceptance Criteria

1. THE Storyboard SHALL display one Storyboard_Card per Shot, showing the shot type, duration, and display text.
2. WHEN the user drags a Storyboard_Card to a new position, THE Storyboard SHALL reorder the Shot list and update the Timeline to reflect the new cumulative boundaries.
3. THE Storyboard SHALL remain horizontally contained on viewports narrower than 400 CSS pixels; internal scrolling is permitted.

---

### Requirement 4: Timeline

**User Story:** As a user, I want to see all tracks and shot boundaries on a shared timeline, so that I can understand how audio and visual events relate in time.

#### Acceptance Criteria

1. THE Timeline SHALL display all Shots as labelled segments whose widths are proportional to their durations on a common horizontal time axis.
2. THE Timeline SHALL display Track_V1, Track_V2, Track_A1, and Track_A2 as labelled rows within the same time axis.
3. THE Timeline SHALL display a playhead that moves in real time during playback and that the user can drag to seek.
4. WHEN the user drags the Timeline playhead to a position, THE Clock SHALL seek to that time and Transport, Stage, and Audio_Engine SHALL reflect the new position.
5. THE Timeline SHALL scroll internally when its content width exceeds the viewport width, without causing the page body to scroll horizontally.
6. WHEN the BPM is changed, THE Timeline SHALL redraw beat markers at the new interval while keeping shot segment widths and positions unchanged.

---

### Requirement 5: Transport Controls

**User Story:** As a user, I want explicit play, pause, and seek controls with accessible labels, so that I can control playback reliably across interaction modes.

#### Acceptance Criteria

1. THE Transport SHALL provide a Play button labelled "Play", a Pause button labelled "Pause", and a range input labelled "Timeline position" that reflects and sets the Clock position.
2. WHEN the user activates Play, THE Clock SHALL start advancing and the Stage, Timeline, and Audio_Engine SHALL synchronise to it.
3. WHEN the user activates Pause, THE Clock SHALL stop and the Stage, Timeline, and Audio_Engine SHALL freeze at the current position.
4. WHEN playback reaches the final Shot boundary, THE Clock SHALL stop and the Transport SHALL reflect a paused state.
5. THE Transport SHALL provide a numeric input labelled "BPM" that changes the Clock's beat interval without interrupting the current playback position.
6. THE Transport SHALL provide a toggle labelled "Metronome" that enables or disables the audible metronome click on each beat.
7. WHEN the user changes BPM during playback, THE Clock SHALL continue from the current position using the new tempo immediately.
8. THE Transport SHALL provide buttons labelled "Load demo", "Build storyboard", "Save project", "Open project", and "Export timing CSV", each performing its stated action.
9. ALL Transport controls SHALL have ARIA labels matching their visible text labels and SHALL be operable by touch on mobile viewports.

---

### Requirement 6: Stage Preview and Visual Tracks

**User Story:** As a user, I want to see the scene animated on a canvas stage with two visual tracks, so that the visual content responds to timeline position and keyframes.

#### Acceptance Criteria

1. THE Stage SHALL render a procedurally drawn night-stage composition at all times, using Canvas 2D with no external image assets required.
2. THE Stage SHALL render Track_V1 and Track_V2 as two independent animation layers composited over the base composition.
3. WHEN the Clock advances, THE Stage SHALL interpolate each Visual_Track's position and scale between the nearest surrounding Keyframes and redraw the frame.
4. THE App SHALL provide at least two Keyframes per Visual_Track, each storing a time, an x position, a y position, and a scale factor.
5. WHEN the user edits a Keyframe's time, position, or scale, THE Stage SHALL reflect the updated interpolation during playback.
6. WHEN the Clock seeks to a time before the first Keyframe of a Visual_Track, THE Stage SHALL apply the first Keyframe's values without extrapolating.
7. WHEN the Clock seeks to a time after the last Keyframe of a Visual_Track, THE Stage SHALL apply the last Keyframe's values without extrapolating.
8. WHERE a user supplies a local image or video file, THE App SHALL accept it and display scrubbed content in the chosen Visual_Track lane, keeping all asset data local and not transmitting it.
9. WHEN a local media asset is loaded, THE App SHALL accurately state in the UI that the asset reference is session-only and will not survive a project save/reopen.

---

### Requirement 7: Overlay Drawing

**User Story:** As a user, I want to draw gestures or place images directly on the stage preview, so that I can annotate or embellish the scene composition.

#### Acceptance Criteria

1. THE Stage SHALL provide a drawing mode in which pointer or touch events record a stroke path and render it as a persistent Overlay on the canvas.
2. WHEN the user completes a stroke, THE Stage SHALL retain the stroke in the Overlay layer above the Visual_Track layers.
3. THE App SHALL save all Overlay strokes as part of the Project JSON.
4. WHEN a Project is reopened, THE Stage SHALL restore all saved Overlay strokes to the Overlay layer.

---

### Requirement 8: Audio Engine and Step Sequencer

**User Story:** As a user, I want to hear synthesized kick, rim, and hat sounds on a programmable step grid with mute controls, so that the instrument produces real rhythmic audio synchronized to the timeline.

#### Acceptance Criteria

1. THE Audio_Engine SHALL produce all sound using the Web Audio API with no mocked, pre-recorded, or externally loaded audio assets.
2. THE App SHALL present a Step_Sequencer grid for kick, rim, and hat sounds, with one cell per sixteenth-note step within a configurable number of beats.
3. WHEN the user toggles a step cell, THE Step_Sequencer SHALL mark that step active or inactive, and THE Audio_Engine SHALL play or silence the corresponding sound on that step during playback.
4. THE Audio_Engine SHALL synchronise all step events to the Clock so that beat timing matches the BPM setting within one audio-buffer period.
5. THE App SHALL provide Track_A1 and Track_A2 as two independently mutable audible tracks, each with a mute toggle labelled with the track name.
6. WHEN the user activates the mute toggle for a track, THE Audio_Engine SHALL silence that track's output without affecting other tracks.
7. THE App SHALL require a user gesture before the Audio_Engine initialises, displaying a visible prompt until the gesture occurs.
8. WHEN the Metronome is enabled and the Clock is running, THE Audio_Engine SHALL emit a synthesized click on every beat boundary.
9. THE Audio_Engine SHALL produce distinct synthesized sounds for kick, rim, and hat; none of the three sounds SHALL be silent or identical to another.

---

### Requirement 9: BPM and Timing Consistency

**User Story:** As a user, I want BPM changes, seeks, and restarts to leave the transport in a consistent state, so that the instrument behaves predictably during performance.

#### Acceptance Criteria

1. WHEN the user changes BPM, THE Clock SHALL recalculate all beat boundaries from the current playback position and THE Step_Sequencer SHALL fire steps at the updated interval.
2. WHEN the user seeks to any timeline position while paused, THE Clock SHALL update the playback position and the Stage and Timeline SHALL reflect it without starting playback.
3. WHEN the user seeks to any timeline position during playback, THE Clock AND Audio_Engine SHALL resume from the new position without audible glitching beyond one audio buffer.
4. WHEN playback reaches the end of the last Shot and restarts via Play, THE Clock SHALL reset to time zero and playback SHALL begin from the start.
5. THE Clock SHALL maintain a monotonically non-decreasing position during uninterrupted playback and SHALL not drift more than 50 ms from the Web Audio API's currentTime over a 60-second run.

---

### Requirement 10: Project Save and Reopen

**User Story:** As a user, I want to save the full project state to a JSON file and reopen it later, so that I can continue editing a session without losing work.

#### Acceptance Criteria

1. WHEN the user activates "Save project", THE App SHALL serialise the Scene_Editor text, Shot list, Keyframes, Overlay strokes, Step_Sequencer pattern, BPM, and Track mute states into a validated JSON document and trigger a browser file download.
2. WHEN the user activates "Open project" and selects a valid Project JSON file, THE App SHALL restore all serialised state and reflect it in the Scene_Editor, Storyboard, Timeline, Stage, and Step_Sequencer without requiring a page reload.
3. WHEN the user activates "Open project" and the selected file is not valid JSON, THEN THE App SHALL display a recoverable validation error naming the parse failure and SHALL NOT modify the current session state.
4. WHEN the user activates "Open project" and the JSON is valid but missing required fields or contains out-of-range values, THEN THE App SHALL display a recoverable validation error listing each invalid field and SHALL NOT apply partial state.
5. THE Project JSON schema SHALL include a version field; WHEN the version field is absent or unrecognised, THEN THE App SHALL display a recoverable validation error.

---

### Requirement 11: Export Shot Timing CSV

**User Story:** As a user, I want to export a CSV of shot timing data, so that I can use the timing in other tools.

#### Acceptance Criteria

1. WHEN the user activates "Export timing CSV", THE App SHALL generate a CSV file with one header row and one data row per Shot, containing at minimum: shot index, shot type, start time in seconds, duration in seconds, and display text.
2. THE App SHALL trigger a browser file download for the generated CSV without requiring a server request.
3. THE CSV SHALL use comma separators and quote any field containing a comma or a newline character.

---

### Requirement 12: Validation Errors and Recoverable State

**User Story:** As a user, I want clear, actionable error messages when I provide malformed input, so that I can fix the problem without losing work.

#### Acceptance Criteria

1. WHEN a validation error occurs, THE App SHALL display the error in a visible, dismissible UI region that does not block the stage or transport controls.
2. WHEN a validation error occurs, THE App SHALL retain all previously valid session state unchanged.
3. THE App SHALL display validation errors in plain language that identifies the source field or line, the invalid value, and the expected format.
4. WHEN the user dismisses a validation error, THE App SHALL remove it from the UI without affecting session state.

---

### Requirement 13: Deterministic Node Tests

**User Story:** As a developer, I want deterministic tests runnable with the Node built-in test runner, so that the core logic is verified without a browser.

#### Acceptance Criteria

1. THE App's repository SHALL include a test file runnable with `node --test` that covers: Shot_Parser with valid input, Shot_Parser with invalid input, cumulative shot boundary calculation, BPM-to-beat-interval conversion, Timeline range calculation from a Shot list, and Project JSON validation with invalid input.
2. WHEN `node --test` is run on the test file, THE test runner SHALL report each test case as passed or failed with actual output visible in the terminal.
3. ALL test assertions SHALL use deterministic inputs and SHALL NOT depend on network access, file system state, or timing.
4. THE test file SHALL be a plain CommonJS or IIFE script with no ES module imports and no external test dependencies beyond `node:test` and `node:assert`.

---

### Requirement 14: Visual Design and Layout

**User Story:** As a user, I want a polished dark editing-room interface with consistent controls, so that the instrument feels coherent and professional.

#### Acceptance Criteria

1. THE App SHALL use a dark background, near-white type, a matte visible stage area, and amber accents for timing and active states throughout all UI regions.
2. THE App SHALL place the Stage preview and Timeline prominently, occupying the majority of the viewport.
3. THE App SHALL keep the page body horizontally contained on viewports as narrow as 320 CSS pixels without horizontal overflow.
4. THE App SHALL present consistent control styling across the Scene_Editor, Storyboard, Timeline, Transport, and Step_Sequencer regions.
5. THE App SHALL not reproduce the visual identity, iconography, or layout of any named commercial product.

---

### Requirement 15: Local Run Instructions and Usability Walkthrough

**User Story:** As a developer or user, I want short local run instructions and a usability walkthrough, so that I can understand how to build, test, and use the instrument.

#### Acceptance Criteria

1. THE App's repository SHALL include a README file containing: how to open the HTML file offline, how to run the optional build command if one exists, and how to execute the Node tests.
2. THE README SHALL include a usability walkthrough describing: loading the demo, building the storyboard, using transport controls, editing a keyframe, drawing an overlay, programming a step pattern, saving a project, reopening a project, and exporting a CSV.
3. THE README SHALL accurately state how local media assets (images or video) behave during save and reopen.

## Kiro round 4 addendum

### Requirement R4-1: Note recorder
Theremin notes are stored in an optional `notes` field while Rec notes is on and the transport plays. They are validated only when present, replay once each in time, are covered by undo/redo, and can be cleared. The exported player does not play them.

### Requirement R4-2: Take normalisation
Loaded takes are sorted, clamped, deduplicated by id, and empty takes are dropped, before any state is changed.

### Requirement R4-3: Gesture closing
A drag interrupted by pause, seek, blur, hidden tab, disarm or pointer leave ends with a sample at the current time.

### Requirement R4-4: Adaptive split
Splitting a take inside an eased segment keeps the curve within 0.2 percent of the segment range using as few keys as the tolerance allows.

### Requirement R4-5: The Seam isolation and safety
The Seam is a separate offline file with no external URLs and no audio before Start sound. STOP SOUND (and Escape), Reset the room and Back to Stage are always visible. Saved performances are validated before they change anything.

Unverified: all browser, audio, iPad and Safari behaviour.

## Kiro round 5 addendum (Atelier and Confluence)

### Requirement R5-1: One timeline
One ruler, one playhead and aligned lanes. Only the ruler seeks. Tapping selects, explicit handles edit, empty lane space pans, zoom and Fit are available, and each edit gesture is one undo step. Take points show only for the selected take.

### Requirement R5-2: Safe replacement
Load demo piece replaces the whole project. Rebuild storyboard from text changes only the shots and refuses text with no valid shot. Replacing unsaved work asks first (Save first, Replace, Cancel). An invalid file never prompts and never changes state.

### Requirement R5-3: Notes
A recorded note keeps its held length in the studio and in the exported player. Rec notes records Theremin notes only. Exactly one Stage tool is active.

### Requirement R5-4: The Seam as an instrument
A performance is recorded as events (touches), replayed by the deterministic rules, and shown as a timeline block with its own clocks. No audio is recorded. The project field `seam` is optional, validated only when present, and survives Save and Open. The standalone `between.html` stays.

### Requirement R5-5: Portability
Tests and generators give the same results with LF and CRLF files.

Unverified: all browser, audio, iPad, Fullscreen and Windows browser behaviour. See `MANUAL_TEST_ROUND5.md`.

## Round 7 addendum: less interface, more stage (branch `feature/stage-workspaces`, base `7fcdf12`)

Provenance: Kiro commits are marked `(Kiro)`. Riana verified 395 tests on Windows on the base. Human iPad feedback on Round 6 started the round. Status of each requirement: tests and headless measurements only. Audible output, real touch and Safari are not verified.

### Requirement R7-1: One workspace at a time
The work area shows exactly one of PALCO, FOTO/VIDEO, SOM, OBJECTOS. The switcher offers only workspaces with real tools (no LIVRE). The workshops share one project and the same actors. Back to stage returns to the same actor and playhead.

### Requirement R7-2: Three levels and one contextual surface
Stage (direct manipulation), quick edit (compact, contextual), workshop (deep edit). Only one floating window is open at a time. Portrait or width up to 900 px: a bottom sheet of at most 56 percent of the height with internal scroll. Landscape: a popover inside the viewport that does not cover the touched actor, or a sheet.

### Requirement R7-3: Space for the artist
The stage is the largest surface in PALCO. Target: at least half of the usable height, measured on the drawn canvas, not the container. No clipped control, no unreachable menu, no horizontal scroll of the page. Portrait is limited by the 16:9 canvas (measured 39 to 44 percent headless).

### Requirement R7-4: Stop sound
Stop sound silences every source (instruments, sequencer, Seam, media, sound actors), is reachable in Preview and Create (`#fs-stop`), and stays cut until the artist presses Sound on.

### Requirement R7-5: No silent or irreversible change
Each gesture is one history entry. Preview, workspace switching and floating windows change nothing in the project. A refused edit (locked layer) records nothing. No project format change.

### Requirement R7-6: Honest controls and continuity
No control that does nothing. Sound Centrifuge, internal timelines, material persistence (`materials`), audiovisual export, Stagehand and MCP qualification are continuity items with a design intent, a workshop and a data field in `README.md`, and are not implemented in Round 7.

