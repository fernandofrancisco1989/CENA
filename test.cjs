'use strict';
/**
 * test.cjs — Deterministic Node tests for Stage Frankenstein.
 * Run with: node --test test.cjs
 *
 * Uses only node:test, node:assert/strict, node:fs, and node:path.
 * Functions under test are extracted verbatim from index.html so there
 * is exactly one implementation — the one that ships in the browser.
 *
 * No network, no package installs, no timing dependencies.
 */

var test   = require('node:test');
var assert = require('node:assert/strict');
var fs     = require('node:fs');
var path   = require('node:path');
var textio = require('./examples/textio.cjs');
var readText = textio.readText;

/* ─────────────────────────────────────────────────────────────
   EXTRACT PURE-LOGIC SECTION FROM index.html
   We read the file, slice out Section 1, and eval it in a fresh
   object scope so we can call its functions directly.
   ───────────────────────────────────────────────────────────── */

var htmlPath = path.join(__dirname, 'index.html');
var html     = readText(htmlPath);

// Section 1 is delimited by its own banner comments inside the <script> IIFE.
var START_MARKER = '/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC';
var END_MARKER   = '/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK';

var startIdx = html.indexOf(START_MARKER);
var endIdx   = html.indexOf(END_MARKER);

if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
  throw new Error(
    'Could not locate Section 1 pure-logic block in index.html.\n' +
    'Expected markers:\n  ' + START_MARKER.slice(0, 60) + '\n  ' + END_MARKER.slice(0, 60)
  );
}

var logicSource = html.slice(startIdx, endIdx);

// Wrap in a function that returns all the names we want to test
var wrapped =
  '(function() {\n' +
  logicSource +
  '\nreturn { parseShots: parseShots, beatInterval: beatInterval, ' +
  'beatsInDuration: beatsInDuration, totalDuration: totalDuration, ' +
  'csvRow: csvRow, buildCSV: buildCSV, interpolateLinear: interpolateLinear, ' +
  'validateProject: validateProject, nextGridStep: nextGridStep, createAudioStarter: createAudioStarter, nearestStep: nearestStep, beatPulse: beatPulse, simplifyKeyframes: simplifyKeyframes, scaleNotes: scaleNotes, quantizeToScale: quantizeToScale, midiToHz: midiToHz, euclidean: euclidean, swingOffset: swingOffset, easeValue: easeValue, paletteAt: paletteAt, particleStep: particleStep, buildPlayerHtml: buildPlayerHtml, jsonForScript: jsonForScript, tourStepAt: tourStepAt, TOUR_STEPS: TOUR_STEPS, channelsFromKeyframes: channelsFromKeyframes, sampleChannel: sampleChannel, sampleTrack: sampleTrack, keyframesFromChannels: keyframesFromChannels, simplifyChannel: simplifyChannel, composeChannels: composeChannels, makeTake: makeTake, createHistory: createHistory, gestureProps: gestureProps, editChannelKey: editChannelKey, moveTrackKeys: moveTrackKeys, removeTrackKeys: removeTrackKeys, setTrackEase: setTrackEase, validateMedia: validateMedia, packMedia: packMedia, dataUriBytes: dataUriBytes, transitionAt: transitionAt, carryTransitions: carryTransitions, exportableProject: exportableProject, PLAYER_SAMPLER: PLAYER_SAMPLER, PLAYER_SCRIPT: PLAYER_SCRIPT, MEDIA_MAX_BYTES: MEDIA_MAX_BYTES, normalizeTrackChannels: normalizeTrackChannels, normalizeChannelPoints: normalizeChannelPoints, kfRowState: kfRowState, baseKeyTimes: baseKeyTimes, seedChannelStart: seedChannelStart, flattenEasedSegmentAt: flattenEasedSegmentAt, easeSplitPoints: easeSplitPoints, TAKE_SPLIT_TOL: TAKE_SPLIT_TOL, baseKeyEase: baseKeyEase, normalizeTakes: normalizeTakes, closeGesture: closeGesture, validateNotes: validateNotes, normalizeNotes: normalizeNotes, noteCursor: noteCursor, NOTES_MAX: NOTES_MAX, EASE_NAMES: EASE_NAMES, formatClock: formatClock, fitView: fitView, clampView: clampView, zoomAround: zoomAround, panView: panView, followView: followView, clampToComposition: clampToComposition, moveTake: moveTake, resizeTake: resizeTake, moveNote: moveNote, resizeNote: resizeNote, resizeShotDuration: resizeShotDuration, baseKeyTimeList: baseKeyTimeList, hzToNoteName: hzToNoteName, tlLanes: tlLanes, tlHit: tlHit, TL_RESIZE: TL_RESIZE, needsReplaceConfirm: needsReplaceConfirm, applyTakeSoundToNote: applyTakeSoundToNote };\n})()';

var fns = eval(wrapped); // eslint-disable-line no-eval

var parseShots        = fns.parseShots;
var beatInterval      = fns.beatInterval;
var beatsInDuration   = fns.beatsInDuration;
var totalDuration     = fns.totalDuration;
var csvRow            = fns.csvRow;
var buildCSV          = fns.buildCSV;
var interpolateLinear = fns.interpolateLinear;
var validateProject   = fns.validateProject;

/* ─────────────────────────────────────────────────────────────
   HELPER
   ───────────────────────────────────────────────────────────── */

function minimalProject() {
  return {
    version: 1,
    bpm: 96,
    sceneText: 'WIDE | 5.0 | Test',
    shots: [{ index: 0, type: 'WIDE', duration: 5.0, text: 'Test', start: 0 }],
    keyframes: {
      v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1.0 }, { t: 5, x: 0.5, y: 0.5, scale: 1.0 }],
      v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1.0 }, { t: 5, x: 0.3, y: 0.6, scale: 1.0 }]
    },
    overlayStrokes: [],
    stepPattern: { kick: [0, 4, 8, 12], rim: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    trackMutes: { a1: false, a2: false }
  };
}

/* ─────────────────────────────────────────────────────────────
   parseShots
   ───────────────────────────────────────────────────────────── */

test('parseShots — 3 valid lines produce 3 shots', function () {
  var r = parseShots([
    'WIDE | 5.0 | A paper star',
    'CLOSE | 3.5 | The lamp flickers',
    'TRACKING | 2.0 | The star moves'
  ].join('\n'));
  assert.equal(r.errors.length, 0);
  assert.equal(r.shots.length, 3);
  assert.equal(r.shots[0].type, 'WIDE');
  assert.equal(r.shots[1].type, 'CLOSE');
  assert.equal(r.shots[2].type, 'TRACKING');
});

test('parseShots — cumulative start boundaries', function () {
  var r = parseShots([
    'WIDE | 5.0 | Shot 1',
    'CLOSE | 3.0 | Shot 2',
    'WIDE | 7.0 | Shot 3'
  ].join('\n'));
  assert.equal(r.shots[0].start, 0);
  assert.equal(r.shots[1].start, 5.0);
  assert.equal(r.shots[2].start, 8.0);
});

test('parseShots — invalid duration produces error, valid lines kept', function () {
  var r = parseShots([
    'WIDE | 5.0 | Good',
    'CLOSE | abc | Bad duration',
    'TRACKING | 2.0 | Also good'
  ].join('\n'));
  assert.equal(r.errors.length, 1);
  assert.equal(r.shots.length, 2);
  assert.ok(r.errors[0].message.indexOf('abc') !== -1);
  assert.equal(r.errors[0].line, 2);
});

test('parseShots — zero duration rejected', function () {
  var r = parseShots('WIDE | 0 | Zero');
  assert.equal(r.errors.length, 1);
  assert.equal(r.shots.length, 0);
});

test('parseShots — negative duration rejected', function () {
  var r = parseShots('WIDE | -2 | Neg');
  assert.equal(r.errors.length, 1);
  assert.equal(r.shots.length, 0);
});

test('parseShots — missing "|" delimiter produces error', function () {
  var r = parseShots([
    'WIDE 5.0 No pipes here',
    'CLOSE | 3.0 | Good line'
  ].join('\n'));
  assert.equal(r.errors.length, 1);
  assert.ok(r.errors[0].message.indexOf('delimiter') !== -1 || r.errors[0].message.indexOf('"|"') !== -1);
  assert.equal(r.shots.length, 1);
});

test('parseShots — empty string returns empty arrays', function () {
  var r = parseShots('');
  assert.equal(r.shots.length, 0);
  assert.equal(r.errors.length, 0);
});

test('parseShots — only-whitespace lines are skipped', function () {
  var r = parseShots('   \n  \nWIDE | 2.0 | text\n   \n');
  assert.equal(r.shots.length, 1);
  assert.equal(r.errors.length, 0);
});

test('parseShots — text field with extra "|" is preserved verbatim', function () {
  var r = parseShots('WIDE | 3.0 | A|B|C');
  assert.equal(r.shots.length, 1);
  assert.equal(r.shots[0].text, 'A|B|C');
});

/* ─────────────────────────────────────────────────────────────
   beatInterval / beatsInDuration / totalDuration
   ───────────────────────────────────────────────────────────── */

test('beatInterval — 96 BPM gives 0.625 s', function () {
  assert.ok(Math.abs(beatInterval(96) - 0.625) < 1e-10);
});

test('beatInterval — 120 BPM gives 0.5 s', function () {
  assert.equal(beatInterval(120), 0.5);
});

test('beatsInDuration — 20 s at 96 BPM', function () {
  assert.ok(Math.abs(beatsInDuration(20, 96) - 32) < 1e-10);
});

test('totalDuration — four 5-second shots = 20 s', function () {
  var shots = [5,5,5,5].map(function (d) { return { duration: d }; });
  assert.equal(totalDuration(shots), 20.0);
});

test('totalDuration — empty array = 0', function () {
  assert.equal(totalDuration([]), 0);
});

/* ─────────────────────────────────────────────────────────────
   Step-phase arithmetic (pure, no AudioContext)
   The scheduler aligns nextStepTime to: audioNow + (sixteenth - wallPos%sixteenth) % sixteenth
   We test the formula directly.
   ───────────────────────────────────────────────────────────── */

test('step phase — exact boundaries preserve their index', function () {
  var duration = beatInterval(96) / 4;
  assert.equal(fns.nextGridStep(0, duration), 0);
  assert.equal(fns.nextGridStep(4 * duration, duration), 4);
});

test('step phase — a seek between beats schedules the next index', function () {
  var duration = beatInterval(96) / 4;
  assert.equal(fns.nextGridStep(0.5, duration), 4);
  assert.equal(fns.nextGridStep(0.05, duration), 1);
});

test('parseShots — accepts seconds suffix and rejects malformed durations', function () {
  assert.equal(parseShots('WIDE | 4.0s | a star').shots[0].duration, 4);
  assert.equal(parseShots('WIDE | 4garbage | a star').errors.length, 1);
});

/* ─────────────────────────────────────────────────────────────
   interpolateLinear
   ───────────────────────────────────────────────────────────── */

test('interpolateLinear — clamps before first keyframe', function () {
  var kfs = [{ t: 2, x: 0.3, y: 0.4, scale: 1.5 }, { t: 5, x: 0.7, y: 0.6, scale: 2.0 }];
  var r = interpolateLinear(kfs, 0); // before t=2
  assert.equal(r.x, 0.3);
  assert.equal(r.y, 0.4);
  assert.equal(r.scale, 1.5);
});

test('interpolateLinear — clamps after last keyframe', function () {
  var kfs = [{ t: 0, x: 0.1, y: 0.2, scale: 1.0 }, { t: 5, x: 0.9, y: 0.8, scale: 2.0 }];
  var r = interpolateLinear(kfs, 10); // after t=5
  assert.equal(r.x, 0.9);
  assert.equal(r.y, 0.8);
  assert.equal(r.scale, 2.0);
});

test('interpolateLinear — midpoint is average', function () {
  var kfs = [{ t: 0, x: 0, y: 0, scale: 1 }, { t: 2, x: 1, y: 1, scale: 3 }];
  var r = interpolateLinear(kfs, 1); // exact midpoint
  assert.ok(Math.abs(r.x - 0.5) < 1e-10);
  assert.ok(Math.abs(r.y - 0.5) < 1e-10);
  assert.ok(Math.abs(r.scale - 2.0) < 1e-10);
});

test('interpolateLinear — empty array returns defaults', function () {
  var r = interpolateLinear([], 1);
  assert.equal(r.x, 0.5);
  assert.equal(r.y, 0.5);
  assert.equal(r.scale, 1);
});

/* ─────────────────────────────────────────────────────────────
   csvRow / buildCSV
   ───────────────────────────────────────────────────────────── */

test('csvRow — plain fields', function () {
  assert.equal(csvRow(['0', 'WIDE', '0.000', '5.000', 'A paper star']),
               '0,WIDE,0.000,5.000,A paper star');
});

test('csvRow — field with comma is quoted', function () {
  assert.equal(csvRow(['1', 'CLOSE', '5.000', '5.000', 'lamp, ribbon, shadows']),
               '1,CLOSE,5.000,5.000,"lamp, ribbon, shadows"');
});

test('csvRow — field with double-quote is escaped', function () {
  assert.equal(csvRow(['0', 'WIDE', '0.000', '5.000', 'He said "dance"']),
               '0,WIDE,0.000,5.000,"He said ""dance"""');
});

test('buildCSV — header + data rows', function () {
  var shots = [{ index: 0, type: 'WIDE', start: 0, duration: 5.0, text: 'Test' }];
  var lines = buildCSV(shots).split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('index,type,start'));
  assert.ok(lines[1].startsWith('0,WIDE'));
});

test('buildCSV — demo four shots produce five rows with quoted comma fields', function () {
  var demoShots = [
    { index: 0, type: 'WIDE',     start: 0,  duration: 5, text: 'A paper star in a dark rehearsal room' },
    { index: 1, type: 'CLOSE',    start: 5,  duration: 5, text: 'A lamp flickers — a blue ribbon and two shadows move' },
    { index: 2, type: 'TRACKING', start: 10, duration: 5, text: 'The star notices, lifts, begins to sway' },
    { index: 3, type: 'WIDE',     start: 15, duration: 5, text: 'The star finishes with three deliberate turns' }
  ];
  var lines = buildCSV(demoShots).split('\n');
  assert.equal(lines.length, 5);
  assert.ok(lines[3].indexOf('"') !== -1, 'TRACKING row text contains comma → must be quoted');
});

/* ─────────────────────────────────────────────────────────────
   validateProject — shape checks
   ───────────────────────────────────────────────────────────── */

test('validateProject — valid minimal project passes', function () {
  var r = validateProject(minimalProject());
  assert.equal(r.ok, true, 'errors: ' + JSON.stringify(r.errors));
  assert.equal(r.errors.length, 0);
});

test('validateProject — missing version rejects', function () {
  var p = minimalProject(); delete p.version;
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('version') !== -1; }));
});

test('validateProject — wrong version value rejects', function () {
  var p = minimalProject(); p.version = 2;
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — bpm below 20 rejects', function () {
  var p = minimalProject(); p.bpm = 10;
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('bpm') !== -1; }));
});

test('validateProject — bpm above 300 rejects', function () {
  var p = minimalProject(); p.bpm = 999;
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — bpm as string rejects (extra-junk regression)', function () {
  var p = minimalProject(); p.bpm = '96'; // string, not number
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('bpm') !== -1; }));
});

test('validateProject — bpm as "96s" string rejects', function () {
  var p = minimalProject(); p.bpm = '96s';
  var r = validateProject(p);
  assert.equal(r.ok, false);
});

test('validateProject — missing keyframes rejects', function () {
  var p = minimalProject(); delete p.keyframes;
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — non-object input rejects', function () {
  assert.equal(validateProject('not an object').ok, false);
  assert.equal(validateProject(null).ok, false);
  assert.equal(validateProject(42).ok, false);
});

/* ─────────────────────────────────────────────────────────────
   validateProject — deep nested field regressions
   ───────────────────────────────────────────────────────────── */

test('validateProject — shots:[null] rejects (crash regression)', function () {
  var p = minimalProject();
  p.shots = [null];
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('shots[0]') !== -1; }),
    'Error must name shots[0]; got: ' + JSON.stringify(r.errors));
});

test('validateProject — shot with non-finite duration rejects', function () {
  var p = minimalProject();
  p.shots = [{ index: 0, type: 'WIDE', duration: Infinity, text: 'x', start: 0 }];
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('duration') !== -1; }));
});

test('validateProject — shot with zero duration rejects', function () {
  var p = minimalProject();
  p.shots = [{ index: 0, type: 'WIDE', duration: 0, text: 'x', start: 0 }];
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — shot with negative duration rejects', function () {
  var p = minimalProject();
  p.shots = [{ index: 0, type: 'WIDE', duration: -1, text: 'x', start: 0 }];
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — shot with missing type rejects', function () {
  var p = minimalProject();
  p.shots = [{ index: 0, type: 42, duration: 5, text: 'x', start: 0 }];
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — keyframe with non-finite t rejects', function () {
  var p = minimalProject();
  p.keyframes.v1[0].t = NaN;
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('keyframes.v1') !== -1; }));
});

test('validateProject — keyframe that is null rejects', function () {
  var p = minimalProject();
  p.keyframes.v2[1] = null;
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — step index out of range rejects', function () {
  var p = minimalProject();
  p.stepPattern.kick = [0, 16]; // 16 is out of [0,15]
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('stepPattern.kick') !== -1; }));
});

test('validateProject — step index -1 rejects', function () {
  var p = minimalProject();
  p.stepPattern.hat = [-1];
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — step index as float rejects', function () {
  var p = minimalProject();
  p.stepPattern.rim = [2.5];
  assert.equal(validateProject(p).ok, false);
});

test('validateProject — trackMutes.a1 as non-boolean rejects', function () {
  var p = minimalProject();
  p.trackMutes.a1 = 'false'; // string, not boolean
  var r = validateProject(p);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(function (e) { return e.indexOf('trackMutes.a1') !== -1; }));
});

test('validateProject — overlayStrokes with non-array item rejects', function () {
  var p = minimalProject();
  p.overlayStrokes = ['not-an-array'];
  var r = validateProject(p);
  assert.equal(r.ok, false);
});

test('validateProject — overlayStrokes with bad point rejects', function () {
  var p = minimalProject();
  p.overlayStrokes = [[{ x: 10, y: 'oops' }]];
  var r = validateProject(p);
  assert.equal(r.ok, false);
});

test('validateProject — valid v1-format doc with shots array passes', function () {
  // A project saved by version 1 of the app with all correct fields must load
  var p = minimalProject();
  p.shots = [
    { index: 0, type: 'WIDE', duration: 5.0, text: 'Test', start: 0 },
    { index: 1, type: 'CLOSE', duration: 5.0, text: 'Test 2', start: 5.0 }
  ];
  p.keyframes.v1 = [{ t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 10, x: 0.5, y: 0.5, scale: 1 }];
  p.keyframes.v2 = [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 10, x: 0.3, y: 0.6, scale: 1 }];
  p.overlayStrokes = [[{ x: 10, y: 20 }, { x: 30, y: 40 }]];
  p.stepPattern = { kick: [0, 4, 8, 12], rim: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] };
  var r = validateProject(p);
  assert.equal(r.ok, true, 'Valid v1 doc must pass. Errors: ' + JSON.stringify(r.errors));
});

/* ─────────────────────────────────────────────────────────────
   AUDIO START-UP (createAudioStarter, injected fakes; no real Web Audio)
   ───────────────────────────────────────────────────────────── */

var createAudioStarter = fns.createAudioStarter;

function fakeCtorFactory(opts) {
  opts = opts || {};
  var made = [];
  function Ctor() {
    if (opts.throwOnNew) throw new Error('boom');
    this.state = opts.state || 'running';
    this.closed = false;
    this.resumeCalls = 0;
    var self = this;
    this.resume = function () {
      self.resumeCalls++;
      if (opts.resumeReject && self.resumeCalls <= opts.resumeReject) return Promise.reject(new Error('denied'));
      if (opts.resumeThrow) throw new Error('sync');
      self.state = 'running';
      return Promise.resolve();
    };
    this.close = function () { self.closed = true; self.state = 'closed'; return Promise.resolve(); };
    made.push(this);
  }
  Ctor.made = made;
  return Ctor;
}

test('audio start — no AudioContext or webkitAudioContext reports unavailable, no throw', async function () {
  var inits = 0;
  var s = createAudioStarter({ getCtor: function () { return undefined; }, initEngine: function () { inits++; } });
  var r = await s.start();
  assert.equal(r.ok, false);
  assert.equal(r.code, 'unavailable');
  assert.match(r.message, /not available/i);
  assert.equal(s.isReady(), false);
  assert.equal(inits, 0);
});

test('audio start — getCtor itself throwing is treated as unavailable', async function () {
  var s = createAudioStarter({ getCtor: function () { throw new Error('x'); }, initEngine: function () {} });
  assert.equal((await s.start()).code, 'unavailable');
});

test('audio start — constructor throwing reports construct and retry succeeds', async function () {
  var bad = true, Good = fakeCtorFactory(), Bad = fakeCtorFactory({ throwOnNew: true });
  var s = createAudioStarter({ getCtor: function () { return bad ? Bad : Good; }, initEngine: function () {} });
  var r = await s.start();
  assert.equal(r.ok, false);
  assert.equal(r.code, 'construct');
  assert.equal(s.isReady(), false);
  bad = false;
  r = await s.start();
  assert.equal(r.ok, true);
  assert.equal(Good.made.length, 1);
});

test('audio start — engine init failure closes the context and retry builds a fresh one once', async function () {
  var Ctor = fakeCtorFactory(), fail = true, inits = 0;
  var s = createAudioStarter({ getCtor: function () { return Ctor; },
    initEngine: function () { inits++; if (fail) throw new Error('graph'); } });
  var r = await s.start();
  assert.equal(r.code, 'init');
  assert.equal(Ctor.made.length, 1);
  assert.equal(Ctor.made[0].closed, true, 'failed context must be closed, not leaked');
  fail = false;
  r = await s.start();
  assert.equal(r.ok, true);
  assert.equal(Ctor.made.length, 2);
  assert.equal(inits, 2);
});

test('audio start — rejected resume reports resume, retry reuses context and graph', async function () {
  var Ctor = fakeCtorFactory({ state: 'suspended', resumeReject: 1 }), inits = 0;
  var s = createAudioStarter({ getCtor: function () { return Ctor; }, initEngine: function () { inits++; } });
  var r = await s.start();
  assert.equal(r.ok, false);
  assert.equal(r.code, 'resume');
  assert.equal(s.isReady(), false);
  r = await s.start();
  assert.equal(r.ok, true);
  assert.equal(Ctor.made.length, 1, 'no second context');
  assert.equal(inits, 1, 'no second node graph');
  assert.equal(Ctor.made[0].resumeCalls, 2);
});

test('audio start — synchronous resume throw is reported, not thrown', async function () {
  var Ctor = fakeCtorFactory({ state: 'suspended', resumeThrow: true });
  var s = createAudioStarter({ getCtor: function () { return Ctor; }, initEngine: function () {} });
  assert.equal((await s.start()).code, 'resume');
});

test('audio start — repeated and concurrent clicks create one context and one graph', async function () {
  var Ctor = fakeCtorFactory({ state: 'suspended' }), inits = 0;
  var s = createAudioStarter({ getCtor: function () { return Ctor; }, initEngine: function () { inits++; } });
  var results = await Promise.all([s.start(), s.start(), s.start()]);
  results.forEach(function (r) { assert.equal(r.ok, true); });
  await s.start();
  assert.equal(Ctor.made.length, 1);
  assert.equal(inits, 1);
  assert.equal(Ctor.made[0].resumeCalls, 1);
  assert.equal(s.isReady(), true);
});

test('index.html wires the starter, status region and removes unguarded construction', function () {
  assert.ok(html.indexOf('id="audio-status"') !== -1);
  assert.ok(html.indexOf('new (window.AudioContext || window.webkitAudioContext)()') === -1);
  assert.ok(/draftSceneText: document\.getElementById\('scene-editor'\)\.value/.test(html), 'draft still saved separately');
});

test('audio start — resolved resume with paused state is not ready and can later recover', async function () {
  var made = [], inits = 0;
  function Ctor() {
    this.state = 'suspended';
    this.resume = function () { return Promise.resolve(); };
    made.push(this);
  }
  var s = createAudioStarter({getCtor: function () { return Ctor; }, initEngine: function () { inits++; }});
  var result = await s.start();
  assert.equal(result.ok, false, 'a fulfilled promise is not a running-state observation');
  assert.equal(s.isReady(), false);
  made[0].state = 'running';
  assert.equal((await s.start()).ok, true);
  assert.equal(made.length, 1);
  assert.equal(inits, 1);
});

test('audio start — a context closed after success is not returned as ready', async function () {
  var Ctor = fakeCtorFactory(), inits = 0;
  var s = createAudioStarter({getCtor: function () { return Ctor; }, initEngine: function () { inits++; }});
  assert.equal((await s.start()).ok, true);
  await s.getContext().close();
  assert.equal(s.isReady(), false);
  var result = await s.start();
  assert.equal(result.ok, true);
  assert.equal(result.ctx.state, 'running');
  assert.equal(Ctor.made.length, 2);
  assert.equal(inits, 2);
});

test('audio start — interrupted context must actually resume before reporting ready', async function () {
  var Ctor = fakeCtorFactory({state:'interrupted'});
  var s = createAudioStarter({getCtor: function () { return Ctor; }, initEngine: function () {}});
  var result = await s.start();
  assert.equal(result.ok, true);
  assert.equal(result.ctx.state, 'running');
  assert.equal(result.ctx.resumeCalls, 1);
});


test('audio start — never-settling resume times out, allows retry, no duplicate context or nodes', async function () {
  var made = [], inits = 0, timers = [], cleared = 0, hang = true;
  function Ctor() {
    var self = this;
    this.state = 'suspended';
    this.resume = function () {
      if (hang) return new Promise(function () {});
      self.state = 'running'; return Promise.resolve();
    };
    made.push(this);
  }
  var s = createAudioStarter({
    getCtor: function () { return Ctor; }, initEngine: function () { inits++; },
    timeoutMs: 1234,
    setTimer: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
    clearTimer: function () { cleared++; }
  });
  var p1 = s.start();
  assert.strictEqual(s.start(), p1, 'concurrent clicks share the attempt');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 1234);
  timers[0].fn();
  var r = await p1;
  assert.equal(r.ok, false);
  assert.equal(r.code, 'timeout');
  assert.ok(/Try again/.test(r.message));
  assert.equal(s.isReady(), false);
  hang = false;
  var r2 = await s.start();
  assert.equal(r2.ok, true, 'retry is possible after timeout');
  assert.equal(made.length, 1);
  assert.equal(inits, 1);
});

test('audio start — late resume settlement from a timed-out attempt is ignored', async function () {
  var made = [], timers = [], lateResolve;
  function Ctor() {
    this.state = 'suspended';
    this.resume = function () { return new Promise(function (res) { lateResolve = res; }); };
    made.push(this);
  }
  var s = createAudioStarter({
    getCtor: function () { return Ctor; }, initEngine: function () {},
    setTimer: function (fn) { timers.push(fn); return 1; }, clearTimer: function () {}
  });
  var p = s.start();
  timers[0]();
  assert.equal((await p).code, 'timeout');
  lateResolve();
  await new Promise(function (r) { setImmediate(r); });
  assert.equal(s.isReady(), false, 'stale settlement must not mark ready while context is not running');
});

test('audio start — default timeout is a few seconds and real timers are used', async function () {
  assert.ok(/timeoutMs : 4000/.test(html));
  var Ctor = fakeCtorFactory({ state: 'suspended' });
  var s = createAudioStarter({ getCtor: function () { return Ctor; }, initEngine: function () {} });
  assert.equal((await s.start()).ok, true);
});

/* ── Performance pads: nearestStep / beatPulse ─────────── */
var nearestStep = fns.nearestStep;
var beatPulse   = fns.beatPulse;

test('nearestStep — rounds to the nearest 16th at 120 BPM (sixteenth = 0.125s)', function () {
  assert.equal(nearestStep(0, 120), 0);
  assert.equal(nearestStep(0.124, 120), 1);
  assert.equal(nearestStep(0.06, 120), 0);
  assert.equal(nearestStep(0.07, 120), 1);
  assert.equal(nearestStep(0.5, 120), 4);
});

test('nearestStep — wraps modulo 16 including a rounded-up final step', function () {
  assert.equal(nearestStep(2.0, 120, 16), 0);
  assert.equal(nearestStep(1.95, 120, 16), 0);
  assert.equal(nearestStep(2.125, 120, 16), 1);
  assert.equal(nearestStep(-0.125, 120, 16), 15);
});

test('nearestStep — non-finite or invalid input returns 0', function () {
  assert.equal(nearestStep(1, NaN), 0);
  assert.equal(nearestStep(1, 0), 0);
  assert.equal(nearestStep(1, -120), 0);
  assert.equal(nearestStep(NaN, 120), 0);
  assert.equal(nearestStep(Infinity, 120), 0);
  assert.equal(nearestStep('1', 120), 0);
});

test('beatPulse — 1 on the step, decays linearly, 0 after decay', function () {
  assert.equal(beatPulse(0, 120, [0], 0.2), 1);
  assert.ok(Math.abs(beatPulse(0.1, 120, [0], 0.2) - 0.5) < 1e-9);
  assert.equal(beatPulse(0.2, 120, [0], 0.2), 0);
  assert.equal(beatPulse(0.3, 120, [0], 0.2), 0);
});

test('beatPulse — uses the most recent active step and wraps across the cycle', function () {
  assert.equal(beatPulse(0.5, 120, [0, 4], 0.2), 1);
  // step 15 is at 1.875s; position 2.0s is one cycle end (phase 0) so step 0 hit is now
  assert.equal(beatPulse(2.0, 120, [0], 0.2), 1);
  // 2.05s: phase 0.05 after the wrap, still within step 0 decay
  assert.ok(Math.abs(beatPulse(2.05, 120, [0], 0.2) - 0.75) < 1e-9);
  // step 15 wrapping: phase 0.0 is 0.125s after step 15
  assert.ok(Math.abs(beatPulse(2.0, 120, [15], 0.25) - 0.5) < 1e-9);
});

test('beatPulse — empty or invalid steps and bad BPM give 0', function () {
  assert.equal(beatPulse(0, 120, [], 0.2), 0);
  assert.equal(beatPulse(0, 120, null, 0.2), 0);
  assert.equal(beatPulse(0, NaN, [0], 0.2), 0);
  assert.equal(beatPulse(0, 0, [0], 0.2), 0);
  assert.equal(beatPulse(NaN, 120, [0], 0.2), 0);
  assert.equal(beatPulse(0, 120, [99, -1, 1.5, 'x'], 0.2), 0);
});

test('performance pads — markup and handlers (static checks)', function () {
  assert.ok(/id="btn-pad-rec"[^>]*aria-pressed="false"/.test(html));
  ['kick', 'rim', 'hat'].forEach(function (i) {
    assert.ok(new RegExp('class="pad v-' + i + '" data-inst="' + i + '" aria-label="').test(html), i);
  });
  assert.ok(/\.pad \{[^}]*min-height: 120px[^}]*touch-action: none[^}]*user-select: none/.test(html));
  assert.ok(/addEventListener\('pointerdown'/.test(html));
  assert.ok(/function triggerNow\(inst\)/.test(html));
});

/* ── Motion capture: simplifyKeyframes ─────────── */
var simplifyKeyframes = fns.simplifyKeyframes;

test('simplifyKeyframes — reduces a dense straight line to its endpoints', function () {
  var pts = [];
  for (var i = 0; i <= 50; i++) pts.push({ t: i * 0.02, x: i / 50, y: 0.5 });
  var out = simplifyKeyframes(pts, 0, 0.001);
  assert.equal(out.length, 2);
  assert.equal(out[0].t, 0);
  assert.ok(Math.abs(out[1].t - 1) < 1e-9);
  assert.equal(out[1].x, 1);
  assert.equal(out[0].scale, 1);
});

test('simplifyKeyframes — keeps a corner', function () {
  var pts = [];
  for (var i = 0; i <= 10; i++) pts.push({ t: i, x: i / 10, y: 0 });
  for (var j = 1; j <= 10; j++) pts.push({ t: 10 + j, x: 1, y: j / 10 });
  var out = simplifyKeyframes(pts, 0, 0.01);
  assert.equal(out.length, 3);
  assert.deepEqual([out[1].t, out[1].x, out[1].y], [10, 1, 0]);
});

test('simplifyKeyframes — drops non-finite samples and junk', function () {
  var out = simplifyKeyframes([
    { t: 0, x: 0, y: 0 }, { t: NaN, x: 0.5, y: 0.5 }, { t: 1, x: Infinity, y: 0 },
    { t: 2, x: 0.5, y: undefined }, null, 'x', { t: 3, x: 1, y: 1 }
  ], 0, 0);
  assert.equal(out.length, 2);
  assert.deepEqual(simplifyKeyframes('nope'), []);
  assert.deepEqual(simplifyKeyframes([]), []);
});

test('simplifyKeyframes — clamps x and y to 0..1', function () {
  var out = simplifyKeyframes([{ t: 0, x: -2, y: 3 }, { t: 1, x: 5, y: -1 }], 0, 0);
  assert.deepEqual([out[0].x, out[0].y, out[1].x, out[1].y], [0, 1, 1, 0]);
});

test('simplifyKeyframes — sorts unsorted input and keeps strictly increasing t', function () {
  var out = simplifyKeyframes([
    { t: 2, x: 1, y: 1 }, { t: 0, x: 0, y: 0 }, { t: 1, x: 0.5, y: 0 }, { t: 1, x: 0.5, y: 0 }
  ], 0, 0);
  for (var i = 1; i < out.length; i++) assert.ok(out[i].t > out[i - 1].t);
  assert.equal(out[0].t, 0);
  assert.equal(out[out.length - 1].t, 2);
});

test('simplifyKeyframes — minDt drops close samples but keeps the last', function () {
  var out = simplifyKeyframes([
    { t: 0, x: 0, y: 0 }, { t: 0.01, x: 0.1, y: 0.9 }, { t: 0.5, x: 0.5, y: 0.1 }, { t: 0.52, x: 0.9, y: 0.9 }
  ], 0.1, 0);
  assert.deepEqual(out.map(function (k) { return k.t; }), [0, 0.52]);
});

test('simplifyKeyframes — output builds a document that validateProject accepts', function () {
  var pts = [];
  for (var i = 0; i < 40; i++) pts.push({ t: i * 0.05, x: 0.5 + 0.6 * Math.sin(i / 5), y: 0.5 + 0.6 * Math.cos(i / 7) });
  pts.push({ t: NaN, x: 0, y: 0 });
  var kfs = simplifyKeyframes(pts, 0.1, 0.01);
  assert.ok(kfs.length >= 2);
  var doc = {
    version: 1, bpm: 96, sceneText: '', shots: [],
    keyframes: { v1: kfs, v2: [{ t: 0, x: 0, y: 0, scale: 1 }, { t: 1, x: 1, y: 1, scale: 1 }] },
    overlayStrokes: [], stepPattern: { kick: [], rim: [], hat: [] }, trackMutes: { a1: false, a2: false }
  };
  var r = validateProject(doc);
  assert.deepEqual(r.errors, []);
  assert.ok(r.ok);
});

test('touch pass and capture — static markup/CSS checks', function () {
  assert.ok(/viewport-fit=cover/.test(html));
  assert.ok(/env\(safe-area-inset-top/.test(html) && /env\(safe-area-inset-bottom/.test(html));
  var m = html.match(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'coarse pointer block');
  assert.ok(/\.seq-step \{ width: 44px; height: 44px; \}/.test(m[1]));
  assert.ok(/min-height: 44px/.test(m[1]) && /#seek-range/.test(m[1]));
  assert.ok(/#timeline-canvas \{[^}]*touch-action: none/.test(html));
  assert.ok(!/#timeline-canvas \{[^}]*touch-action: pan-x/.test(html));
  assert.ok(/id="btn-capture"[^>]*aria-pressed="false"/.test(html));
  assert.ok(/<option value="v1">V1 star/.test(html) && /<option value="v2">V2 ribbon/.test(html));
});


/* ─────────────────────────────────────────────────────────────
   CREATIVE MACHINE: scales, Euclid, swing, music document field
   ───────────────────────────────────────────────────────────── */

function onsets(bits) { return bits.map(function (b, i) { return b ? i : -1; }).filter(function (i) { return i >= 0; }); }

test('scaleNotes: C pentatonic and minor, invalid root or scale rejected', function () {
  assert.deepEqual(fns.scaleNotes(0, 'pentatonic'), [60, 62, 64, 67, 69]);
  assert.deepEqual(fns.scaleNotes(9, 'minor'), [69, 71, 72, 74, 76, 77, 79]);
  assert.equal(fns.scaleNotes(0, 'chromatic').length, 12);
  assert.equal(fns.scaleNotes(0, 'dorian'), null);
  assert.equal(fns.scaleNotes(0, 'constructor'), null);
  assert.equal(fns.scaleNotes(12, 'major'), null);
  assert.equal(fns.scaleNotes(1.5, 'major'), null);
  assert.equal(fns.scaleNotes('0', 'major'), null);
});

test('quantizeToScale: zones, clamping and invalid scale', function () {
  var n = fns.scaleNotes(0, 'pentatonic');
  assert.equal(fns.quantizeToScale(0, n, 1), 60);
  assert.equal(fns.quantizeToScale(0.999, n, 1), 69);
  assert.equal(fns.quantizeToScale(1, n, 2), 81);       // top zone of 2 octaves: 69 + 12
  assert.equal(fns.quantizeToScale(0.5, n, 2), 72);     // start of second octave
  assert.equal(fns.quantizeToScale(-5, n, 2), 60);      // clamped low
  assert.equal(fns.quantizeToScale(7, n, 2), 81);       // clamped high
  assert.equal(fns.quantizeToScale(NaN, n, 2), 60);
  assert.equal(fns.quantizeToScale(0.5, null, 2), null);
  assert.equal(fns.quantizeToScale(0.5, [], 2), null);
  assert.equal(fns.quantizeToScale(0.5, [60, 'x'], 2), null);
});

test('midiToHz: A4 is 440, octaves double, bad input null', function () {
  assert.equal(fns.midiToHz(69), 440);
  assert.ok(Math.abs(fns.midiToHz(81) - 880) < 1e-9);
  assert.ok(Math.abs(fns.midiToHz(60) - 261.6256) < 1e-3);
  assert.equal(fns.midiToHz(NaN), null);
  assert.equal(fns.midiToHz('69'), null);
});

test('euclidean: tresillo, cinquillo, edges, rotation, invalid n', function () {
  assert.deepEqual(onsets(fns.euclidean(3, 8)), [0, 3, 6]);
  assert.equal(fns.euclidean(3, 8).length, 8);
  assert.equal(onsets(fns.euclidean(5, 16)).length, 5);
  assert.deepEqual(onsets(fns.euclidean(4, 16)), [0, 4, 8, 12]);
  assert.deepEqual(onsets(fns.euclidean(0, 16)), []);
  assert.equal(onsets(fns.euclidean(99, 16)).length, 16);   // k clamped to n
  assert.deepEqual(onsets(fns.euclidean(3, 8, 1)), [1, 4, 7]);
  assert.deepEqual(onsets(fns.euclidean(3, 8, -1)), [2, 5, 7]);
  assert.deepEqual(fns.euclidean(3, 0), []);
  assert.deepEqual(fns.euclidean(3, 2.5), []);
  assert.deepEqual(fns.euclidean(3, 1000), []);
});

test('swingOffset: 0 is identity, only odd steps move, clamped, invalid ignored', function () {
  var sd = 0.15;
  for (var s = 0; s < 16; s++) assert.equal(fns.swingOffset(s, 0, sd), 0);
  assert.equal(fns.swingOffset(2, 1, sd), 0);
  assert.ok(Math.abs(fns.swingOffset(1, 1, sd) - sd / 3) < 1e-12);
  assert.ok(Math.abs(fns.swingOffset(3, 0.5, sd) - sd / 6) < 1e-12);
  assert.equal(fns.swingOffset(1, 5, sd), fns.swingOffset(1, 1, sd));
  assert.equal(fns.swingOffset(1, -1, sd), 0);
  assert.equal(fns.swingOffset(1, NaN, sd), 0);
  assert.equal(fns.swingOffset(1, 0.5, 0), 0);
  assert.equal(fns.swingOffset(1.5, 0.5, sd), 0);
});

function oldDoc() {
  return {
    version: 1, bpm: 96, sceneText: 'x', shots: [], keyframes: { v1: [], v2: [] },
    overlayStrokes: [], stepPattern: { kick: [0], rim: [], hat: [] }, trackMutes: { a1: false, a2: false }
  };
}

test('validateProject: documents without music still open; valid music accepted', function () {
  assert.equal(fns.validateProject(oldDoc()).ok, true);
  var d = oldDoc(); d.music = { scale: 'minor', root: 9, swing: 0.4 };
  assert.equal(fns.validateProject(d).ok, true);
  d.music = {};
  assert.equal(fns.validateProject(d).ok, true);
});

test('validateProject: rejects bad music fields', function () {
  [ 'loud', null, [], 5,
    { scale: 'dorian' }, { scale: 'toString' }, { scale: 3 },
    { root: 12 }, { root: -1 }, { root: 1.5 }, { root: '2' },
    { swing: 1.5 }, { swing: -0.1 }, { swing: '0.5' }, { swing: NaN }
  ].forEach(function (bad) {
    var d = oldDoc(); d.music = bad;
    var r = fns.validateProject(d);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.errors.some(function (e) { return e.indexOf('music') !== -1; }));
  });
});

test('index.html inline script still parses and wires the creative machine', function () {
  var m = html.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(m);
  assert.doesNotThrow(function () { new Function(m[1]); });
  assert.ok(html.indexOf('playKey') !== -1 && html.indexOf('swingOffset(step, Music.swing') !== -1);
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1); // still a single AudioContext construction
});

/* ── Visual instrument: easing, palettes, particles, fx validation ── */
var EASES = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'bounce'];

test('easeValue: endpoints, range and monotonic (except bounce overshoot-free range)', function () {
  EASES.forEach(function (n) {
    assert.equal(fns.easeValue(n, 0), 0, n);
    assert.equal(fns.easeValue(n, 1), 1, n);
    var prev = -1;
    for (var i = 0; i <= 100; i++) {
      var v = fns.easeValue(n, i / 100);
      assert.ok(v >= 0 && v <= 1, n + ' range');
      if (n !== 'bounce') { assert.ok(v >= prev - 1e-12, n + ' monotonic'); prev = v; }
    }
  });
  assert.ok(fns.easeValue('easeIn', 0.5) < 0.5);
  assert.ok(fns.easeValue('easeOut', 0.5) > 0.5);
});

test('easeValue: clamps and survives bad input', function () {
  assert.equal(fns.easeValue('easeIn', -3), 0);
  assert.equal(fns.easeValue('easeOut', 9), 1);
  assert.equal(fns.easeValue('linear', NaN), 0);
  assert.equal(fns.easeValue('nope', 0.25), 0.25);
  assert.equal(fns.easeValue(undefined, 0.5), 0.5);
});

test('paletteAt: always a valid hex colour', function () {
  ['neon', 'sunset', 'ice', 'mono', 'bogus', undefined].forEach(function (n) {
    [-5, 0, 0.3, 0.5, 1, 7, NaN, Infinity, -Infinity, 'x', null].forEach(function (u) {
      assert.match(fns.paletteAt(n, u), /^#[0-9a-f]{6}$/, n + ' ' + u);
    });
  });
  assert.equal(fns.paletteAt('mono', 0), '#ffffff');
  assert.equal(fns.paletteAt('mono', 1), '#404040');
  assert.notEqual(fns.paletteAt('neon', 0), fns.paletteAt('sunset', 0));
});

test('particleStep: finite output, gravity pulls down, life drains', function () {
  var p = { x: 10, y: 10, vx: 5, vy: 0, life: 1, max: 1 };
  var q = fns.particleStep(p, 0.05, 100);
  assert.ok(q.y > 10 && q.vy > 0 && q.x > 10);
  assert.ok(Math.abs(q.life - 0.95) < 1e-9);
  assert.equal(p.x, 10); // input not mutated
  [undefined, null, {}, { x: NaN, y: Infinity, vx: 'a', vy: NaN, life: NaN, max: NaN }].forEach(function (bad) {
    [NaN, Infinity, -1, 1e9, undefined].forEach(function (dt) {
      var r = fns.particleStep(bad, dt, NaN);
      Object.keys(r).forEach(function (k) { assert.ok(isFinite(r[k]), k); });
      assert.ok(r.life >= 0);
    });
  });
  assert.equal(fns.particleStep({ life: 0.01 }, 1, 0).life, 0);
});

test('interpolateLinear: per-keyframe ease shapes the segment, absent ease is unchanged', function () {
  var plain = [{ t: 0, x: 0, y: 0, scale: 1 }, { t: 2, x: 1, y: 1, scale: 1 }];
  assert.equal(fns.interpolateLinear(plain, 1).x, 0.5);
  var eased = [{ t: 0, x: 0, y: 0, scale: 1, ease: 'easeIn' }, { t: 2, x: 1, y: 1, scale: 1 }];
  assert.equal(fns.interpolateLinear(eased, 1).x, 0.25);
  assert.equal(fns.interpolateLinear(eased, 2).x, 1);
});

test('validateProject: fx and keyframe ease are optional and validated when present', function () {
  assert.equal(fns.validateProject(oldDoc()).ok, true);
  var d = oldDoc(); d.fx = { trails: true, particles: false, spotlight: true, palette: 'ice' };
  assert.equal(fns.validateProject(d).ok, true);
  d.fx = {};
  assert.equal(fns.validateProject(d).ok, true);
  [ 'x', null, [], 3,
    { trails: 'yes' }, { particles: 1 }, { spotlight: null },
    { palette: 'rainbow' }, { palette: 'toString' }, { palette: 4 }
  ].forEach(function (bad) {
    var e = oldDoc(); e.fx = bad;
    var r = fns.validateProject(e);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.errors.some(function (m) { return m.indexOf('fx') !== -1; }));
  });
  var k = oldDoc(); k.keyframes.v1 = [{ t: 0, x: 0, y: 0, scale: 1, ease: 'bounce' }, { t: 1, x: 1, y: 1, scale: 1 }];
  assert.equal(fns.validateProject(k).ok, true);
  ['spring', 5, null, 'constructor'].forEach(function (bad) {
    var e = oldDoc(); e.keyframes.v1 = [{ t: 0, x: 0, y: 0, scale: 1, ease: bad }];
    var r = fns.validateProject(e);
    assert.equal(r.ok, false, String(bad));
    assert.ok(r.errors.some(function (m) { return m.indexOf('ease') !== -1; }));
  });
});

test('index.html wires the visual FX panel and reduced-motion guard', function () {
  var m = html.match(/<script>([\s\S]*)<\/script>/);
  assert.doesNotThrow(function () { new Function(m[1]); });
  ['fx-trails', 'fx-particles', 'fx-spotlight', 'fx-palette'].forEach(function (id) {
    assert.ok(html.indexOf('id="' + id + '"') !== -1, id);
  });
  assert.ok(html.indexOf('prefers-reduced-motion') !== -1);
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
});

/* ── Experience export and tour ── */

function playerScriptOf(out) {
  var m = out.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(m, 'player has one inline script');
  return m[1];
}

test('buildPlayerHtml is offline, script-safe and parses', function () {
  var p = minimalProject();
  p.sceneText = 'x </script><script>alert(1)</script> http://evil.example/a https://e.example \u2028 \u2029 <!-- &';
  p.shots[0].text = '</script> http://evil.example';
  p.music = { scale: 'minor', root: 2, swing: 0.5 };
  p.fx = { trails: true, particles: false, spotlight: true, palette: 'sunset' };
  var out = fns.buildPlayerHtml(p);
  assert.equal(/https?:\/\//i.test(out), false, 'no http(s) URL');
  assert.equal(/\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(out.replace(/\/\*[\s\S]*?\*\//g, '')), false, 'no protocol-relative URL');
  assert.equal((out.match(/<\/script>/gi) || []).length, 1, 'only the closing tag of the one script');
  assert.equal((out.match(/<script/gi) || []).length, 1);
  assert.equal(out.indexOf('\u2028'), -1);
  assert.equal(out.indexOf('\u2029'), -1);
  assert.equal(/\b(src|href)\s*=/i.test(out), false, 'no src or href attributes');
  assert.equal(/\b(fetch|XMLHttpRequest|import\(|WebSocket)\b/.test(out), false);
  var code = playerScriptOf(out);
  assert.doesNotThrow(function () { new Function(code); });
  // the embedded project round-trips exactly
  var m = code.match(/^var PROJECT=([\s\S]*?);\nfunction ez\(/);
  assert.ok(m);
  assert.deepEqual(new Function('return ' + m[1])(), fns.exportableProject(p));
});

test('buildPlayerHtml rejects an invalid project instead of exporting', function () {
  var bad = minimalProject(); bad.bpm = 'fast';
  assert.throws(function () { fns.buildPlayerHtml(bad); }, /invalid project/);
  assert.throws(function () { fns.buildPlayerHtml(null); }, /invalid project/);
  var bad2 = minimalProject(); bad2.fx = { palette: 'rainbow' };
  assert.throws(function () { fns.buildPlayerHtml(bad2); }, /fx/);
});

test('jsonForScript escapes the dangerous characters', function () {
  var s = fns.jsonForScript({ a: '</script>\u2028\u2029&>/' });
  ['<', '>', '&', '/', '\u2028', '\u2029'].forEach(function (c) { assert.equal(s.indexOf(c), -1, JSON.stringify(c)); });
  assert.deepEqual(JSON.parse(s), { a: '</script>\u2028\u2029&>/' });
});

test('tourStepAt clamps and every target exists in index.html', function () {
  assert.equal(fns.TOUR_STEPS.length, 6);
  assert.equal(fns.tourStepAt(-3).index, 0);
  assert.equal(fns.tourStepAt(99).index, 5);
  assert.equal(fns.tourStepAt(NaN).index, 0);
  assert.equal(fns.tourStepAt('2').index, 0);
  assert.equal(fns.tourStepAt(0).hasPrev, false);
  assert.equal(fns.tourStepAt(5).hasNext, false);
  assert.equal(fns.tourStepAt(2).hasPrev && fns.tourStepAt(2).hasNext, true);
  fns.TOUR_STEPS.forEach(function (s) {
    assert.ok(html.indexOf('id="' + s.target + '"') !== -1, s.target);
    assert.ok(s.caption.length > 10);
  });
});

test('index.html wires export experience and tour without timers or duplicate contexts', function () {
  var m = html.match(/<script>([\s\S]*)<\/script>/);
  assert.doesNotThrow(function () { new Function(m[1]); });
  ['btn-export-experience', 'btn-tour', 'tour-panel', 'tour-caption'].forEach(function (id) {
    assert.ok(html.indexOf('id="' + id + '"') !== -1, id);
  });
  assert.ok(/id="tour-caption"[^>]*aria-live="polite"/.test(html));
  assert.equal((m[1].match(/new Ctor\(/g) || []).length, 1);
  var tour = m[1].slice(m[1].indexOf('Guided tour:'), m[1].indexOf('function downloadBlob'));
  assert.equal(/setTimeout|setInterval|requestAnimationFrame/.test(tour), false);
  assert.ok(m[1].indexOf("showError('Export experience failed") !== -1);
});

/* ── Review fixes: player parity with the app ── */

var vmMod = require('node:vm');

/** Runs the exported player script under stubs and returns its global scope (so at() is callable). */
function loadPlayer(project) {
  var code = playerScriptOf(fns.buildPlayerHtml(project));
  var g2d = new Proxy({}, { get: function (t, k) { return k === 'measureText' ? function () { return { width: 0 }; } : function () {}; }, set: function () { return true; } });
  var el = { width: 640, height: 360, getContext: function () { return g2d; }, textContent: '', onclick: null };
  var sandbox = {
    document: { getElementById: function () { return el; } },
    window: {}, performance: { now: function () { return 0; } },
    requestAnimationFrame: function () {}, Math: Math
  };
  vmMod.createContext(sandbox);
  vmMod.runInContext(code, sandbox);
  return sandbox;
}

function easedProject(kfs) {
  var p = minimalProject();
  p.keyframes = { v1: kfs, v2: kfs };
  return p;
}

test('player sampler eases with the segment start keyframe, like interpolateLinear', function () {
  var kfs = [
    { t: 0, x: 0, y: 0, scale: 1, ease: 'easeIn' },
    { t: 1, x: 1, y: 0, scale: 1, ease: 'easeOut' },
    { t: 2, x: 0, y: 0, scale: 1 }
  ];
  var pl = loadPlayer(easedProject(kfs));
  [0.25, 0.5, 0.75, 1.25, 1.5, 1.8].forEach(function (t) {
    assert.ok(Math.abs(pl.trk(fns.channelsFromKeyframes(kfs), t).x - fns.interpolateLinear(kfs, t).x) < 1e-9, 'x at t=' + t);
  });
});

test('player sampler supports bounce like easeValue', function () {
  var kfs = [{ t: 0, x: 0, y: 0, scale: 1, ease: 'bounce' }, { t: 1, x: 1, y: 0, scale: 1 }];
  var pl = loadPlayer(easedProject(kfs));
  [0.1, 0.3, 0.5, 0.8, 0.95].forEach(function (t) {
    assert.ok(Math.abs(pl.trk(fns.channelsFromKeyframes(kfs), t).x - fns.easeValue('bounce', t)) < 1e-9, 'bounce at ' + t);
  });
});

test('player sampler handles keyframes saved out of order', function () {
  var sorted = [{ t: 0, x: 0, y: 0, scale: 1 }, { t: 1, x: 1, y: 0, scale: 1 }, { t: 2, x: 0, y: 0, scale: 1 }];
  var shuffled = [sorted[2], sorted[0], sorted[1]];
  var pl = loadPlayer(easedProject(shuffled));
  [0.5, 1.5].forEach(function (t) {
    assert.ok(Math.abs(pl.trk(fns.channelsFromKeyframes(shuffled), t).x - fns.interpolateLinear(sorted, t).x) < 1e-9, 't=' + t);
  });
  assert.equal(shuffled[0].t, 2, 'the project array is not mutated');
});

test('trails are gated by reduced motion in renderStage', function () {
  assert.ok(/if \(Fx\.trails && !fxReducedMotion\(\)\)/.test(html));
});

test('hitPad keeps animating particles while the clock is stopped', function () {
  assert.ok(/function fxAnimateWhileAlive/.test(html));
  var hp = html.slice(html.indexOf('function hitPad'), html.indexOf('function hitPad') + 700);
  assert.ok(/fxAnimateWhileAlive\(\)/.test(hp));
});

/* ─────────────────────────────────────────────────────────────
   Living instrument core: channels, takes, history, gestures
   ───────────────────────────────────────────────────────────── */

function riKfs() {
  return [
    { t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 1, x: 0.5, y: 0.5, scale: 1 },
    { t: 2, x: 0.5, y: 0.5, scale: 1.8 }, { t: 3, x: 0.5, y: 0.5, scale: 0.6 },
    { t: 4, x: 0.5, y: 0.5, scale: 1 }, { t: 5, x: 0.5, y: 0.5, scale: 1 }
  ];
}
function xyTake(track, t0, t1, id) {
  var xs = [], ys = [];
  for (var i = 0; i <= 40; i++) {
    xs.push({ t: t0 + (t1 - t0) * i / 40, v: i / 40 });
    ys.push({ t: t0 + (t1 - t0) * i / 40, v: 0.2 });
  }
  return fns.makeTake(track, t0, t1, { x: xs, y: ys }, { id: id, minDt: 0.1, eps: 0.01 });
}
function baseFor(kfs) { return { v1: fns.channelsFromKeyframes(kfs), v2: fns.channelsFromKeyframes([]) }; }

test('channels: adding an x key leaves scale samples unchanged', function () {
  var ch = fns.channelsFromKeyframes(riKfs());
  var before = [0.5, 1.5, 2.5, 3.5].map(function (t) { return fns.sampleChannel(ch.scale, t, 1); });
  ch.x.push({ t: 2.5, v: 0.9 });
  ch.x.sort(function (a, b) { return a.t - b.t; });
  var after = [0.5, 1.5, 2.5, 3.5].map(function (t) { return fns.sampleChannel(ch.scale, t, 1); });
  assert.deepEqual(after, before);
  assert.ok(Math.abs(fns.sampleChannel(ch.x, 2.5, 0.5) - 0.9) < 1e-12);
});

test('channels: sampleChannel clamps ends, eases, and defaults when empty', function () {
  var ch = [{ t: 1, v: 2 }, { t: 2, v: 4, ease: 'easeIn' }, { t: 3, v: 0 }];
  assert.equal(fns.sampleChannel(ch, 0), 2);
  assert.equal(fns.sampleChannel(ch, 9), 0);
  assert.equal(fns.sampleChannel(ch, 1.5), 3);
  assert.equal(fns.sampleChannel([{ t: 1, v: 0, ease: 'easeIn' }, { t: 2, v: 1 }], 1.5), 0.25);
  assert.equal(fns.sampleChannel([], 1, 0.7), 0.7);
  assert.deepEqual(fns.sampleTrack(emptyTC(), 3), { x: 0.5, y: 0.5, scale: 1, rot: 0, alpha: 1 });
});
function emptyTC() { return { x: [], y: [], scale: [], rot: [], alpha: [] }; }

test('channels: channelsFromKeyframes copies ease and round-trips through keyframesFromChannels', function () {
  var kfs = [{ t: 0, x: 0.1, y: 0.2, scale: 1, ease: 'easeOut' }, { t: 2, x: 0.9, y: 0.4, scale: 2 }];
  var back = fns.keyframesFromChannels(fns.channelsFromKeyframes(kfs));
  assert.deepEqual(back, kfs);
  assert.deepEqual(fns.keyframesFromChannels(emptyTC()), []);
});

test('Riana A: x/y-only take keeps scale 1.8 at t=2 and 0.6 at t=3', function () {
  var base = baseFor(riKfs());
  var out = fns.composeChannels(base, [xyTake('v1', 0.5, 4.5, 'a')]);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.scale, 2, 1) - 1.8) < 1e-12);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.scale, 3, 1) - 0.6) < 1e-12);
  for (var t = 0; t <= 5; t += 0.137) {
    assert.equal(fns.sampleChannel(out.v1.scale, t, 1), fns.sampleChannel(base.v1.scale, t, 1), 'scale t=' + t);
  }
  assert.ok(Math.abs(fns.sampleChannel(out.v1.x, 1.5, 0.5) - 0.5) > 0.05, 'x is changed inside the interval');
  assert.ok(Math.abs(fns.sampleChannel(out.v1.x, 4.5, 0.5) - 1) < 1e-9, 'gesture end value kept');
});

test('take: outside [t0,t1] driven props are unchanged (beyond the 1 ms pin)', function () {
  var base = baseFor([{ t: 0, x: 0.2, y: 0.8, scale: 1 }, { t: 5, x: 0.8, y: 0.2, scale: 1 }]);
  var out = fns.composeChannels(base, [xyTake('v1', 1, 3, 'a')]);
  [0, 0.5, 0.998, 3.002, 4, 5, 6].forEach(function (t) {
    assert.ok(Math.abs(fns.sampleChannel(out.v1.x, t, 0.5) - fns.sampleChannel(base.v1.x, t, 0.5)) < 1e-9, 'x t=' + t);
    assert.ok(Math.abs(fns.sampleChannel(out.v1.y, t, 0.5) - fns.sampleChannel(base.v1.y, t, 0.5)) < 1e-9, 'y t=' + t);
  });
});

test('take: simultaneous takes on v1 and v2 are independent', function () {
  var base = { v1: fns.channelsFromKeyframes(riKfs()), v2: fns.channelsFromKeyframes([{ t: 0, x: 0.3, y: 0.3, scale: 1 }, { t: 5, x: 0.3, y: 0.3, scale: 1 }]) };
  var t1 = xyTake('v1', 1, 3, 'a'), t2 = xyTake('v2', 1, 3, 'b');
  var both = fns.composeChannels(base, [t1, t2]);
  var only1 = fns.composeChannels(base, [t1]);
  var only2 = fns.composeChannels(base, [t2]);
  assert.deepEqual(both.v1, only1.v1);
  assert.deepEqual(both.v2, only2.v2);
  assert.deepEqual(only1.v2, base.v2);
  assert.deepEqual(only2.v1, base.v1);
});

test('take: disabling restores the original curve exactly and base is not mutated', function () {
  var base = baseFor(riKfs());
  var snap = JSON.stringify(base);
  var tk = xyTake('v1', 0.5, 4.5, 'a');
  var on = fns.composeChannels(base, [tk]);
  tk.enabled = false;
  var off = fns.composeChannels(base, [tk]);
  assert.equal(JSON.stringify(off), snap);
  assert.notEqual(JSON.stringify(on), snap);
  assert.equal(JSON.stringify(base), snap);
});

test('take: a take only lists the props it drove; a scale take leaves x alone', function () {
  var tk = fns.makeTake('v1', 1, 2, { scale: [{ t: 1, v: 1 }, { t: 2, v: 2 }] }, { id: 's' });
  assert.deepEqual(Object.keys(tk.channels), ['scale']);
  var base = baseFor(riKfs());
  var out = fns.composeChannels(base, [tk]);
  assert.deepEqual(out.v1.x, base.v1.x);
  assert.deepEqual(out.v1.y, base.v1.y);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.scale, 2, 1) - 2) < 1e-9);
});

test('take: later take overrides an earlier one only inside its own interval', function () {
  var base = baseFor([{ t: 0, x: 0, y: 0.5, scale: 1 }, { t: 10, x: 0, y: 0.5, scale: 1 }]);
  var a = fns.makeTake('v1', 2, 6, { x: [{ t: 2, v: 0.4 }, { t: 6, v: 0.4 }] }, { id: 'a' });
  var b = fns.makeTake('v1', 4, 8, { x: [{ t: 4, v: 0.9 }, { t: 8, v: 0.9 }] }, { id: 'b' });
  var out = fns.composeChannels(base, [a, b]);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.x, 3, 0) - 0.4) < 1e-9);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.x, 6, 0) - 0.9) < 1e-9);
  assert.ok(Math.abs(fns.sampleChannel(out.v1.x, 9, 0)) < 1e-9);
});

test('simplifyKeyframes: a 60 ms gesture keeps its end point (2 keyframes)', function () {
  var s = fns.simplifyKeyframes([{ t: 2, x: 0.2, y: 0.3 }, { t: 2.06, x: 0.8, y: 0.3 }], 0.1, 0.01);
  assert.equal(s.length, 2);
  assert.equal(s[1].t, 2.06);
  assert.equal(s[1].x, 0.8);
});

test('simplifyChannel: keeps first and last, clamps range, drops junk', function () {
  var s = fns.simplifyChannel([{ t: 2, v: 0.2 }, { t: 2.06, v: 0.8 }], 0.1, 0.01, 'x');
  assert.deepEqual(s, [{ t: 2, v: 0.2 }, { t: 2.06, v: 0.8 }]);
  var c = fns.simplifyChannel([{ t: 0, v: -5 }, { t: 1, v: 9 }, { t: NaN, v: 1 }, { t: 2, v: Infinity }], 0, 0, 'alpha');
  assert.deepEqual(c, [{ t: 0, v: 0 }, { t: 1, v: 1 }]);
  var line = [];
  for (var i = 0; i <= 20; i++) line.push({ t: i * 0.1, v: i * 0.05 });
  assert.equal(fns.simplifyChannel(line, 0.05, 0.001, 'x').length, 2);
  assert.deepEqual(fns.simplifyChannel(null, 0, 0, 'x'), []);
});

test('history: push/undo/redo, redo cleared on push, limit, canUndo/canRedo', function () {
  var h = fns.createHistory(3);
  assert.equal(h.canUndo(), false);
  assert.equal(h.undo(), null);
  h.push('{"a":1}', 'one'); h.push('{"a":2}', 'two');
  assert.equal(h.canUndo(), true);
  assert.equal(h.undo(), '{"a":1}');
  assert.equal(h.canRedo(), true);
  assert.equal(h.redo(), '{"a":2}');
  h.undo();
  h.push('{"a":3}', 'three');
  assert.equal(h.canRedo(), false);
  assert.equal(h.redo(), null);
  h.push('{"a":4}', 'four'); h.push('{"a":5}', 'five');
  assert.deepEqual(h.labels(), ['three', 'four', 'five']);
  assert.equal(h.undo(), '{"a":4}');
  assert.equal(h.undo(), '{"a":3}');
  assert.equal(h.undo(), null);
  assert.equal(h.current(), '{"a":3}');
});

test('gestureProps: one pointer, pair mode, pinch scale and rotation', function () {
  assert.equal(fns.gestureProps([], 'pinch'), null);
  assert.deepEqual(fns.gestureProps([{ x: 0.3, y: 0.4 }], 'pinch'), { x: 0.3, y: 0.4 });
  assert.deepEqual(fns.gestureProps([{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.8 }], 'pair'),
    { v1: { x: 0.1, y: 0.2 }, v2: { x: 0.9, y: 0.8 } });
  var start = [{ x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 }];
  var g = fns.gestureProps([{ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }], 'pinch', start);
  assert.ok(Math.abs(g.scale - 2) < 1e-9);
  assert.ok(Math.abs(g.rot) < 1e-9);
  assert.equal(g.x, 0.3);
  var q = fns.gestureProps([{ x: 0.5, y: 0.4 }, { x: 0.5, y: 0.6 }], 'pinch', start);
  assert.ok(Math.abs(q.rot - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(q.scale - 1) < 1e-9);
});

test('gestureProps: rotation wraps without 2pi jumps', function () {
  var start = [{ x: 0, y: 0 }, { x: -1, y: 0.001 }]; // angle just under +PI
  var past = [{ x: 0, y: 0 }, { x: -1, y: -0.001 }];  // just past -PI
  var g = fns.gestureProps(past, 'pinch', start);
  assert.ok(Math.abs(g.rot) < 0.01, 'small delta across the seam, got ' + g.rot);
  var cont = fns.gestureProps(past, 'pinch', [{ x: 0, y: 0 }, { x: 1, y: 0 }], Math.PI - 0.01);
  assert.ok(Math.abs(cont.rot - Math.PI) < 0.05, 'continues near prevRot, got ' + cont.rot);
  var cont2 = fns.gestureProps([{ x: 0, y: 0 }, { x: -1, y: -0.2 }], 'pinch', [{ x: 0, y: 0 }, { x: 1, y: 0 }], Math.PI - 0.01);
  assert.ok(cont2.rot > Math.PI, 'unwrapped past PI, got ' + cont2.rot);
});

test('validateProject: old docs without channels/takes still validate', function () {
  assert.equal(validateProject(minimalProject()).ok, true);
});

test('validateProject: valid channels and takes are accepted', function () {
  var p = minimalProject();
  p.channels = { v1: { x: [{ t: 0, v: 0.1 }, { t: 1, v: 0.9, ease: 'easeIn' }], alpha: [{ t: 0, v: 1 }] }, v2: { scale: [] } };
  p.takes = [{ id: 't1', label: 'Take 1', track: 'v1', t0: 1, t1: 2, enabled: true, channels: { x: [{ t: 1, v: 0.5 }], rot: [{ t: 1, v: 3 }] } }];
  var r = validateProject(p);
  assert.equal(r.ok, true, r.errors.join(' | '));
});

test('validateProject: bad channels and takes are rejected', function () {
  function bad(mut) {
    var p = minimalProject();
    p.takes = [{ id: 't1', label: 'L', track: 'v1', t0: 1, t1: 2, enabled: true, channels: { x: [{ t: 1, v: 0.5 }] } }];
    p.channels = { v1: { x: [{ t: 0, v: 0.1 }] } };
    mut(p);
    return validateProject(p).ok;
  }
  assert.equal(bad(function () {}), true);
  assert.equal(bad(function (p) { p.channels = []; }), false);
  assert.equal(bad(function (p) { p.channels.v1.zoom = []; }), false);
  assert.equal(bad(function (p) { p.channels.v1.x[0].v = NaN; }), false);
  assert.equal(bad(function (p) { p.channels.v1.x[0].t = 'a'; }), false);
  assert.equal(bad(function (p) { p.channels.v1.alpha = [{ t: 0, v: 1.5 }]; }), false);
  assert.equal(bad(function (p) { p.channels.v1.x[0].ease = 'wobble'; }), false);
  assert.equal(bad(function (p) { p.takes = {}; }), false);
  assert.equal(bad(function (p) { p.takes[0].t0 = 3; }), false);
  assert.equal(bad(function (p) { p.takes[0].enabled = 'yes'; }), false);
  assert.equal(bad(function (p) { p.takes[0].track = 'v3'; }), false);
  assert.equal(bad(function (p) { p.takes[0].id = 5; }), false);
  assert.equal(bad(function (p) { p.takes[0].label = null; }), false);
  assert.equal(bad(function (p) { p.takes[0].channels.x[0].v = Infinity; }), false);
});

/* ── FEAT-003: wiring (pure helpers + static source checks) ── */

function sceneKfs() {
  return [
    { t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 2, x: 0.5, y: 0.5, scale: 1.8 },
    { t: 4, x: 0.5, y: 0.5, scale: 1 }
  ];
}

test('two simultaneous finger takes stay independent; an x/y take leaves scale alone', function () {
  var base = { v1: fns.channelsFromKeyframes(sceneKfs()), v2: fns.channelsFromKeyframes(sceneKfs()) };
  var xs = [{ t: 1, v: 0.1 }, { t: 1.5, v: 0.4 }, { t: 3, v: 0.9 }];
  var ys = [{ t: 1, v: 0.2 }, { t: 1.5, v: 0.2 }, { t: 3, v: 0.2 }];
  var a = fns.makeTake('v1', 1, 3, { x: xs, y: ys }, { id: 'take-1', minDt: 0.1 });
  var b = fns.makeTake('v2', 1.2, 3.1, { x: xs.map(function (p) { return { t: p.t + 0.1, v: 1 - p.v }; }), y: ys.map(function (p) { return { t: p.t + 0.1, v: 0.7 }; }) }, { id: 'take-2', minDt: 0.1 });
  var both = fns.composeChannels(base, [a, b]);
  var onlyA = fns.composeChannels(base, [a]);
  assert.deepEqual(both.v1, onlyA.v1, 'second finger does not change v1');
  assert.ok(Math.abs(fns.sampleChannel(both.v2.x, 3.1, 0.5) - 0.1) < 1e-9, 'v2 take present');
  assert.ok(Math.abs(fns.sampleChannel(both.v1.x, 3, 0.5) - 0.9) < 1e-9, 'v1 take present');
  assert.equal(both.v1.scale.length, base.v1.scale.length);
  assert.ok(Math.abs(fns.sampleChannel(both.v1.scale, 2, 1) - 1.8) < 1e-9, 'scale unchanged by x/y take');
  assert.ok(Math.abs(fns.sampleChannel(both.v2.scale, 2, 1) - 1.8) < 1e-9);
});

test('undo then redo restores takes and effective curves exactly', function () {
  var base = { v1: fns.channelsFromKeyframes(sceneKfs()), v2: fns.channelsFromKeyframes(sceneKfs()) };
  var h = fns.createHistory(10);
  var takes = [];
  function snap() { return JSON.stringify({ channels: base, takes: takes }); }
  h.push(snap(), 'Baseline');
  takes = takes.concat([fns.makeTake('v1', 1, 3, { x: [{ t: 1, v: 0 }, { t: 3, v: 1 }] }, { id: 'take-1', minDt: 0.1 })]);
  h.push(snap(), 'Add take 1');
  takes = takes.concat([fns.makeTake('v1', 2, 3.5, { rot: [{ t: 2, v: 0 }, { t: 3.5, v: 2 }] }, { id: 'take-2', minDt: 0.1 })]);
  h.push(snap(), 'Add take 2');
  var eff = JSON.stringify(fns.composeChannels(base, takes));
  var s1 = JSON.parse(h.undo()), s0 = JSON.parse(h.undo());
  assert.equal(s1.takes.length, 1);
  assert.equal(s0.takes.length, 0);
  assert.deepEqual(fns.composeChannels(s0.channels, s0.takes), fns.composeChannels(base, []));
  h.redo();
  var s2 = JSON.parse(h.redo());
  assert.equal(JSON.stringify(fns.composeChannels(s2.channels, s2.takes)), eff);
  assert.equal(h.redo(), null);
});

test('table edits write only the edited property into the base channels', function () {
  var tc = fns.channelsFromKeyframes(sceneKfs());
  fns.editChannelKey(tc, 'x', 2, 0.9);
  assert.equal(tc.x[1].v, 0.9);
  assert.equal(tc.y[1].v, 0.5);
  assert.equal(tc.scale[1].v, 1.8);
  fns.editChannelKey(tc, 'x', 3, 0.2);          // new key time for x only
  assert.equal(tc.x.length, 4);
  assert.equal(tc.y.length, 3);
  fns.moveTrackKeys(tc, 4, 5);
  assert.equal(tc.x[3].t, 5); assert.equal(tc.scale[2].t, 5);
  fns.removeTrackKeys(tc, 2);
  assert.ok(tc.x.every(function (k) { return k.t !== 2; }) && tc.scale.length === 2);
  var tc2 = fns.channelsFromKeyframes(sceneKfs());
  fns.setTrackEase(tc2, 2, 'easeIn');
  assert.equal(tc2.scale[1].ease, 'easeIn');
  fns.setTrackEase(tc2, 2, 'linear');
  assert.equal(tc2.scale[1].ease, undefined);
});

test('project with channels and takes round-trips; keyframes-only project still opens', function () {
  var p = minimalProject();
  var base = { v1: fns.channelsFromKeyframes(p.keyframes.v1), v2: fns.channelsFromKeyframes(p.keyframes.v2) };
  var take = fns.makeTake('v1', 0.5, 1, { x: [{ t: 0.5, v: 0.1 }, { t: 1, v: 0.9 }] }, { id: 'take-1' });
  p.channels = base; p.takes = [take];
  var back = JSON.parse(JSON.stringify(p));
  assert.equal(validateProject(back).ok, true, validateProject(back).errors.join('|'));
  assert.deepEqual(back.takes, p.takes);
  var legacy = minimalProject();
  assert.equal(validateProject(legacy).ok, true);
  assert.deepEqual(fns.channelsFromKeyframes(legacy.keyframes.v1).x.map(function (k) { return k.t; }), legacy.keyframes.v1.map(function (k) { return k.t; }));
});

var appHtml = readText(path.join(__dirname, 'index.html'));

test('static: Open validates before any state mutation, one Ctor, takes/undo markup labelled', function () {
  // Open now calls loadProjectObject (validate) which calls applyProject (pause, then mutate).
  var openAt = appHtml.indexOf('function loadProjectObject');
  var valAt = appHtml.indexOf('validateProject(obj)', openAt);
  assert.ok(appHtml.indexOf("replaceProject(obj, 'Open project')", appHtml.indexOf("getElementById('open-file-input').addEventListener('change'")) > 0);
  assert.ok(/loadProjectObject\(obj, label\)/.test(appHtml.slice(appHtml.indexOf('function replaceProject'), appHtml.indexOf('function loadProjectObject'))), 'replaceProject loads through loadProjectObject');
  var mutAt = appHtml.indexOf('State.channels = {', openAt);
  var mutBpm = appHtml.indexOf('State.bpm = obj.bpm', openAt);
  assert.ok(openAt > 0 && valAt > openAt && valAt < mutAt && valAt < mutBpm);
  assert.equal((appHtml.match(/new Ctor\(/g) || []).length, 1);
  assert.match(appHtml, /id="btn-undo"[^>]*aria-label="[^"]+"/);
  assert.match(appHtml, /id="btn-redo"[^>]*aria-label="[^"]+"/);
  assert.match(appHtml, /id="btn-bake-takes"[^>]*aria-label="[^"]+"/);
  assert.match(appHtml, /id="takes-list" aria-label="Takes"/);
  assert.match(appHtml, /<option value="pair">Both fingers \(V1\+V2\)<\/option>/);
  assert.match(appHtml, /<option value="pinch">V1 pinch \(scale\+rotate\)<\/option>/);
  assert.match(appHtml, /draftSceneText: document\.getElementById\('scene-editor'\)\.value/);
  assert.equal(/https?:\/\/(?!www\.w3\.org)/.test(appHtml.slice(appHtml.indexOf('<script>'))), false, 'no external URLs in script');
});

test('static: renderers sample effective channels and apply rotation and alpha', function () {
  assert.match(appHtml, /sampleTrack\(State\.effective\.v1, t\)/);
  assert.match(appHtml, /ctx\.rotate\(pos\.rot\)/);
  assert.match(appHtml, /ctx\.globalAlpha = pos\.alpha/);
  assert.equal(/function commitCapture/.test(appHtml), false, 'old destructive commit removed');
});


/* ─────────────────────────────────────────────────────────────
   FEAT-004: media, look, transitions, reproducible player
   ───────────────────────────────────────────────────────────── */

var PNG_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function pngMedia() { return { type: 'image', mime: 'image/png', name: 'dot.png', dataUri: PNG_URI }; }

test('validateMedia accepts an embedded image and rejects external or mismatched entries', function () {
  assert.equal(fns.validateMedia(pngMedia()).ok, true);
  var bad = [
    { dataUri: 'http://example.com/a.png' }, { dataUri: 'https://example.com/a.png' },
    { dataUri: 'file:///etc/passwd' }, { dataUri: 'blob:null/abc' },
    { dataUri: 'data:text/html;base64,PGI+' }, { dataUri: 'data:image/png,rawtext' },
    { mime: 'image/jpeg' }, { type: 'video' }, { type: 'audio' }, { name: 5 }
  ];
  bad.forEach(function (patch) {
    var m = pngMedia();
    Object.keys(patch).forEach(function (k) { m[k] = patch[k]; });
    assert.equal(fns.validateMedia(m).ok, false, JSON.stringify(patch));
  });
  assert.equal(fns.validateMedia(null).ok, false);
});

test('validateMedia enforces the size cap on decoded bytes', function () {
  var okBody = 'A'.repeat(4 * 1000);
  var big = 'A'.repeat(Math.ceil(fns.MEDIA_MAX_BYTES / 3) * 4 + 4);
  assert.equal(fns.dataUriBytes('data:image/png;base64,' + okBody), 3000);
  assert.equal(fns.validateMedia({ type: 'image', mime: 'image/png', name: 'a', dataUri: 'data:image/png;base64,' + okBody }).ok, true);
  assert.equal(fns.validateMedia({ type: 'image', mime: 'image/png', name: 'a', dataUri: 'data:image/png;base64,' + big }).ok, false);
});

test('packMedia omits invalid or oversize clips and says which', function () {
  var big = { type: 'video', mime: 'video/mp4', name: 'huge.mp4', dataUri: 'data:video/mp4;base64,' + 'A'.repeat(Math.ceil(fns.MEDIA_MAX_BYTES / 3) * 4 + 4) };
  var r = fns.packMedia({ v1: pngMedia(), v2: big });
  assert.deepEqual(Object.keys(r.media), ['v1']);
  assert.equal(r.omitted.length, 1);
  assert.match(r.omitted[0], /V2 "huge\.mp4" was not saved/);
  assert.equal(fns.packMedia({ v1: null, v2: null }).media, null);
});

test('document with embedded media round-trips through JSON and an http entry is rejected without mutation', function () {
  var doc = minimalProject();
  doc.media = { v1: pngMedia() };
  var back = JSON.parse(JSON.stringify(doc));
  assert.equal(validateProject(back).ok, true);
  assert.deepEqual(back.media.v1, pngMedia());
  var evil = minimalProject();
  evil.media = { v1: { type: 'image', mime: 'image/png', name: 'x', dataUri: 'http://evil.example/x.png' } };
  var before = JSON.stringify(evil);
  var r = validateProject(evil);
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /media\.v1/);
  assert.equal(JSON.stringify(evil), before);
  var notObj = minimalProject(); notObj.media = 3;
  assert.equal(validateProject(notObj).ok, false);
});

test('old documents without media, look or transition still validate; bad values do not', function () {
  assert.equal(validateProject(minimalProject()).ok, true);
  var p = minimalProject();
  p.look = { v1: { mask: 'star', blend: 'screen' }, v2: {} };
  p.shots[0].transition = 'iris';
  assert.equal(validateProject(p).ok, true);
  var cases = [
    function (q) { q.look = { v1: { mask: 'hexagon' } }; },
    function (q) { q.look = { v2: { blend: 'burn' } }; },
    function (q) { q.look = []; },
    function (q) { q.shots[0].transition = 'spin'; }
  ];
  cases.forEach(function (c, i) {
    var q = minimalProject(); c(q);
    assert.equal(validateProject(q).ok, false, 'case ' + i);
  });
});

function threeShots() {
  return [
    { index: 0, type: 'A', duration: 2, text: 'a', start: 0 },
    { index: 1, type: 'B', duration: 0.25, text: 'b', start: 2, transition: 'wipe' },
    { index: 2, type: 'C', duration: 2, text: 'c', start: 2.25, transition: 'iris' }
  ];
}

test('transitionAt window boundaries', function () {
  var sh = threeShots();
  var r = fns.transitionAt(1.5, sh);          // window start of shot 1: u = 0
  assert.deepEqual([r.kind, r.u, r.fromIndex, r.toIndex], ['wipe', 0, 0, 1]);
  r = fns.transitionAt(1.75, sh);
  assert.equal(r.kind, 'wipe'); assert.ok(Math.abs(r.u - 0.5) < 1e-12);
  r = fns.transitionAt(2, sh);                // at the start the window is over
  assert.deepEqual([r.kind, r.u, r.fromIndex, r.toIndex], ['iris', 0, 1, 2]); // short shot: next window opens here
  r = fns.transitionAt(2.25, sh);
  assert.deepEqual([r.kind, r.u, r.fromIndex, r.toIndex], ['none', 1, 2, 2]);
  r = fns.transitionAt(1.4999, sh);
  assert.equal(r.kind, 'none'); assert.equal(r.toIndex, 0);
  // previous shot shorter than 0.5 s: window is its duration
  r = fns.transitionAt(2.125, sh);
  assert.equal(r.kind, 'iris'); assert.ok(Math.abs(r.u - 0.5) < 1e-12); assert.equal(r.toIndex, 2);
  // default transition is cut, first shot has none, empty list is safe
  var s2 = threeShots(); delete s2[1].transition;
  assert.equal(fns.transitionAt(1.8, s2).kind, 'cut');
  assert.equal(fns.transitionAt(0, sh).kind, 'none');
  assert.equal(fns.transitionAt(3, []).kind, 'none');
});

test('carryTransitions keeps a transition only when the shot is unchanged', function () {
  var old = threeShots();
  var fresh = [
    { index: 0, type: 'A', duration: 2, text: 'a', start: 0 },
    { index: 1, type: 'B', duration: 0.25, text: 'b', start: 2 },
    { index: 2, type: 'C', duration: 2, text: 'edited', start: 2.25 }
  ];
  fns.carryTransitions(old, fresh);
  assert.equal(fresh[1].transition, 'wipe');
  assert.equal(fresh[2].transition, undefined);
});

function richProject() {
  var p = minimalProject();
  p.shots = threeShots();
  p.keyframes = { v1: [], v2: [] };
  p.channels = {
    v1: { x: [{ t: 0, v: 0.1 }, { t: 1, v: 0.9, ease: 'easeInOut' }, { t: 3, v: 0.2, ease: 'bounce' }, { t: 4, v: 0.7, ease: 'easeOut' }], y: [{ t: 0, v: 0.5 }, { t: 4, v: 0.3, ease: 'easeIn' }],
      scale: [{ t: 0, v: 1 }, { t: 2, v: 2 }], rot: [{ t: 0.5, v: 0 }, { t: 3.5, v: 3 }], alpha: [{ t: 1, v: 1 }, { t: 2, v: 0.2 }] },
    v2: { x: [{ t: 0, v: 0.3 }], y: [], scale: [], rot: [], alpha: [] }
  };
  p.takes = [{ id: 'take-1', label: 'T', track: 'v1', enabled: true, t0: 1, t1: 2, channels: { x: [{ t: 1, v: 0.4 }, { t: 1.5, v: 0.8 }, { t: 2, v: 0.5 }] } }];
  p.keyframes = { v1: fns.keyframesFromChannels(p.channels.v1), v2: fns.keyframesFromChannels(p.channels.v2) };
  p.look = { v1: { mask: 'circle', blend: 'screen' }, v2: { mask: 'stripes', blend: 'multiply' } };
  p.media = { v1: pngMedia() };
  return p;
}

test('player sampler matches sampleTrack and transitionAt at 200 times', function () {
  var P = richProject();
  var eff = fns.composeChannels(P.channels, P.takes);
  var pl = new Function(fns.PLAYER_SAMPLER + '\nreturn { trk: trk, trn: trn };')();
  assert.equal(validateProject(P).ok, true, validateProject(P).errors.join(' '));
  ['v1', 'v2'].forEach(function (k) {
    for (var i = 0; i < 200; i++) {
      var t = -0.5 + i * (5.5 / 199);
      var a = pl.trk(eff[k], t), b = fns.sampleTrack(eff[k], t);
      ['x', 'y', 'scale', 'rot', 'alpha'].forEach(function (f) {
        assert.ok(Math.abs(a[f] - b[f]) <= 1e-9, k + ' ' + f + ' at ' + t + ': ' + a[f] + ' vs ' + b[f]);
      });
    }
  });
  for (var j = 0; j < 200; j++) {
    var tt = -0.2 + j * (4.8 / 199);
    var ta = pl.trn(tt, P.shots), tb = fns.transitionAt(tt, P.shots);
    assert.deepEqual(ta, tb, 'transition at ' + tt);
  }
});

test('exported player is deterministic, effective, offline and seeded', function () {
  var P = richProject();
  var before = JSON.stringify(P);
  var h1 = fns.buildPlayerHtml(P), h2 = fns.buildPlayerHtml(JSON.parse(before));
  assert.equal(h1, h2, 'byte-identical');
  assert.equal(JSON.stringify(P), before, 'input not mutated');
  assert.equal(/https?:/i.test(h1), false, 'no http(s) URL');
  assert.equal(/Math\.random|Date\.now|new Date/.test(fns.PLAYER_SCRIPT), false, 'no nondeterminism in player');
  assert.match(fns.PLAYER_SCRIPT, /seed=12345/);
  // takes are composed into the exported channels and dropped as a layer
  var m = /var PROJECT=(.*?);\n/.exec(h1);
  var exp = JSON.parse(m[1].replace(/\\u002f/g, '/'));
  assert.deepEqual(exp.takes, []);
  assert.deepEqual(exp.channels, JSON.parse(JSON.stringify(fns.composeChannels(P.channels, P.takes))));
  assert.notDeepEqual(exp.channels.v1.x, P.channels.v1.x);
  assert.equal(exp.media.v1.dataUri, PNG_URI);
  assert.equal(exp.look.v1.mask, 'circle');
  assert.equal(exp.shots[1].transition, 'wipe');
  // audio only starts in the Play handler
  assert.equal((fns.PLAYER_SCRIPT.match(/new AC\(\)/g) || []).length, 1);
  assert.ok(fns.PLAYER_SCRIPT.indexOf('new AC()') > fns.PLAYER_SCRIPT.indexOf('btn.onclick'));
  assert.throws(function () { var q = richProject(); q.media.v1.dataUri = 'http://x/y.png'; fns.buildPlayerHtml(q); });
});

test('player script parses and index.html has no external URLs', function () {
  new Function(fns.PLAYER_SCRIPT); // syntax only
  var scriptPart = html.slice(html.indexOf('<script>'));
  assert.equal(/https?:\/\//i.test(scriptPart), false, 'no URL in app script');
  assert.equal(/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html), false, 'no external src/href');
  assert.equal(/@import|url\(\s*["']?https?:/i.test(html), false, 'no external CSS');
});

/* ── FEAT-005: the piece, Play the piece, welcome dialog ── */

var composition = require('./examples/build_composition.cjs');
var PIECE_FILE = path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json');
var PLAYER_FILE = path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.player.html');

test('piece: stage.json validates and is regenerated byte-identically by build_composition.cjs', function () {
  var onDisk = readText(PIECE_FILE);
  var doc = JSON.parse(onDisk);
  var v = validateProject(doc);
  assert.deepEqual(v.errors, []);
  assert.equal(v.ok, true);
  var b1 = composition.build(), b2 = composition.build();
  assert.equal(b1.json, onDisk);
  assert.equal(b2.json, b1.json);
  assert.equal(totalDuration(doc.shots), 36);
  assert.equal(doc.shots.length, 6);
  assert.deepEqual(doc.shots.map(function (s) { return s.transition || null; }).filter(Boolean).sort(), ['fade', 'fade', 'iris', 'wipe', 'wipe']);
  assert.equal(doc.look.v2.mask, 'circle');
  assert.equal(doc.fx.palette, 'ice');
  assert.ok(doc.takes.length >= 3 && doc.overlayStrokes.length > 10);
  assert.ok(doc.takes.every(function (t) { return t.enabled === true && t.channels; }));
  assert.equal(doc.draftSceneText, doc.sceneText);
});

test('piece: embedded copy in index.html equals the examples file', function () {
  var a = html.indexOf(composition.PIECE_BEGIN), e = html.indexOf(composition.PIECE_END);
  assert.ok(a !== -1 && e > a);
  var block = html.slice(a, e + composition.PIECE_END.length);
  var m = /var PIECE_JSON = ([\s\S]*);\n\/\* PIECE_END \*\/$/.exec(block);
  assert.ok(m, 'embedded literal found');
  var embedded = JSON.parse(m[1]);
  assert.deepEqual(embedded, JSON.parse(readText(PIECE_FILE)));
  assert.equal(validateProject(embedded).ok, true);
  assert.equal(block, composition.embedBlock(null, fns, embedded));
});

test('piece: exported player is deterministic, offline and equals the checked-in player.html', function () {
  var doc = JSON.parse(readText(PIECE_FILE));
  var h1 = fns.buildPlayerHtml(doc), h2 = fns.buildPlayerHtml(JSON.parse(JSON.stringify(doc)));
  assert.equal(h1, h2);
  assert.equal(h1, readText(PLAYER_FILE));
  assert.equal(/https?:|\/\/[a-z0-9.-]+\.[a-z]{2,}|<script[^>]*\ssrc=|<link\b|@import|fetch\(|XMLHttpRequest/i.test(h1), false);
  assert.equal(/Math\.random/.test(h1), false);
  assert.equal(/autoplay/i.test(h1), false);
});

test('piece: index.html has no external URLs and keeps a single new Ctor(', function () {
  var m = html.match(/<script>([\s\S]*)<\/script>/);
  assert.equal((m[1].match(/new Ctor\(/g) || []).length, 1);
  assert.equal(/https?:\/\//.test(html), false);
});

test('Play the piece and welcome dialog exist with aria attributes', function () {
  assert.ok(/id="btn-play-piece"[^>]*aria-label="Play the piece/.test(html));
  assert.ok(/id="welcome"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="welcome-title"/.test(html));
  assert.ok(/id="welcome"[^>]*\shidden/.test(html));
  // welcome reduced to two buttons; Perform and tour live elsewhere (Round: subtraction)
  ['welcome-play', 'welcome-empty', 'welcome-title', 'welcome-desc'].forEach(function (id) {
    assert.ok(html.indexOf('id="' + id + '"') !== -1, id);
  });
  assert.ok(html.indexOf('Play a demo</button>') !== -1);
  assert.ok(html.indexOf('Perform (open the instrument)') === -1); // removed from welcome on purpose
  assert.ok(html.indexOf('id="btn-tour"') !== -1); // tour stays reachable in the toolbar
  assert.ok(/prefers-reduced-motion: no-preference\) \{ #welcome-box/.test(html));
  var m = html.match(/<script>([\s\S]*)<\/script>/)[1];
  assert.ok(/e\.key === 'Escape'/.test(m.slice(m.indexOf('function showWelcome'))));
  assert.ok(m.indexOf('showWelcome();') > m.indexOf("document.getElementById('audio-prompt').style.display = 'none'"));
  // the dialog itself never starts audio or the transport
  var wel = m.slice(m.indexOf('function showWelcome'), m.indexOf('function downloadBlob'));
  assert.equal(/audioStarter|AudioContext|Clock\.play|btn-play'\)\.click/.test(wel.slice(0, wel.indexOf('welcome-play'))), false);
});

test('Open and Play the piece share applyProject; validate runs before pause and mutation', function () {
  var m = html.match(/<script>([\s\S]*)<\/script>/)[1];
  var load = m.slice(m.indexOf('function loadProjectObject'), m.indexOf('function applyProject'));
  assert.ok(load.indexOf('validateProject(obj)') !== -1 && load.indexOf('validateProject(obj)') < load.indexOf('applyProject(obj)'));
  var apply = m.slice(m.indexOf('function applyProject'), m.indexOf("document.getElementById('btn-open')"));
  var iPause = apply.indexOf('Clock.pause()'), iDiscard = apply.indexOf("discardClip('clipV1')"), iBpm = apply.indexOf('State.bpm = obj.bpm');
  assert.ok(iPause !== -1 && iPause < iDiscard && iDiscard < iBpm);
  assert.equal(apply.indexOf('validateProject'), -1);
  var open = m.slice(m.indexOf("getElementById('open-file-input').addEventListener"), m.indexOf('function applyProject') > 0 ? m.length : 0);
  assert.ok(open.indexOf("replaceProject(obj, 'Open project')") !== -1);
  assert.ok(m.indexOf("replaceProject(doc, 'Play the piece'") !== -1);
  assert.ok(m.slice(m.indexOf('function replaceProject'), m.indexOf('function loadProjectObject')).indexOf('loadProjectObject(obj, label)') !== -1);
});

test('tour ends with the Play the piece step', function () {
  var last = fns.TOUR_STEPS[fns.TOUR_STEPS.length - 1];
  assert.equal(last.target, 'btn-play-piece');
  assert.ok(/Step 6 of 6/.test(last.caption));
});

/* ─────────────────────────────────────────────────────────────
   REVIEW FIXES (2026-12-03-171700)
   ───────────────────────────────────────────────────────────── */

test('composeChannels: an eased base curve stays close to itself outside a take', function () {
  var base = { v1: { x: [{ t: 0, v: 0, ease: 'easeOut' }, { t: 10, v: 1 }], y: [], scale: [], rot: [], alpha: [] }, v2: {} };
  var take = { id: 'a', label: 'a', track: 'v1', enabled: true, t0: 5, t1: 6, channels: { x: [{ t: 5, v: 0.9 }, { t: 6, v: 0.95 }] } };
  var out = fns.composeChannels(base, [take]);
  [0.5, 1, 2, 3, 4, 7, 8, 9].forEach(function (t) {
    var want = fns.sampleChannel(base.v1.x, t, 0.5), got = fns.sampleChannel(out.v1.x, t, 0.5);
    assert.ok(Math.abs(want - got) < 0.01, 'x at t=' + t + ' expected ' + want + ' got ' + got);
  });
  assert.equal(base.v1.x[0].ease, 'easeOut', 'base is not mutated');
  assert.equal(base.v1.x.length, 2, 'base is not mutated');
});

test('normalizeTrackChannels sorts, de-duplicates and clamps channel data from a file', function () {
  var out = fns.normalizeTrackChannels({
    x: [{ t: 5, v: 1 }, { t: 0, v: 0 }],
    scale: [{ t: 1, v: -3 }, { t: 1, v: 99 }, { t: 0, v: 1 }],
    rot: [{ t: 0, v: 1e9 }]
  });
  assert.deepEqual(out.x.map(function (k) { return k.t; }), [0, 5]);
  assert.ok(Math.abs(fns.sampleChannel(out.x, 2.5, 0) - 0.5) < 1e-9);
  assert.deepEqual(out.scale, [{ t: 0, v: 1 }, { t: 1, v: 4 }], 'later duplicate wins, clamped to 4');
  assert.equal(out.rot[0].v, 100);
  assert.deepEqual(out.y, []);
});

test('kfRowState marks take-only keys and take-covered properties', function () {
  var base = { v1: { x: [{ t: 0, v: 0 }, { t: 10, v: 1 }], y: [], scale: [], rot: [], alpha: [] } };
  var takes = [{ enabled: true, track: 'v1', t0: 4, t1: 6, channels: { x: [{ t: 4, v: 0 }, { t: 5, v: 1 }] } }];
  var onTake = fns.kfRowState(base, takes, 'v1', 5);
  assert.equal(onTake.baseKey, false);
  assert.equal(onTake.covered.x, true);
  assert.equal(onTake.covered.y, false);
  var onBase = fns.kfRowState(base, takes, 'v1', 0);
  assert.equal(onBase.baseKey, true);
  assert.equal(onBase.covered.x, false);
  takes[0].enabled = false;
  assert.equal(fns.kfRowState(base, takes, 'v1', 5).covered.x, false);
  assert.equal(fns.baseKeyTimes(base.v1), 2);
});

test('seedChannelStart makes the first Spin or Fade edit a ramp from t=0', function () {
  var tc = { x: [], y: [], scale: [], rot: [], alpha: [] };
  fns.seedChannelStart(tc, 'alpha');
  fns.editChannelKey(tc, 'alpha', 2, 0.2);
  assert.equal(fns.sampleChannel(tc.alpha, 0, 1), 1);
  assert.ok(Math.abs(fns.sampleChannel(tc.alpha, 1, 1) - 0.6) < 1e-9);
  fns.seedChannelStart(tc, 'alpha');
  assert.equal(tc.alpha.length, 2, 'a channel that already has keys is left alone');
});

/* ─────────────────────────────────────────────────────────────
   Round 4 (task-stage-between): note recorder, adaptive take split,
   take normalisation, interrupted gestures
   ───────────────────────────────────────────────────────────── */

function srcOf(name) {
  var i = html.indexOf('function ' + name + '(');
  if (i === -1) throw new Error(name + ' not found');
  var depth = 0;
  for (var k = html.indexOf('{', i); k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}') { depth--; if (depth === 0) return html.slice(i, k + 1); }
  }
  throw new Error(name + ' unbalanced');
}

/* ── adaptive take split ── */

function maxSplitError(name, a, b) {
  var arr = [{ t: 0, v: a, ease: name }, { t: 10, v: b }];
  var orig = [{ t: 0, v: a, ease: name }, { t: 10, v: b }];
  fns.flattenEasedSegmentAt(arr, 5);
  var max = 0;
  for (var i = 0; i <= 5000; i++) {
    var t = i * 10 / 5000;
    max = Math.max(max, Math.abs(fns.sampleChannel(arr, t, 0) - fns.sampleChannel(orig, t, 0)));
  }
  return { keys: arr.length - 2, max: max, arr: arr };
}

test('take split: every ease stays within 0.2% of the segment range, with fewer keys than the old fixed 31', function () {
  fns.EASE_NAMES.forEach(function (n) {
    [[0, 1], [0.2, 0.9], [3, -5]].forEach(function (ab) {
      var r = maxSplitError(n, ab[0], ab[1]);
      var range = Math.abs(ab[1] - ab[0]);
      assert.ok(r.max <= 0.002 * range + 1e-9, n + ' error ' + r.max + ' exceeds 0.2% of range ' + range);
      if (n === 'linear') assert.equal(r.keys, 0);
      else if (n === 'bounce') assert.ok(r.keys <= 32, 'bounce adds ' + r.keys + ' keys (its kinks need about 32 at 0.2%)');
      else assert.ok(r.keys < 32 && r.keys >= 1, n + ' adds ' + r.keys + ' keys');
    });
  });
  var counts = {};
  fns.EASE_NAMES.forEach(function (n) { counts[n] = maxSplitError(n, 0, 1).keys; });
  assert.ok(counts.easeIn < 16 && counts.easeOut < 16 && counts.easeInOut < 20, JSON.stringify(counts));
});

test('take split: flat segment drops the ease without adding keys; linear segment and a pin on a key are untouched', function () {
  var flat = [{ t: 0, v: 0.4, ease: 'easeIn' }, { t: 10, v: 0.4 }];
  fns.flattenEasedSegmentAt(flat, 5);
  assert.deepEqual(flat, [{ t: 0, v: 0.4 }, { t: 10, v: 0.4 }]);
  var lin = [{ t: 0, v: 0, ease: 'linear' }, { t: 10, v: 1 }];
  fns.flattenEasedSegmentAt(lin, 5);
  assert.equal(lin.length, 2);
  var onKey = [{ t: 0, v: 0, ease: 'easeIn' }, { t: 10, v: 1 }];
  fns.flattenEasedSegmentAt(onKey, 10);
  fns.flattenEasedSegmentAt(onKey, 0);
  assert.equal(onKey.length, 2);
  assert.equal(onKey[0].ease, 'easeIn');
});

test('take split: composing a take inside an eased segment keeps the curve outside the take within tolerance', function () {
  var base = { v1: fns.channelsFromKeyframes([{ t: 0, x: 0, y: 0, scale: 1, ease: 'easeInOut' }, { t: 10, x: 1, y: 0, scale: 1 }]),
               v2: fns.channelsFromKeyframes([]) };
  var take = fns.makeTake('v1', 4, 6, { x: [{ t: 4, v: 0.9 }, { t: 6, v: 0.9 }] }, { id: 'a' });
  var out = fns.composeChannels(base, [take]);
  assert.ok(out.v1.x.length < 20, 'keys: ' + out.v1.x.length + ' (was about 32 before)');
  for (var i = 0; i <= 100; i++) {
    var t = i / 10;
    if (t >= 3.9 && t <= 6.1) continue;
    assert.ok(Math.abs(fns.sampleChannel(out.v1.x, t, 0) - fns.sampleChannel(base.v1.x, t, 0)) <= 0.002 + 1e-9, 'at t=' + t);
  }
});

test('keyframe table shows the base ease for a base key even when the effective curve flattened it', function () {
  var base = { v1: fns.channelsFromKeyframes([{ t: 0, x: 0, y: 0, scale: 1, ease: 'easeOut' }, { t: 10, x: 1, y: 0, scale: 1 }]), v2: fns.channelsFromKeyframes([]) };
  var flat = [{ t: 4, v: 0.9 }, { t: 6, v: 0.9 }];
  var take = fns.makeTake('v1', 4, 6, { x: flat, y: flat, scale: flat }, { id: 'a' });
  var eff = fns.composeChannels(base, [take]);
  var kf0 = fns.keyframesFromChannels(eff.v1)[0];
  assert.equal(kf0.ease, undefined, 'the effective projection has lost the ease (the old table showed linear)');
  assert.equal(fns.baseKeyEase(base, 'v1', 0), 'easeOut');
  assert.equal(fns.baseKeyEase(base, 'v1', 10), 'linear');
  assert.equal(fns.baseKeyEase(base, 'v1', 3.3), 'linear');
  assert.ok(/selEase\.value = rs\.baseKey \? baseKeyEase\(State\.channels, trackId, kf\.t\)/.test(html), 'renderKfTable uses baseKeyEase');
});

/* ── take normalisation ── */

test('normalizeTakes: unsorted keys, reversed times, out-of-range values and duplicate ids are repaired', function () {
  var raw = [
    { id: 'take-3', label: 'A', track: 'v1', enabled: true, t0: 4, t1: 1,
      channels: { x: [{ t: 3, v: 0.9 }, { t: 1, v: 5 }, { t: 2, v: -2 }, { t: 9, v: 0.5 }], y: [] } },
    { id: 'take-3', label: 'B', track: 'v2', enabled: false, t0: -2, t1: 2, channels: { scale: [{ t: -1, v: 1 }, { t: 1, v: 2 }] } },
    { id: 'x', label: 'empty', track: 'v1', enabled: true, t0: 0, t1: 1, channels: { x: [] } },
    { id: 'y', label: 'outside', track: 'v1', enabled: true, t0: 0, t1: 1, channels: { x: [{ t: 5, v: 1 }] } }
  ];
  var before = JSON.stringify(raw);
  var r = fns.normalizeTakes(raw);
  assert.equal(JSON.stringify(raw), before, 'input is not modified');
  assert.equal(r.takes.length, 2, 'takes with no usable channel are dropped');
  var a = r.takes[0], b = r.takes[1];
  assert.equal(a.t0, 1); assert.equal(a.t1, 4);
  assert.deepEqual(a.channels.x.map(function (k) { return k.t; }), [1, 2, 3], 'sorted, key at t=9 outside [t0,t1] dropped');
  a.channels.x.forEach(function (k) { assert.ok(k.v >= 0 && k.v <= 1, 'x value clamped to its range: ' + k.v); });
  assert.equal(a.channels.y, undefined, 'empty channel dropped');
  assert.equal(b.t0, 0, 'negative time clamped'); assert.equal(b.t1, 2);
  assert.equal(b.enabled, false, 'enabled flag kept');
  assert.equal(b.channels.scale[0].t, 0);
  assert.notEqual(a.id, b.id, 'duplicate ids made unique');
  assert.equal(a.id, 'take-3');
  assert.ok(r.nextTakeId > 3 && /^take-\d+$/.test(b.id) && parseInt(b.id.slice(5), 10) < r.nextTakeId);
  assert.ok(r.takes.every(function (tk) { return tk.t0 <= tk.t1; }));
});

test('normalizeTakes: valid takes pass through unchanged and non-arrays give no takes', function () {
  var tk = fns.makeTake('v1', 1, 3, { x: [{ t: 1, v: 0.2 }, { t: 3, v: 0.8 }] }, { id: 'take-7', label: 'V1 take 7' });
  var r = fns.normalizeTakes([tk]);
  assert.deepEqual(r.takes, [tk]);
  assert.equal(r.nextTakeId, 8);
  assert.deepEqual(fns.normalizeTakes(undefined), { takes: [], nextTakeId: 1 });
});

test('applyProject normalises loaded takes (old code assigned obj.takes as is)', function () {
  var apply = srcOf('applyProject');
  assert.ok(apply.indexOf('normalizeTakes(obj.takes)') !== -1);
  assert.ok(!/State\.takes = Array\.isArray\(obj\.takes\) \? obj\.takes/.test(apply), 'raw takes are no longer assigned');
  assert.ok(/State\.nextTakeId = nt\.nextTakeId/.test(apply));
  var load = srcOf('loadProjectObject');
  assert.ok(load.indexOf('validateProject(obj)') < load.indexOf('applyProject(obj)'), 'validate before mutate');
});

/* ── interrupted gestures ── */

test('closeGesture: a held finger still gets an end sample at the pause time', function () {
  var s = { x: [{ t: 1, v: 0.2 }], y: [{ t: 1, v: 0.4 }], scale: [], rot: [] };
  var c = fns.closeGesture(s, 2.5);
  assert.deepEqual(c.x, [{ t: 1, v: 0.2 }, { t: 2.5, v: 0.2 }]);
  assert.deepEqual(c.y, [{ t: 1, v: 0.4 }, { t: 2.5, v: 0.4 }]);
  assert.deepEqual(c.scale, []);
  assert.equal(s.x.length, 1, 'input untouched');
  assert.equal(fns.closeGesture(c, 2.5).x.length, 2, 'no duplicate end sample');
  assert.equal(fns.closeGesture(c, 1).x.length, 2, 'never goes back in time');
  var take = fns.makeTake('v1', 1, 2.5, c, { id: 'take-1', minDt: 0.1 });
  assert.equal(take.channels.x[take.channels.x.length - 1].t, 2.5, 'the take ends at the pause time');
});

test('pause, seek, end, blur, hidden tab, disarm and pointer leave all close live gestures', function () {
  assert.ok(/function settleInteractions\(\) \{\s*finishAllGestures\(\);\s*endRecordedNote\(\);/.test(html));
  assert.ok(/window\.addEventListener\('blur', settleInteractions\)/.test(html));
  assert.ok(/visibilitychange[\s\S]{0,80}document\.hidden[\s\S]{0,40}settleInteractions\(\)/.test(html));
  assert.ok(/if \(!captureArmed\) finishAllGestures\(\)/.test(html));
  var pause = html.slice(html.indexOf("getElementById('btn-pause')"), html.indexOf("seekRange.addEventListener('input'"));
  assert.ok(pause.indexOf('settleInteractions()') !== -1 && pause.indexOf('settleInteractions()') < pause.indexOf('Clock.pause()'));
  var seek = html.slice(html.indexOf("seekRange.addEventListener('input'"), html.indexOf("bpmInput.addEventListener"));
  assert.ok(seek.indexOf('settleInteractions()') < seek.indexOf('Clock.seek(t)'));
  var seekFn = srcOf('tlSeekTo');
  assert.ok(/settleInteractions\(\);\s*Clock\.seek\(tt\)/.test(seekFn), 'timeline seeks settle first');
  assert.equal((html.match(/tlSeekX\(p\.x\)/g) || []).length, 2, 'only the ruler gesture seeks: on press and on drag');
  assert.ok(!/Clock\.seek\(/.test(srcOf('tlEndPointer')), 'tap and edit gestures never seek');
  assert.ok(/Clock\.onEnd\(function \(\) \{\s*settleInteractions\(\);/.test(html));
  assert.ok(/stageCanvas\.addEventListener\('pointerleave'/.test(html));
  assert.ok(/function closeAndCommit\(g\) \{\s*captureSample\(g\);\s*g\.samples = closeGesture\(g\.samples, Clock\.now\(\)\);/.test(html));
  assert.ok(/closeAndCommit\(g\);\s*\}\s*\n\s*\nstageCanvas\.addEventListener\('pointerdown'/.test(html), 'finishPointer closes through closeAndCommit');
});

/* ── note recorder ── */

function notesProject(notes) {
  var p = minimalProject();
  if (notes !== undefined) p.notes = notes;
  return p;
}
var goodNote = { t: 1.5, hz: 440, vel: 0.9, bright: 0.4, src: 'theremin', dur: 0.3 };

test('notes: optional field, validated only when present', function () {
  assert.equal(validateProject(notesProject()).ok, true, 'old documents have no notes');
  assert.equal(validateProject(notesProject([])).ok, true);
  assert.equal(validateProject(notesProject([goodNote, { t: 0, hz: 20, vel: 0, src: 'keys' }])).ok, true);
  [
    'nope', [null], [{ t: -1, hz: 440, vel: 1, src: 'keys' }], [{ t: 1, hz: 10, vel: 1, src: 'keys' }],
    [{ t: 1, hz: 30000, vel: 1, src: 'keys' }], [{ t: 1, hz: NaN, vel: 1, src: 'keys' }], [{ t: 1, hz: 440, vel: 2, src: 'keys' }],
    [{ t: 1, hz: 440, vel: 1, src: 'piano' }], [{ t: 1, hz: 440, vel: 1, src: 'keys', dur: -1 }], [{ t: '1', hz: 440, vel: 1, src: 'keys' }]
  ].forEach(function (bad) {
    var r = validateProject(notesProject(bad));
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.errors.some(function (e) { return /notes/.test(e); }));
  });
  var many = []; for (var i = 0; i <= fns.NOTES_MAX; i++) many.push({ t: i, hz: 440, vel: 1, src: 'keys' });
  assert.equal(validateProject(notesProject(many)).ok, false, 'count cap');
});

test('normalizeNotes: sorted, clamped to the piece, capped, input untouched', function () {
  var raw = [
    { t: 9, hz: 880, vel: 5, src: 'keys', dur: 100 }, { t: -3, hz: 5, vel: -1, src: 'bogus' }, { t: 2, hz: 440, vel: 0.5, bright: 9, src: 'theremin' },
    { t: 1, hz: NaN, vel: 1, src: 'keys' }, null, { t: 2, hz: 330, vel: 0.5, src: 'keys' }
  ];
  var before = JSON.stringify(raw);
  var out = fns.normalizeNotes(raw, 6);
  assert.equal(JSON.stringify(raw), before);
  assert.deepEqual(out.map(function (n) { return n.t; }), [0, 2, 2, 6], 'sorted, clamped to [0,6], bad entries dropped');
  assert.equal(out[0].hz, 20); assert.equal(out[0].vel, 0); assert.equal(out[0].src, 'keys');
  assert.deepEqual(out.slice(1, 3).map(function (n) { return n.hz; }), [440, 330], 'equal times keep recording order');
  assert.equal(out[1].bright, 1);
  assert.equal(out[3].vel, 1); assert.equal(out[3].dur, 0, 'dur clamped to what remains of the piece');
  var many = []; for (var i = 0; i < fns.NOTES_MAX + 50; i++) many.push({ t: i % 7, hz: 440, vel: 1, src: 'keys' });
  assert.equal(fns.normalizeNotes(many, 10).length, fns.NOTES_MAX);
  assert.deepEqual(fns.normalizeNotes('x', 5), []);
});

test('notes round-trip through the document and undo restores the previous notes', function () {
  var notes = fns.normalizeNotes([goodNote, { t: 3, hz: 523.25, vel: 0.9, bright: 0.2, src: 'theremin', dur: 0.5 }], 5);
  var doc = JSON.parse(JSON.stringify(notesProject(notes)));
  assert.equal(validateProject(doc).ok, true);
  assert.deepEqual(fns.normalizeNotes(doc.notes, 5), notes, 'normalising a saved document changes nothing');
  // snapshot / history behave over the real snapshot shape
  var snap = srcOf('snapshotState'), apply = srcOf('applySnapshot');
  assert.ok(/notes: State\.notes/.test(snap));
  assert.ok(/State\.notes = Array\.isArray\(o\.notes\) \? o\.notes : \[\]/.test(apply), 'old snapshots without notes restore to none');
  var Hist = fns.createHistory(10);
  Hist.push(JSON.stringify({ notes: [] }), 'Baseline');
  Hist.push(JSON.stringify({ notes: notes }), 'Record notes');
  assert.deepEqual(JSON.parse(Hist.undo()).notes, []);
  assert.deepEqual(JSON.parse(Hist.redo()).notes, notes);
  var build = srcOf('buildProject');
  assert.ok(/if \(State\.notes\.length\) doc\.notes = State\.notes/.test(build));
  assert.ok(/State\.notes = normalizeNotes\(obj\.notes, loadedTotal\)/.test(srcOf('applyProject')));
});

test('noteCursor finds the first note at or after a time', function () {
  var n = [{ t: 0 }, { t: 1 }, { t: 1 }, { t: 3 }];
  assert.equal(fns.noteCursor(n, -1), 0);
  assert.equal(fns.noteCursor(n, 0), 0);
  assert.equal(fns.noteCursor(n, 1), 1);
  assert.equal(fns.noteCursor(n, 1.0001), 3);
  assert.equal(fns.noteCursor(n, 3.5), 4);
  assert.equal(fns.noteCursor([], 1), 0);
});

function schedulerHarness(notes) {
  var start = html.indexOf('var Scheduler = (function () {');
  var end = html.indexOf('return { start: start, stop: stop, reset: reset, syncNotes: syncNotes };\n})();', start);
  assert.ok(start !== -1 && end > start);
  var src = html.slice(start, end) + 'return { start: start, stop: stop, reset: reset, syncNotes: syncNotes };\n})()';
  var env = { played: [], now: 100, State: { notes: notes } };
  var factory = new Function('env', 'fns',
    'var State = env.State, noteCursor = fns.noteCursor, applyTakeSoundToNote = fns.applyTakeSoundToNote, nextGridStep = function () { return 0; }, beatInterval = function () { return 0.6; },' +
    'swingOffset = function () { return 0; }, Music = { swing: 0 }, SeqState = { getSteps: function () { return 16; }, isActive: function () { return false; } },' +
    'Clock = { getBPM: function () { return 100; } }, audioCtx = { get currentTime() { return env.now; } },' +
    'setInterval = function () { return 1; }, clearInterval = function () {},' +
    'AudioEngine = { isInitialized: function () { return true; }, stopVoices: function () {}, playMetro: function () {}, playKick: function () {}, playRim: function () {}, playHat: function () {},' +
    ' playKey: function (t, hz) { env.played.push({ t: t, hz: hz }); } };\n' +
    'var Scheduler = ' + src.replace(/^var Scheduler = /, '') + ';\nreturn Scheduler;');
  return { env: env, sched: factory(env, fns) };
}

test('scheduler plays recorded notes once, from the cursor, with no double trigger after seek or live recording', function () {
  var notes = [{ t: 1, hz: 220 }, { t: 2, hz: 330 }, { t: 3, hz: 440 }];
  var h = schedulerHarness(notes);
  h.sched.start(100, 0);                       // Play from 0: nothing due yet
  assert.equal(h.env.played.length, 0);
  h.env.now = 101.0; h.sched.start(101, 1.0);  // seek to 1.0 and the 1.0 note is due
  assert.deepEqual(h.env.played.map(function (p) { return p.hz; }), [220]);
  h.env.now = 101.01; h.sched.syncNotes(1.01); // a poll: already played, no repeat
  assert.equal(h.env.played.length, 1);
  h.env.played.length = 0;
  h.env.now = 105; h.sched.start(105, 2.5);    // seek past the 1 and 2 notes: they must not sound
  h.env.now = 105.5;
  h.sched.start(105.5, 3.0);
  assert.deepEqual(h.env.played.map(function (p) { return p.hz; }), [440]);
  // live recording: a note added at the current time is skipped by the cursor
  var h2 = schedulerHarness([{ t: 1, hz: 220 }]);
  h2.sched.start(100, 0.5);
  h2.env.now = 100.5;
  h2.env.State.notes.push({ t: 1.0, hz: 999 });
  h2.sched.syncNotes(1.0 + 1e-6);
  h2.env.now = 100.6;
  h2.sched.start(100.6, 1.2);
  assert.equal(h2.env.played.length, 0, 'recorded note does not replay');
});

test('syncNotes moves the cursor after notes are cleared or removed mid-play', function () {
  var h = schedulerHarness([{ t: 1, hz: 220 }, { t: 2, hz: 330 }]);
  h.sched.start(100, 0);
  h.env.State.notes = [{ t: 0.5, hz: 111 }, { t: 3, hz: 440 }]; // as after Undo: cursor must be re-found
  h.env.now = 100.6; h.sched.syncNotes(0.6);                      // 0.5 is behind us, 3 is next
  h.env.now = 100.7; h.sched.start(100.7, 0.7);
  assert.equal(h.env.played.length, 0, 'the 0.5 note is behind the cursor');
  h.env.State.notes = [];
  h.sched.syncNotes(0.8);
  h.env.State.notes = [{ t: 0.9, hz: 555 }];                      // a note appears ahead: must play once
  h.sched.syncNotes(0.8);
  h.env.now = 100.9;
  h.sched.start(100.9, 0.9);
  assert.deepEqual(h.env.played.map(function (p) { return p.hz; }), [555]);
});

test('recording notes commits one history entry per gesture, not per pitch change', function () {
  var rec = srcOf('endRecordedNote') + srcOf('recordNote');
  assert.ok(/function endRecordedNote\(keepOpen\)/.test(rec));
  assert.ok(/endRecordedNote\(true\)/.test(srcOf('recordNote')));
  assert.equal((srcOf('endRecordedNote').match(/recordHistory\(/g) || []).length, 1);
  assert.ok(/!keepOpen && notesUncommitted/.test(srcOf('endRecordedNote')));
});

test('note recorder wiring: button, count, clear, theremin hooks, no autoplay, one AudioContext', function () {
  assert.ok(/id="btn-rec-notes"[^>]*aria-pressed="false"/.test(html));
  assert.ok(/id="btn-clear-notes"/.test(html) && /id="notes-count"/.test(html));
  var th = srcOf('thereminPlay');
  assert.ok(/recordNote\(midiToHz\(note\), 0\.9, 1 - y, 'theremin'\)/.test(th));
  assert.ok(/endRecordedNote\(\);/.test(srcOf('thereminEnd')));
  var rec = srcOf('recordNote');
  assert.ok(/!notesRecArmed \|\| !Clock\.isPlaying\(\)/.test(rec), 'records only while armed and playing');
  assert.ok(/Scheduler\.syncNotes/.test(rec));
  assert.ok(/recordHistory\('Clear notes'\)/.test(html));
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
  assert.ok(/AudioEngine\.playKey\(/.test(html.slice(html.indexOf('function scheduleNotes'), html.indexOf('function syncNotes'))));
});

/* ─────────────────────────────────────────────────────────────
   ATELIER: timeline view model, block edits and hit testing
   ───────────────────────────────────────────────────────────── */

test('formatClock reads m:ss.s and survives bad input', function () {
  assert.equal(fns.formatClock(0), '0:00.0');
  assert.equal(fns.formatClock(5.04), '0:05.0');
  assert.equal(fns.formatClock(65.25), '1:05.2');
  assert.equal(fns.formatClock(-3), '0:00.0');
  assert.equal(fns.formatClock(NaN), '0:00.0');
  assert.equal(fns.formatClock('x'), '0:00.0');
});

test('fitView, clampView, zoomAround and panView keep the view inside the composition', function () {
  var fit = fns.fitView(20, 400);
  assert.deepEqual(fit, { pxPerSec: 20, scrollSec: 0 });
  assert.deepEqual(fns.fitView(0, 0), { pxPerSec: 1, scrollSec: 0 }, 'degenerate input does not divide by zero');
  var out = fns.clampView({ pxPerSec: 1, scrollSec: -5 }, 20, 400);
  assert.equal(out.pxPerSec, 20, 'never zoomed out past Fit');
  assert.equal(out.scrollSec, 0);
  var far = fns.clampView({ pxPerSec: 9999, scrollSec: 9999 }, 20, 400);
  assert.equal(far.pxPerSec, 400);
  assert.equal(far.scrollSec, 20 - 400 / 400, 'scroll stops where the last second is at the right edge');
  // zoom keeps the anchor time under the same pixel
  var v = { pxPerSec: 40, scrollSec: 3 };
  var z = fns.zoomAround(v, 2, 5, 20, 400);
  assert.equal(z.pxPerSec, 80);
  assert.ok(Math.abs((5 - z.scrollSec) * z.pxPerSec - (5 - v.scrollSec) * v.pxPerSec) < 1e-9);
  // zooming out never goes below Fit and snaps the scroll back
  var zo = fns.zoomAround({ pxPerSec: 25, scrollSec: 2 }, 0.1, 5, 20, 400);
  assert.deepEqual(zo, { pxPerSec: 20, scrollSec: 0 });
  assert.equal(fns.zoomAround(v, NaN, 5, 20, 400).pxPerSec, 40, 'bad factor is ignored');
  // pan follows the finger and stops at both ends
  var p = fns.panView({ pxPerSec: 40, scrollSec: 3 }, 80, 20, 400);
  assert.equal(p.scrollSec, 1);
  assert.equal(fns.panView({ pxPerSec: 40, scrollSec: 3 }, 9999, 20, 400).scrollSec, 0);
  assert.equal(fns.panView({ pxPerSec: 40, scrollSec: 3 }, -9999, 20, 400).scrollSec, 20 - 400 / 40);
});

test('followView only scrolls when the playhead leaves the visible window', function () {
  var v = { pxPerSec: 40, scrollSec: 0 };
  assert.deepEqual(fns.followView(v, 5, 60, 400), v);
  assert.equal(fns.followView(v, 5, 60, 400).scrollSec, 0);
  var f = fns.followView(v, 30, 60, 400);
  assert.ok(f.scrollSec > 0 && 30 >= f.scrollSec && 30 <= f.scrollSec + 400 / 40);
});

test('clampToComposition keeps the length and pulls ranges back inside [0,total]', function () {
  assert.deepEqual(fns.clampToComposition(2, 5, 20), { t0: 2, t1: 5 });
  assert.deepEqual(fns.clampToComposition(-4, -1, 20), { t0: 0, t1: 3 });
  assert.deepEqual(fns.clampToComposition(18, 23, 20), { t0: 15, t1: 20 });
  assert.deepEqual(fns.clampToComposition(3, 99, 20), { t0: 0, t1: 20 }, 'longer than the composition becomes the composition');
});

function tlTake() {
  return { id: 'take-1', label: 'Take 1', track: 'v1', t0: 2, t1: 6, enabled: true,
           channels: { x: [{ t: 2, v: 0.1 }, { t: 4, v: 0.5, ease: 'easeIn' }, { t: 6, v: 0.9 }], y: [{ t: 3, v: 0.2 }] } };
}

test('moveTake shifts the range and every key together', function () {
  var tk = tlTake();
  var m = fns.moveTake(tk, 1.5, 20);
  assert.equal(m.t0, 3.5); assert.equal(m.t1, 7.5);
  assert.deepEqual(m.channels.x.map(function (k) { return k.t; }), [3.5, 5.5, 7.5]);
  assert.equal(m.channels.x[1].ease, 'easeIn', 'ease survives');
  assert.equal(m.channels.y[0].t, 4.5);
  assert.equal(tk.t0, 2, 'input is not modified');
  assert.equal(tk.channels.x[1].t, 4);
});

test('moveTake counterexamples: before 0, beyond total, zero move, take already past total', function () {
  var left = fns.moveTake(tlTake(), -10, 20);
  assert.equal(left.t0, 0); assert.equal(left.t1, 4);
  assert.deepEqual(left.channels.x.map(function (k) { return k.t; }), [0, 2, 4], 'keys moved by the clamped delta, not the requested one');
  var right = fns.moveTake(tlTake(), 99, 20);
  assert.equal(right.t1, 20); assert.equal(right.t0, 16);
  assert.ok(right.channels.x.every(function (k) { return k.t >= 16 && k.t <= 20; }));
  assert.deepEqual(fns.moveTake(tlTake(), 0, 20), tlTake());
  assert.deepEqual(fns.moveTake(tlTake(), NaN, 20), tlTake());
  var past = tlTake(); past.t0 = 18; past.t1 = 22;
  past.channels = { x: [{ t: 18, v: 0 }, { t: 22, v: 1 }] };
  var stay = fns.moveTake(past, 1, 20);
  assert.equal(stay.t0, 18, 'a take past the end can not move further right');
  assert.equal(fns.moveTake(past, -3, 20).t0, 15);
});

test('resizeTake clips keys, enforces the minimum length and rejects a take with no keys left', function () {
  var tk = tlTake();
  var a = fns.resizeTake(tk, 'end', 5, 20);
  assert.equal(a.t1, 5);
  assert.deepEqual(a.channels.x.map(function (k) { return k.t; }), [2, 4], 'key at 6 is dropped');
  var b = fns.resizeTake(tk, 'start', 3.5, 20);
  assert.equal(b.t0, 3.5);
  assert.deepEqual(b.channels.x.map(function (k) { return k.t; }), [4, 6]);
  assert.equal(b.channels.y, undefined, 'a channel with no keys left is dropped');
  assert.equal(fns.resizeTake(tk, 'end', 2.01, 20).t1, 2.1, 'minimum length 0.1 s');
  assert.equal(fns.resizeTake(tk, 'start', 99, 20).t0, 5.9);
  assert.equal(fns.resizeTake(tk, 'end', 99, 20).t1, 20, 'end can not pass the composition');
  assert.equal(fns.resizeTake(tk, 'start', -5, 20).t0, 0);
  assert.equal(fns.resizeTake(tk, 'middle', 3, 20), null);
  assert.equal(fns.resizeTake(tk, 'end', NaN, 20), null);
  var lone = { id: 't', label: 'T', track: 'v1', t0: 1, t1: 5, enabled: true, channels: { x: [{ t: 5, v: 1 }] } };
  assert.equal(fns.resizeTake(lone, 'end', 3, 20), null, 'would leave no key: rejected');
  assert.equal(tk.t1, 6, 'input is not modified');
});

test('moveNote and resizeNote keep notes inside the composition and above the minimum length', function () {
  var n = { t: 2, hz: 440, vel: 0.8, bright: 0.5, src: 'keys', dur: 1 };
  assert.equal(fns.moveNote(n, 0.5, 10).t, 2.5);
  assert.equal(fns.moveNote(n, -9, 10).t, 0);
  assert.equal(fns.moveNote(n, 99, 10).t, 9, 'the whole note stays inside: t + dur <= total');
  assert.equal(fns.moveNote(n, 0.5, 10).hz, 440, 'other fields are kept');
  assert.equal(n.t, 2, 'input is not modified');
  var late = { t: 12, hz: 440, vel: 1, src: 'keys', dur: 1 };
  assert.equal(fns.moveNote(late, 2, 10).t, 12, 'a note past the end can not move further right');
  assert.equal(fns.moveNote(late, -2, 10).t, 10);
  var e = fns.resizeNote(n, 'end', 4, 10);
  assert.equal(e.t, 2); assert.equal(e.dur, 2);
  assert.equal(fns.resizeNote(n, 'end', 2.001, 10).dur, 0.05, 'minimum duration');
  assert.equal(fns.resizeNote(n, 'end', 99, 10).dur, 8, 'end stops at total');
  var s = fns.resizeNote(n, 'start', 1, 10);
  assert.equal(s.t, 1); assert.equal(s.dur, 2, 'start edge keeps the end at 3');
  var s2 = fns.resizeNote(n, 'start', 99, 10);
  assert.ok(Math.abs(s2.t + s2.dur - 3) < 1e-9 && s2.dur === 0.05);
  var zero = { t: 1, hz: 440, vel: 1, src: 'keys' };
  assert.equal(fns.resizeNote(zero, 'end', 2, 10).dur, 1, 'a note with no duration can be given one');
  assert.equal(fns.resizeNote(n, 'sideways', 4, 10).dur, 1);
});

test('resizeShotDuration works in tenths of a second with a floor', function () {
  var sh = { start: 5, duration: 5 };
  assert.equal(fns.resizeShotDuration(sh, 8.04), 3);
  assert.equal(fns.resizeShotDuration(sh, 5.1), 0.5);
  assert.equal(fns.resizeShotDuration(sh, -3), 0.5);
  assert.equal(fns.resizeShotDuration(sh, NaN), 5);
});

test('baseKeyTimeList and tlLanes', function () {
  assert.deepEqual(fns.baseKeyTimeList({ x: [{ t: 3, v: 0 }, { t: 1, v: 0 }], y: [{ t: 1, v: 0 }, { t: 2, v: 0 }] }), [1, 2, 3]);
  assert.deepEqual(fns.baseKeyTimeList(null), []);
  var lanes = fns.tlLanes(['a', 'b', 'c'], 200, 26, 14, 20, 40);
  assert.deepEqual(lanes.map(function (l) { return l.y; }), [26, 26 + 40, 26 + 80]);
  assert.equal(lanes[0].h, 40, 'maxH caps lane height');
  assert.equal(fns.tlLanes(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 120, 26, 14, 20, 40)[0].h, 20, 'minH floors lane height');
  assert.deepEqual(fns.tlLanes([], 100, 26, 14, 20, 40), []);
});

function tlModel(sel) {
  var lanes = fns.tlLanes(['shots', 'v1', 'v2', 'notes'], 200, 26, 14, 20, 40);
  lanes[2].chips = [{ id: 'a1', x0: 4, x1: 24 }];
  return {
    labelW: 72, width: 472, height: 200, rulerH: 26, panH: 14, hz: 12, keyR: 10,
    view: { pxPerSec: 20, scrollSec: 0 }, sel: sel || null, lanes: lanes,
    blocks: [
      { kind: 'shot', id: 0, lane: 'shots', t0: 0, t1: 5 },
      { kind: 'take', id: 'take-1', lane: 'v1', t0: 2, t1: 8 },
      { kind: 'key', id: 'v1@4', lane: 'v1', t0: 4, t1: 4 },
      { kind: 'note', id: 0, lane: 'notes', t0: 10, t1: 10.5, y: 150, h: 8 }
    ]
  };
}

test('tlHit: ruler seeks, pan strip pans, labels report chips, nothing is hit outside', function () {
  var m = tlModel();
  assert.equal(fns.tlHit(m, 200, 10).zone, 'ruler');
  assert.equal(fns.tlHit(m, 200, 195).zone, 'pan');
  assert.equal(fns.tlHit(m, 10, 100).zone, 'label');
  var chip = fns.tlHit(m, 10, 26 + 40 * 2 + 5);
  assert.equal(chip.zone, 'label'); assert.equal(chip.chip, 'a1');
  assert.equal(fns.tlHit(m, 10, 26 + 40 * 2 + 5).lane, 'v2');
  assert.equal(fns.tlHit(m, -5, 100).zone, 'none');
  assert.equal(fns.tlHit(m, 9999, 100).zone, 'none');
  assert.equal(fns.tlHit(m, 200, -3).zone, 'none');
  assert.equal(fns.tlHit(m, 300, 26 + 40 * 2 + 5).zone, 'lane', 'empty lane space is the free (pan) zone');
});

test('tlHit: tap targets, key on top of take, no handles unless selected', function () {
  var m = tlModel();
  var take = fns.tlHit(m, 72 + 3 * 20, 26 + 40 + 20);
  assert.equal(take.zone, 'block'); assert.equal(take.block.kind, 'take');
  var key = fns.tlHit(m, 72 + 4 * 20, 26 + 40 + 20);
  assert.equal(key.block.kind, 'key', 'the key diamond wins over the take under it');
  assert.equal(fns.tlHit(m, 72 + 2 * 20 - 1, 26 + 40 + 20).block.kind, 'take', 'near the edge of an unselected take is only a select');
  assert.equal(fns.tlHit(m, 72 + 10.2 * 20, 150 + 4).block.kind, 'note');
  assert.equal(fns.tlHit(m, 72 + 10.2 * 20, 150 + 12).block.kind, 'note', 'notes have a taller touch zone than their bar');
  assert.equal(fns.tlHit(m, 72 + 2.5 * 20, 26 + 5).block.kind, 'shot');
});

test('tlHit: the selected take shows resize handles and a move grip; shots only resize at the end', function () {
  var m = tlModel({ kind: 'take', id: 'take-1' });
  var y = 26 + 40 + 20;
  var x0 = 72 + 2 * 20, x1 = 72 + 8 * 20; // 112..232, 120 px wide so the handles sit inside
  assert.deepEqual([fns.tlHit(m, x0 - 5, y).zone, fns.tlHit(m, x0 - 5, y).edge], ['handle', 'start']);
  assert.deepEqual([fns.tlHit(m, x0 + 3, y).zone, fns.tlHit(m, x0 + 3, y).edge], ['handle', 'start']);
  assert.deepEqual([fns.tlHit(m, x1 + 5, y).zone, fns.tlHit(m, x1 + 5, y).edge], ['handle', 'end']);
  assert.equal(fns.tlHit(m, x1 - 3, y).edge, 'end');
  assert.equal(fns.tlHit(m, (x0 + x1) / 2 + 20, y).zone, 'grip');
  assert.equal(fns.tlHit(m, x1 + 12, y).zone, 'handle', 'handle reach is hz outside the block');
  assert.notEqual(fns.tlHit(m, x1 + 13, y).zone, 'handle');
  var shot = tlModel({ kind: 'shot', id: 0 });
  var sy = 26 + 5;
  assert.equal(fns.tlHit(shot, 72 + 5 * 20 + 4, sy).edge, 'end');
  assert.equal(fns.tlHit(shot, 72 + 2, sy).zone, 'block', 'no start handle on a shot; no move grip either');
  assert.equal(fns.tlHit(shot, 72 + 50, sy).zone, 'block');
});

test('tlHit: a narrow selected block keeps its grip and both handles reachable; a selected key is its own grip', function () {
  var m = tlModel({ kind: 'note', id: 0 });
  var y = 150 + 4;
  var x0 = 72 + 10 * 20, x1 = 72 + 10.5 * 20; // 10 px wide
  assert.equal(fns.tlHit(m, x0 - 6, y).edge, 'start');
  assert.equal(fns.tlHit(m, x1 + 6, y).edge, 'end');
  assert.equal(fns.tlHit(m, (x0 + x1) / 2, y).zone, 'grip');
  var k = tlModel({ kind: 'key', id: 'v1@4' });
  assert.equal(fns.tlHit(k, 72 + 4 * 20 + 8, 26 + 40 + 20).zone, 'grip');
  assert.equal(fns.tlHit(k, 72 + 4 * 20 + 40, 26 + 40 + 20).zone, 'block', 'away from the key it is the take again');
});

test('tlHit respects the view: scrolled and zoomed blocks move with it', function () {
  var m = tlModel();
  m.view = { pxPerSec: 40, scrollSec: 2 };
  var hit = fns.tlHit(m, 72 + (3 - 2) * 40, 26 + 40 + 20);
  assert.equal(hit.block.kind, 'take');
  assert.equal(fns.tlHit(m, 72 + 1, 26 + 5).block.kind, 'shot', 'shot still under the left edge');
  assert.equal(fns.tlHit(m, 72 + (1 - 2) * 40 + 1, 26 + 5).zone === 'block', false, 'x left of the time area is not a time hit');
});

test('hzToNoteName names the nearest note', function () {
  assert.equal(fns.hzToNoteName(440), 'A4');
  assert.equal(fns.hzToNoteName(261.63), 'C4');
  assert.equal(fns.hzToNoteName(27.5), 'A0');
  assert.equal(fns.hzToNoteName(0), '');
  assert.equal(fns.hzToNoteName(NaN), '');
  assert.equal(fns.hzToNoteName('a'), '');
});

test('atelier layout: stage and timeline are siblings, no keyframe table is open, drawers are closed by default', function () {
  var body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  var center = body.slice(body.indexOf('<main id="center">'), body.indexOf('</main>'));
  assert.ok(center.indexOf('id="stage-box"') !== -1 && center.indexOf('id="timeline-panel"') !== -1, 'stage and timeline share the centre column');
  assert.ok(center.indexOf('id="stage-box"') < center.indexOf('id="timeline-panel"'), 'timeline sits directly under the stage');
  assert.equal(/<details[^>]*\sopen[\s>]/.test(body), false, 'every drawer and menu starts closed');
  var kf = body.indexOf('id="kf-table-v1"');
  assert.ok(kf > body.lastIndexOf('<details', kf) && body.lastIndexOf('<details', kf) > body.lastIndexOf('</details>', kf), 'keyframe tables live inside a drawer');
  ['stage-canvas', 'timeline-canvas', 'btn-play', 'btn-pause', 'seek-range', 'bpm-input', 'btn-save', 'btn-open', 'scene-editor', 'takes-list',
   'btn-undo', 'btn-redo', 'btn-bake-takes', 'kf-body-v1', 'kf-body-v2', 'seq-row-kick', 'seq-row-rim', 'seq-row-hat', 'pads', 'audio-init-btn',
   'time-readout', 'start-state', 'insp-context', 'tl-zoom-in', 'tl-zoom-out', 'tl-fit', 'rail', 'format-select', 'stagehand', 'project-menu', 'tl-collapse', 'tl-resize'].forEach(function (id) {
    assert.ok(body.indexOf('id="' + id + '"') !== -1, id);
  });
  var ids = body.match(/\sid="[^"]+"/g) || [];
  var seen = {};
  ids.forEach(function (x) { assert.ok(!seen[x], 'duplicate ' + x); seen[x] = true; });
});

test('atelier: responsive rules, touch zones and no decorative gradients in the UI chrome', function () {
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  // Round 8: graphite and neutrals; the three material families carry the colour. No green or gold identity variables remain.
  assert.ok(/--void: #0C0D0F/.test(css) && /--fam-media: #D9846C/.test(css) && /--fam-sound: #CFA03F/.test(css) && /--fam-objects: #8097DA/.test(css), 'graphite palette and the three family colours');
  assert.equal(/--gold|--sage|--ivory|#06130E|#E6B85C/.test(css), false, 'no green or gold variables or values remain');
  assert.ok(/--font-ui: [^;]*system-ui[^;]*sans-serif/.test(css), 'a contemporary sans-serif system font stack');
  assert.ok(/@media \(max-width: 900px\), \(orientation: portrait\)/.test(css), 'portrait and narrow layout');
  assert.ok(/100dvh/.test(css) && /env\(safe-area-inset-bottom/.test(css));
  assert.ok(/#timeline-canvas \{[^}]*touch-action: none/.test(css) && /#stage-canvas \{[^}]*touch-action: none/.test(css));
  assert.equal(/gradient\(/.test(css), false, 'no CSS gradients');
  assert.equal(/box-shadow|text-shadow|drop-shadow/.test(css), false, 'no glow');
  var m = css.match(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/)[1];
  assert.ok(/min-height: 44px/.test(m));
  assert.equal(/font-family: [^;]*monospace/.test(css.replace(/--font-num[^;]*;/, '')), false, 'monospace only through the number font variable');
});

test('atelier: the sound workshop has one real Seam entry (FEAT-004), one AudioContext, no external URLs', function () {
  // Round 7: the library rail is gone. The one Seam entry now lives in the sound workshop, and the rest of the
  // assertion (one entry, no 'reserved' placeholder, one AudioContext, no external URLs) is unchanged.
  var snd = html.slice(html.indexOf('id="ws-sound"'), html.indexOf('id="ws-objects"'));
  assert.equal((snd.match(/id="seam-open"/g) || []).length, 1, 'one Seam entry in the sound workshop');
  assert.equal((html.match(/id="seam-open"/g) || []).length, 1, 'and nowhere else');
  assert.equal(/reserved/.test(snd), false, 'the reserved comment is gone now that the entry exists');
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
  assert.equal(/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html), false);
});

test('atelier: undo covers shot lengths, and shot edits only run when the scene editor holds the built text', function () {
  assert.ok(/shots: State\.shots\.map\(function \(s\) \{ return \{ type: s\.type, duration: s\.duration, text: s\.text \}; \}\)/.test(srcOf('snapshotState')));
  assert.ok(/recordHistory\('Move shot'\)/.test(srcOf('moveShot')));
  assert.ok(/recordHistory\('Build storyboard'\)/.test(srcOf('buildStoryboard')));
  assert.ok(/editor\.value !== State\.sceneText/.test(srcOf('tlShotsEditable')));
  var restore = srcOf('restoreShotsFromSnapshot');
  assert.ok(/var clean = editor\.value === State\.sceneText/.test(restore) && /if \(clean\) editor\.value/.test(restore), 'a draft in the editor is never overwritten by undo');
  assert.ok(/if \(!Array\.isArray\(o\.shots\)\) return;/.test(restore), 'old snapshots without shots still restore');
  // each edit gesture commits through exactly one history path
  var commit = srcOf('tlCommitEdit');
  assert.equal((commit.match(/afterTakesChange\(|commitNotesEdit\(|commitChannelEdit\(|recordHistory\(/g) || []).length, 6, 'one commit call per kind (take, note, key, seam, actor, shot)');
  assert.ok(!/recordHistory|afterTakesChange|commitNotesEdit|commitChannelEdit/.test(srcOf('tlApplyEdit')), 'dragging records nothing until release');
});

require('./test.atelier.cjs');
require('./test.confluence.cjs');
require('./test.seam.cjs');
require('./test.inspector.cjs');
require('./test.theatre.cjs');
require('./test.sound.cjs');
require('./test.workspaces.cjs');
require('./test.creative.cjs');
require('./test.becoming.cjs');
