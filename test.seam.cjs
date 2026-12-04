'use strict';
/**
 * test.seam.cjs - The Seam as an instrument of the Stage (FEAT-004).
 * The engine is the SEAM_ENGINE block of index.html SECTION 1 (single source, also copied into between.html).
 * Harness tests only: no browser, canvas, audio or fullscreen is exercised here.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');
var html = textio.readText(path.join(__dirname, 'index.html'));
var between = textio.readText(path.join(__dirname, 'between.html'));
var S1 = html.slice(html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC'),
  html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];

var NAMES = ['tlHit', 'TL_RESIZE', 'TL_MOVABLE', 'seamReplayCreate', 'seamReplayAdvance', 'seamPlayWindow', 'createSeamVoices', 'SEAM_MIN_DUR', 'SEAM_MAX_DUR', 'SEAM_LABEL_MAX', 'BT', 'createRoom', 'roomStep', 'touchDown', 'touchUp', 'touchCancel', 'replayOps', 'applyDueOps', 'buildPerformance',
  'betweenRules', 'validateBetween', 'validateProject', 'validateSeam', 'SEAM_MAX_PERFORMANCES', 'buildPlayerHtml', 'exportableProject'];
var extra = [];
['seamPerformanceFromRoom', 'seamRoomForPerformance', 'seamRunTo', 'seamEventsEqual', 'seamLaneBlocks', 'moveSeamPerformance', 'resizeSeamPerformance',
  'seamSummary', 'newSeamPerformanceId', 'seamRulesPlan', 'seamWithRules'].forEach(function (n) { if (S1.indexOf('function ' + n + '(') !== -1) extra.push(n); });
var F = new Function(S1 + '\nreturn {' + NAMES.concat(extra).filter(function (n) { return S1.indexOf(n) !== -1; })
  .map(function (n) { return n + ':' + n; }).join(',') + '};')();

var DT = F.BT.DT;
function started() { var r = F.createRoom(); r.running = true; return r; }
function run(room, seconds) { var n = Math.round(seconds / DT); for (var i = 0; i < n; i++) F.roomStep(room, DT); }
function tap(room, x, y) { F.touchDown(room, x, y); run(room, 0.1); F.touchUp(room); }
function play(room) {
  run(room, 1); tap(room, 0.4, 0.3); run(room, 1.5); tap(room, 0.6, 0.7); run(room, 3);
  F.touchDown(room, 0.2, 0.5); run(room, 1.2); F.touchUp(room); run(room, 6);
}

test('seam engine: one marked block in index.html, copied verbatim into between.html', function () {
  var b = html.indexOf('/* SEAM_ENGINE_BEGIN */\n'), e = html.indexOf('\n/* SEAM_ENGINE_END */');
  assert.ok(b > 0 && e > b);
  assert.ok(b > html.indexOf('SECTION 1 — PURE LOGIC') && e < html.indexOf('SECTION 2 — CLOCK'), 'inside SECTION 1');
  var src = html.slice(b + '/* SEAM_ENGINE_BEGIN */\n'.length, e);
  assert.ok(between.indexOf(src) !== -1, 'between.html embeds the same engine text');
  ['BT', 'makeClock', 'createRoom', 'clamp01', 'nearerClock', 'emit', 'clockPhase', 'foldPitch', 'nearestNote', 'sortedUnique', 'bodyBeat',
    'bodyEvent', 'addScar', 'plantEmber', 'pairBody', 'graftBody', 'wearBody', 'fireMark', 'touchDown', 'logTouch', 'touchUp', 'touchCancel',
    'approach', 'roomStep', 'replayOps', 'applyDueOps', 'betweenRules', 'buildPerformance', 'validateBetween'].forEach(function (n) {
    assert.ok(src.indexOf(n === 'BT' ? 'var BT = {' : 'function ' + n + '(') !== -1, n + ' is in the block');
  });
  assert.equal(/Math\.random|Date\.now|performance\.now/.test(src), false, 'no randomness or clock reads');
  assert.equal(between.indexOf('function createRoom(') , between.lastIndexOf('function createRoom('), 'one copy of the engine in between.html');
});

test('seam engine determinism: the same touches and dt steps give identical events, log and end state', function () {
  var a = started(), b = started();
  play(a); play(b);
  assert.ok(a.events.length > 20);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.log, b.log);
  assert.deepEqual(F.buildPerformance(a), F.buildPerformance(b));
  assert.deepEqual(a.clocks, b.clocks);
});

/* ───────── helpers ───────── */

function fnSrc(name) {
  var i = script.indexOf('function ' + name + '(');
  if (i === -1) throw new Error(name + ' not found');
  var depth = 0;
  for (var k = script.indexOf('{', i); k < script.length; k++) {
    if (script[k] === '{') depth++;
    else if (script[k] === '}') { depth--; if (depth === 0) return script.slice(i, k + 1); }
  }
  throw new Error(name + ' unbalanced');
}
var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
function clone(o) { return JSON.parse(JSON.stringify(o)); }

/** Play a script on a started room the way the Stage does (fixed DT steps) and return the performance record. */
function recordLive() {
  var r = started();
  play(r);
  return { room: r, perf: F.seamPerformanceFromRoom(r, 3.5, 'Seam 1', 'seam1') };
}

/* ───────── record, replay, determinism ───────── */

test('a recorded performance replays the same events as the live room (event log in, rules replayed)', function () {
  var live = recordLive();
  assert.ok(live.perf.touches.length === 3 && live.perf.dur > 12);
  var rep = F.seamReplayCreate(live.perf), got = [];
  F.seamReplayAdvance(rep, live.perf.dur, function (ev) { got.push(ev); });
  assert.deepEqual(got, live.room.events, 'events equal the live ones');
  assert.deepEqual(rep.room.clocks, live.room.clocks);
  assert.deepEqual(rep.room.scars, live.room.scars);
  assert.deepEqual(rep.room.log, live.room.log);
});

test('the replay keeps the Seam rules: marks, third body, wear, graft and scars all occur from the touches alone', function () {
  var r = started();
  tap(r, 0.4, 0.3); run(r, 1); tap(r, 0.6, 0.7);
  run(r, 40);
  var kinds = {};
  r.events.forEach(function (e) { kinds[e.kind] = true; });
  ['mark', 'ember', 'body', 'wear', 'graft'].forEach(function (k) { assert.ok(kinds[k], k + ' happened live'); });
  var perf = F.seamPerformanceFromRoom(r, 0, 'x', 'seam1'), rep = F.seamReplayCreate(perf), got = [];
  F.seamReplayAdvance(rep, perf.dur, function (e) { got.push(e); });
  assert.deepEqual(got, r.events);
  assert.ok(rep.room.scars.length >= 1 && rep.room.clocks[0].extra.length + rep.room.clocks[1].extra.length >= 1, 'grafted marks and scars present');
  assert.equal(rep.room.clocks[0].period, 4);
  assert.equal(rep.room.clocks[1].period, 4 * Math.SQRT2);
});

test('seek: a silent fast-forward then playing on gives the same end state and the same later events as playing straight through', function () {
  var live = recordLive(), T = 6.2;
  var a = F.seamReplayCreate(live.perf), allA = [];
  F.seamReplayAdvance(a, live.perf.dur, function (e) { allA.push(e); });
  var b = F.seamReplayCreate(live.perf), tail = [];
  F.seamReplayAdvance(b, T, null);
  assert.equal(b.room.events.length, 0, 'silent advance leaves no events to sound');
  F.seamReplayAdvance(b, live.perf.dur, function (e) { tail.push(e); });
  assert.deepEqual(b.room.clocks, a.room.clocks);
  var firstTail = tail.length ? tail[0].t : Infinity;
  assert.ok(firstTail >= T - DT, 'no event from before the seek point is sounded');
  assert.deepEqual(tail, allA.slice(allA.length - tail.length));
});

test('stepping a replay in uneven slices equals one big step (room time base is independent of the caller)', function () {
  var live = recordLive();
  var a = F.seamReplayCreate(live.perf), b = F.seamReplayCreate(live.perf), ea = [], eb = [];
  F.seamReplayAdvance(a, live.perf.dur, function (e) { ea.push(e); });
  for (var t = 0; t < live.perf.dur + 1; t += 0.0137) F.seamReplayAdvance(b, t, function (e) { eb.push(e); });
  assert.deepEqual(eb, ea);
});

test('a replay never runs past the end of its window', function () {
  var live = recordLive();
  var rep = F.seamReplayCreate(live.perf);
  F.seamReplayAdvance(rep, live.perf.dur + 100, null);
  assert.ok(rep.room.now <= live.perf.dur + 1e-6);
  assert.equal(F.seamPlayWindow(live.perf, live.perf.t0 - 0.01), -1);
  assert.equal(F.seamPlayWindow(live.perf, live.perf.t0 + live.perf.dur + 0.01), -1);
  assert.ok(Math.abs(F.seamPlayWindow(live.perf, live.perf.t0 + 2) - 2) < 1e-9);
});

/* ───────── validation and project document ───────── */

function goodSeam() { var live = recordLive(); return { version: 1, performances: [live.perf] }; }

test('validateSeam accepts a recorded performance and rejects bad shapes without touching the input', function () {
  assert.deepEqual(F.validateSeam(goodSeam()), []);
  var bad = [
    ['not an object', function (s) { return 5; }],
    ['version', function (s) { s.version = 2; return s; }],
    ['performances not array', function (s) { s.performances = {}; return s; }],
    ['too many', function (s) { for (var i = 0; i < 17; i++) { var p = clone(s.performances[0]); p.id = 'x' + i; s.performances.push(p); } return s; }],
    ['duplicate id', function (s) { s.performances.push(clone(s.performances[0])); return s; }],
    ['empty id', function (s) { s.performances[0].id = ''; return s; }],
    ['label not string', function (s) { s.performances[0].label = 4; return s; }],
    ['enabled not boolean', function (s) { s.performances[0].enabled = 'yes'; return s; }],
    ['t0 NaN', function (s) { s.performances[0].t0 = NaN; return s; }],
    ['t0 negative', function (s) { s.performances[0].t0 = -1; return s; }],
    ['dur too long', function (s) { s.performances[0].dur = 99999; return s; }],
    ['dur zero', function (s) { s.performances[0].dur = 0; return s; }],
    ['rules array', function (s) { s.performances[0].rules = []; return s; }],
    ['params wrong engine', function (s) { s.performances[0].params = { engine: 'other', version: 1 }; return s; }],
    ['params wrong dt', function (s) { s.performances[0].params.dt = 0.02; return s; }],
    ['touches not array', function (s) { s.performances[0].touches = 'x'; return s; }],
    ['touch x out of range', function (s) { s.performances[0].touches[0].x = 2; return s; }],
    ['touch overlap', function (s) { s.performances[0].touches[1].t = s.performances[0].touches[0].t; return s; }],
    ['tap too long', function (s) { s.performances[0].touches[0].duration = 1; return s; }],
    ['too many touches', function (s) { var t = s.performances[0].touches[0]; s.performances[0].touches = []; for (var i = 0; i < 2001; i++) s.performances[0].touches.push(clone(t)); return s; }],
    ['scars bad', function (s) { s.performances[0].scars = [{ x: 1 }]; return s; }]
  ];
  bad.forEach(function (c) {
    var s = goodSeam(), out = c[1](s);
    var errs = F.validateSeam(out);
    assert.ok(errs.length > 0, c[0] + ' is rejected');
  });
  var g = goodSeam(), snap = JSON.stringify(g);
  F.validateSeam(g);
  assert.equal(JSON.stringify(g), snap, 'validateSeam does not mutate');
});

test('projects without seam validate unchanged (Dog piece); seam is validated only when present', function () {
  assert.ok(F.validateProject(clone(dog)).ok, 'the Dog piece loads');
  assert.equal(Object.prototype.hasOwnProperty.call(dog, 'seam'), false);
  var withSeam = clone(dog); withSeam.seam = goodSeam();
  assert.ok(F.validateProject(withSeam).ok, 'a project with a valid seam loads');
  var bad = clone(dog); bad.seam = goodSeam(); bad.seam.performances[0].touches[0].y = -3;
  var v = F.validateProject(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(function (m) { return /seam\.performances\[0\]/.test(m); }));
  var weird = clone(dog); weird.seam = null;
  assert.equal(F.validateProject(weird).ok, false, 'a present but null seam is invalid');
});

/** Run buildProject, seamProjectReset (applyProject's seam step) and seamPerfIndex against stubs. */
function docHarness(startSeam) {
  var calls = { dropped: [], pip: 0 };
  var env = new Function('stubs', 'with (stubs) {' +
    fnSrc('buildProject') + fnSrc('seamProjectReset') +
    ' return { buildProject: buildProject, seamProjectReset: seamProjectReset, State: State, Seam: Seam }; }');
  var State = { bpm: 96, sceneText: 'WIDE | 5 | a', shots: [], keyframes: {}, channels: {}, takes: [], overlayStrokes: [], notes: [],
    look: { v1: { mask: 'none', blend: 'normal' }, v2: { mask: 'none', blend: 'normal' } }, seam: startSeam || { version: 1, performances: [] } };
  var Seam = { rec: { t0: 1 }, reps: { seam1: {} }, skip: { a: 1 }, lastT: 3 };
  return env({
    State: State, Seam: Seam, document: { getElementById: function () { return { value: 'draft' }; } },
    SeqState: { getPattern: function () { return [0]; } }, AudioEngine: { getMuteA1: function () { return false; }, getMuteA2: function () { return false; } },
    Music: { scale: 'pentatonic', root: 0, swing: 0 }, Fx: { trails: false, particles: false, spotlight: false, palette: 'neon' },
    seamDropRep: function (id) { calls.dropped.push(id); delete Seam.reps[id]; }, seamSyncButtons: function () {}, seamPipDraw: function () { calls.pip++; },
    JSON: JSON, Array: Array, Object: Object
  });
}

test('buildProject writes seam only when there are performances; reopen restores it equal and stops live work', function () {
  var empty = docHarness();
  assert.equal(Object.prototype.hasOwnProperty.call(empty.buildProject(null), 'seam'), false, 'no seam field when nothing was recorded');
  var h = docHarness(goodSeam());
  var doc = h.buildProject(null);
  assert.ok(doc.seam && doc.seam.performances.length === 1);
  var again = JSON.parse(JSON.stringify(doc));
  assert.deepEqual(F.validateSeam(again.seam), []);
  var h2 = docHarness();
  h2.seamProjectReset(again.seam);
  assert.deepEqual(h2.State.seam, goodSeam(), 'the performance survives save and reopen');
  assert.equal(h2.Seam.rec, null, 'a live recording is dropped when a project replaces the session');
  assert.deepEqual(Object.keys(h2.Seam.reps), []);
  h2.seamProjectReset(undefined);
  assert.deepEqual(h2.State.seam, { version: 1, performances: [] }, 'a project without seam clears the performances');
});

test('invalid seam is rejected by Open before anything is mutated (validate-before-mutate path)', function () {
  var open = fnSrc('loadProjectObject');
  assert.ok(open.indexOf('validateProject(obj)') !== -1 && open.indexOf('validateProject(obj)') < open.indexOf('applyProject(obj)'));
  assert.ok(/validateSeam\(obj\.seam\)/.test(html.slice(html.indexOf('function validateProject('), html.indexOf('function validateProject(') + 12000)));
  var apply = fnSrc('applyProject');
  assert.ok(/seamProjectReset\(obj\.seam\)/.test(apply));
  var bad = clone(dog); bad.seam = goodSeam(); bad.seam.performances[0].dur = -1;
  assert.equal(F.validateProject(bad).ok, false);
});

/* ───────── undo, lane, handles ───────── */

test('undo and redo cover the seam performances', function () {
  assert.ok(/seam: State\.seam,/.test(fnSrc('snapshotState')));
  var ap = fnSrc('applySnapshot');
  assert.ok(/State\.seam = o\.seam && Array\.isArray\(o\.seam\.performances\)/.test(ap) && /seamStateChanged\(\)/.test(ap), 'old snapshots without seam give an empty list');
  assert.ok(/State\.seam\.performances\.length > 0/.test(fnSrc('projectHasContent')));
});

test('move and trim helpers keep the window inside the composition and never mutate the input', function () {
  var perf = { id: 'a', label: 'x', t0: 2, dur: 4, enabled: true, touches: [], rules: {} }, snap = JSON.stringify(perf);
  assert.equal(F.moveSeamPerformance(perf, 1.5, 20).t0, 3.5);
  assert.equal(F.moveSeamPerformance(perf, -9, 20).t0, 0);
  assert.equal(F.moveSeamPerformance(perf, 99, 20).t0, 16, 'ends at the composition end');
  assert.equal(F.moveSeamPerformance(perf, 3, 3).t0, 0, 'longer than the composition: stays at 0');
  assert.equal(F.resizeSeamPerformance(perf, 9, 20).dur, 7);
  assert.equal(F.resizeSeamPerformance(perf, 2.1, 20).dur, F.SEAM_MIN_DUR, 'at least the minimum length');
  assert.equal(F.resizeSeamPerformance(perf, 99, 20).dur, 18, 'never past the end of the composition');
  assert.equal(F.moveSeamPerformance(perf, 1, 20).touches, perf.touches, 'touches are kept as they are');
  assert.equal(JSON.stringify(perf), snap);
});

test('the Seam lane: blocks, selection, end handle and move grip follow the shared tlHit rules', function () {
  var seam = { version: 1, performances: [{ id: 'seam1', label: 'S', t0: 2, dur: 8, enabled: true, touches: [], rules: {} }] };
  var blocks = F.seamLaneBlocks(seam);
  assert.deepEqual(blocks, [{ kind: 'seam', id: 'seam1', lane: 'seam', t0: 2, t1: 10 }]);
  assert.deepEqual(F.TL_RESIZE.seam, ['end']);
  assert.equal(F.TL_MOVABLE.seam, true);
  var model = { labelW: 88, width: 788, height: 100, rulerH: 28, panH: 14, hz: 12, keyR: 10, view: { pxPerSec: 50, scrollSec: 0 },
    sel: null, lanes: [{ id: 'seam', y: 28, h: 40 }], blocks: blocks };
  assert.equal(F.tlHit(model, 88 + 5 * 50, 48).zone, 'block');
  model.sel = { kind: 'seam', id: 'seam1' };
  var end = F.tlHit(model, 88 + 10 * 50 + 3, 48);
  assert.equal(end.zone, 'handle'); assert.equal(end.edge, 'end');
  assert.equal(F.tlHit(model, 88 + 2 * 50 - 3, 48).zone === 'handle', false, 'no start handle: the start moves with the grip');
  assert.equal(F.tlHit(model, 88 + 6 * 50, 48).zone, 'grip');
});

test('timeline wiring: lane only with performances, seam colour, ticks only when selected, one undo entry per gesture', function () {
  // Round 8: Seam performances are blocks on the Som family row (legacy structures keep their data); there is no Seam lane of its own.
  assert.ok(/State\.seam\.performances\.forEach\(function \(p\) \{ legacy\.push\(\{ kind: 'seam'[^)]*family: 'sound'/.test(fnSrc('tlFamilyLayout')));
  assert.equal(/others\.push\('seam'\)/.test(fnSrc('tlLaneIds')), false);
  var draw = fnSrc('tlDrawBlock');
  assert.ok(/b\.kind === 'seam'/.test(draw) && /if \(selected\)/.test(draw.slice(draw.indexOf("b.kind === 'seam'"))));
  var commit = fnSrc('tlCommitEdit');
  assert.ok(/g\.kind === 'seam'/.test(commit) && /recordHistory\(\(g\.mode === 'move'/.test(commit));
  assert.equal(/recordHistory|seamStateChanged/.test(fnSrc('tlApplyEdit')), false, 'dragging records nothing until release');
  var insp = fnSrc('renderSeamInspector');
  assert.ok(/Mutate/.test(insp) && /not implemented/.test(insp), 'Mutate is documented as not implemented');
  assert.ok(/Audio is not recorded/.test(insp) && /touches are recorded, the rules play again/.test(insp));
});

/* ───────── playback harness ───────── */

function playbackHarness(perfs) {
  var handled = [], released = [], stopped = [];
  var voices = {
    handle: function (id, ev) { handled.push({ id: id, ev: ev }); }, syncBodies: function (id) { handled.push({ id: id, sync: true }); },
    droneOn: function () {}, releaseSource: function (id) { released.push(id); }, stopSource: function (id) { stopped.push(id); },
    isSilenced: function () { return false; }, arm: function () {}
  };
  var Seam = { voices: voices, reps: {}, skip: {}, lastT: null, open: false, pipFlash: [0, 0], reduceMotion: false };
  var clock = { playing: true };
  var State = { seam: { version: 1, performances: perfs } };
  var env = new Function('stubs', 'with (stubs) {' + ['seamPlayTick', 'seamPlaySync', 'seamDropRep', 'seamPlayHalt', 'seamHasReps', 'seamSink', 'seamVoices', 'seamPipDraw', 'seamOnPlay']
    .map(fnSrc).join('\n') + ' return { seamPlayTick: seamPlayTick, seamPlaySync: seamPlaySync, seamPlayHalt: seamPlayHalt, seamOnPlay: seamOnPlay }; }');
  var api = env({
    Seam: Seam, State: State, Clock: { isPlaying: function () { return clock.playing; }, now: function () { return clock.now || 0; } },
    seamReplayCreate: F.seamReplayCreate, seamReplayAdvance: F.seamReplayAdvance, seamPlayWindow: F.seamPlayWindow,
    seamPip: { hidden: true, width: 192, height: 108 }, seamPipG: {}, drawSeamRoom: function () {}, Object: Object
  });
  return { api: api, handled: handled, released: released, clock: clock, Seam: Seam, State: State };
}

test('playback: ticking the composition clock replays the performance in its window with events equal to the live ones', function () {
  var live = recordLive(), perf = live.perf;
  var h = playbackHarness([perf]);
  var t0 = perf.t0 - 1, end = perf.t0 + perf.dur + 1, fps = 1 / 60;
  h.clock.playing = true;
  h.api.seamPlayTick(t0);               // first tick syncs (nothing in window yet)
  for (var t = t0 + fps; t <= end; t += fps) h.api.seamPlayTick(t);
  var evs = h.handled.filter(function (x) { return x.ev; }).map(function (x) { return x.ev; });
  assert.ok(evs.length > 20);
  assert.deepEqual(evs, live.room.events, 'the composition replays what was played live');
  h.handled.filter(function (x) { return x.ev; }).forEach(function (x) { assert.equal(x.id, 'seam:seam1'); });
  assert.deepEqual(h.released, ['seam:seam1'], 'the replay voices are released when the window ends');
  assert.deepEqual(Object.keys(h.Seam.reps), []);
});

test('playback: a jump (seek) rebuilds the room silently with no burst, then plays on; pause releases the voices', function () {
  var live = recordLive(), perf = live.perf, h = playbackHarness([perf]);
  h.api.seamPlayTick(perf.t0 + 0.5);
  var before = h.handled.length;
  h.api.seamPlayTick(perf.t0 + 7);      // jump forward by 6.5 s
  var burst = h.handled.slice(before).filter(function (x) { return x.ev; });
  assert.equal(burst.length, 0, 'a seek sounds nothing');
  assert.ok(h.Seam.reps.seam1, 'the replay room exists at the seek point');
  assert.ok(Math.abs(h.Seam.reps.seam1.room.now - 7) < 0.02, 'it was fast-forwarded to the seek point');
  h.api.seamPlayTick(perf.t0 + 7 + 1 / 60);
  h.api.seamPlayTick(perf.t0 + 7 + 2 / 60);
  assert.equal(h.released.length, 1, 'the old room voices were released on rebuild');
  h.clock.playing = false;
  h.api.seamPlayTick(perf.t0 + 7.1);
  assert.deepEqual(Object.keys(h.Seam.reps), [], 'pause drops every replay room');
  assert.ok(h.released.length >= 2, 'and releases their voices');
});

test('playback: disabled performances stay silent; two performances run on their own room clocks at the same time', function () {
  var a = recordLive().perf, b = clone(a); b.id = 'seam2'; b.t0 = a.t0 + 2;
  var dis = clone(a); dis.id = 'off'; dis.enabled = false;
  var h = playbackHarness([a, b, dis]);
  h.api.seamPlayTick(b.t0 + 1);
  assert.deepEqual(Object.keys(h.Seam.reps).sort(), ['seam1', 'seam2'], 'enabled ones only');
  assert.ok(Math.abs(h.Seam.reps.seam1.room.now - (b.t0 + 1 - a.t0)) < 0.02, 'room time = composition time - t0');
  assert.ok(Math.abs(h.Seam.reps.seam2.room.now - 1) < 0.02);
});

test('playback: a performance recorded just now is not sounded twice while the playhead is still inside its window', function () {
  var perf = recordLive().perf, h = playbackHarness([perf]);
  h.Seam.skip[perf.id] = true;
  h.Seam.lastT = perf.t0 + perf.dur - 0.1;
  h.api.seamPlayTick(perf.t0 + perf.dur - 0.08);
  assert.equal(h.handled.length, 0);
  assert.deepEqual(Object.keys(h.Seam.reps), []);
});

/* ───────── voices and Stop sound ───────── */

function fakeAudio() {
  var log = { osc: [], gains: [] };
  function param() { return { value: 0, setValueAtTime: function () {}, linearRampToValueAtTime: function () {}, exponentialRampToValueAtTime: function () {}, setTargetAtTime: function () {}, cancelScheduledValues: function () {} }; }
  var ctx = {
    currentTime: 1,
    createGain: function () { var g = { gain: param(), conn: [], connect: function (d) { g.conn.push(d); }, disconnect: function () {} }; log.gains.push(g); return g; },
    createOscillator: function () {
      var o = { frequency: param(), type: '', started: 0, stopped: [], connect: function () {}, start: function () { o.started++; }, stop: function (t) { o.stopped.push(t); } };
      log.osc.push(o); return o;
    }
  };
  return { ctx: ctx, log: log };
}

test('Seam voices: one bus into the given destination, Stop sound cuts every voice and stays silent until a user action arms it', function () {
  var fa = fakeAudio(), dest = { name: 'master' };
  var v = F.createSeamVoices(fa.ctx, dest);
  assert.equal(fa.log.gains[0].conn[0], dest, 'the Seam bus joins the destination it is given');
  v.droneOn('live');
  v.handle('live', { kind: 'mark', clock: 0, hz: 220, vel: 0.08 });
  v.handle('seam:a', { kind: 'body', id: 7, fa: 220, fb: 223, scarHz: 330 });
  v.handle('seam:a', { kind: 'ember', id: 1 });
  assert.equal(v.voiceCount(), 6, 'hit, drone, three body voices and a tick are alive');
  v.stopAll();
  assert.equal(v.voiceCount(), 0, 'all voices cut');
  assert.equal(v.isSilenced(), true);
  fa.log.osc.forEach(function (o) { assert.ok(o.stopped.length >= 1, 'every oscillator was told to stop'); });
  var made = fa.log.osc.length;
  v.handle('live', { kind: 'mark', clock: 1, hz: 330, vel: 0.08 });
  v.droneOn('live');
  v.syncBodies('live', { bodies: [{ id: 1, x: 0.5, y: 0.5, fa: 60, fb: 61, wear: 0, scarPitch: null }] });
  assert.equal(fa.log.osc.length, made, 'nothing sounds while silenced, whoever asks');
  v.arm();
  v.handle('live', { kind: 'mark', clock: 1, hz: 330, vel: 0.08 });
  assert.equal(fa.log.osc.length, made + 1, 'sound returns only after arm()');
});

test('Seam voices: releasing one source leaves the others playing; no new AudioContext is ever made', function () {
  var fa = fakeAudio(), v = F.createSeamVoices(fa.ctx, {});
  v.handle('seam:a', { kind: 'mark', clock: 0, hz: 220, vel: 0.08 });
  v.handle('seam:b', { kind: 'mark', clock: 0, hz: 220, vel: 0.08 });
  v.releaseSource('seam:a');
  assert.equal(v.voiceCount(), 1);
  v.stopSource('seam:b');
  assert.equal(v.voiceCount(), 0);
  var src = html.slice(html.indexOf('function createSeamVoices('), html.indexOf('SECTION 2 — CLOCK'));
  assert.equal(/new\s+(Ctor|AudioContext|webkitAudioContext)/.test(src), false);
});

test('Stop sound is always reachable: top bar button plus the panel bar, both silence everything and the Seam voices with it', function () {
  // Round 7 (FEAT-002): Stop sound is no longer "Seam voices only". The buttons call soundToggle, stopAllSound ducks the master
  // gain and stops every source, and the Seam voices are one registered group of it (still cut by Seam.voices.stopAll()).
  assert.ok(/id="btn-seam-stop"/.test(html) && /id="seam-stop"/.test(html));
  assert.ok(/addEventListener\('click', soundToggle\)/.test(script));
  assert.ok(/Sound\.registerGroup\('seam', function \(\) \{ if \(Seam\.voices\) Seam\.voices\.stopAll\(\)/.test(script));
  assert.ok(/Sound\.stopAll\(\)/.test(fnSrc('stopAllSound')));
  var bar = html.slice(html.indexOf('id="seam-bar"'), html.indexOf('id="seam-canvas"'));
  ['seam-rec', 'seam-stop', 'seam-reset', 'seam-full', 'seam-close'].forEach(function (id) { assert.ok(bar.indexOf('id="' + id + '"') !== -1, id); });
  assert.ok(html.indexOf('id="btn-seam-stop"') < html.indexOf('id="workspace"'), 'the top bar button is outside the Seam panel and the library drawers');
});

/* ───────── audio gate, single Ctor, honesty, drawing ───────── */

test('no audio before the Start Instrument click: voices need audioCtx, one Ctor per page, no external URLs', function () {
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1, 'index.html: still exactly one new Ctor( (createAudioStarter)');
  assert.equal((html.match(/new (?:window\.)?(?:AudioContext|webkitAudioContext)\(/g) || []).length, 0);
  assert.equal((between.match(/new Ctor\(/g) || []).length, 1);
  assert.equal(((html.slice(html.indexOf('<script>')).match(/= createSeamVoices\(/g)) || []).length, 1, 'the single call, inside seamVoices');
  assert.ok(/if \(!audioCtx \|\| !master\) return null;/.test(fnSrc('seamVoices')));
  assert.ok(/if \(Seam\.open \|\| !audioCtx\) return;/.test(fnSrc('seamOpen')));
  assert.equal(/https?:\/\/(?!www\.w3\.org)/.test(html.slice(html.indexOf('<script>'))), false);
  assert.equal(/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html), false);
});

test('honest labels: the UI separates event recording, rule replay and audio, and does not claim audio recording', function () {
  assert.ok(/Seam performance: touches are recorded, the rules play again/.test(html));
  assert.ok(/Audio is not recorded/.test(html));
  assert.equal(/records? (the )?audio|audio recording is available|audio is recorded/i.test(html.replace(/(?:Audio|no audio) is not recorded|no audio is recorded|audio recording[^.]*does not exist|Nothing here captures or stores sound/gi, '')), false);
  assert.ok(/does not play the Seam performance yet/.test(html));
});

test('export: the player says it does not play the Seam yet, and a project without seam exports as before', function () {
  var withSeam = clone(dog); withSeam.seam = goodSeam();
  var htmlOut = F.buildPlayerHtml(withSeam);
  assert.ok(htmlOut.indexOf('The exported player does not play the Seam performance yet.') !== -1);
  assert.equal(/https?:\/\//.test(htmlOut.replace(/www\.w3\.org/g, '')), false);
  var plain = F.buildPlayerHtml(clone(dog));
  assert.equal(plain.indexOf('seam-note'), -1);
  var committed = textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.player.html'));
  assert.equal(plain, committed, 'the committed Dog player is byte-identical to what this build produces');
  var exp = script.slice(script.indexOf("getElementById('btn-export-experience')"), script.indexOf("getElementById('btn-export-experience')") + 900);
  assert.ok(/does not play the Seam performance yet/.test(exp), 'the Export action also tells the user');
});

test('drawing: drawSeamRoom runs on any 2D context for fresh, played and replayed rooms, and between.html embeds the same block', function () {
  var calls = 0;
  var g = new Proxy({}, { get: function (t, k) { if (k in t) return t[k]; return function () { calls++; return { addColorStop: function () {} }; }; }, set: function (t, k, v) { t[k] = v; return true; } });
  var drawSrc = script.slice(script.indexOf('/* SEAM_DRAW_BEGIN */'), script.indexOf('/* SEAM_DRAW_END */') + '/* SEAM_DRAW_END */'.length);
  assert.ok(between.indexOf(drawSrc) !== -1, 'between.html embeds the same drawing code');
  var draw = new Function(S1 + drawSrc + '\nreturn drawSeamRoom;')();
  var fresh = F.createRoom(); draw(g, 400, 300, fresh, { flash: [0, 0], reduceMotion: false, replay: false });
  var r = started(); play(r);
  draw(g, 400, 300, r, { flash: [1, 1.5], reduceMotion: true, replay: false });
  draw(g, 192, 108, F.seamReplayCreate(F.seamPerformanceFromRoom(r, 0, 'x', 'a')).room, { flash: [0, 0], reduceMotion: false, replay: true });
  assert.ok(calls > 100);
});

test('full screen: Fullscreen API with a fixed-position fallback, an always visible Exit, Escape leaves the fallback', function () {
  var full = fnSrc('seamEnterFull');
  assert.ok(/requestFullscreen/.test(full) && /webkitRequestFullscreen/.test(full) && /seam-fixed/.test(full));
  assert.ok(/Exit full screen/.test(fnSrc('seamSyncButtons')));
  assert.ok(/#seam-panel\.seam-fixed \{[^}]*position: fixed/.test(html));
  assert.ok(/key === 'Escape' && seamPanel\.classList\.contains\('seam-fixed'\)/.test(script));
});

test('record: Rec needs a playing transport, starts a fresh room, closes on pause or seek, stores touches in State.seam', function () {
  var start = fnSrc('seamRecStart'), stop = fnSrc('seamRecStop');
  assert.ok(/btn-play'\)\.click\(\)/.test(start) && /createRoom\(\)/.test(start) && /t0: Clock\.now\(\)/.test(start));
  assert.ok(/seamPerformanceFromRoom\(room, rec\.t0/.test(stop) && /recordHistory\('Record Seam performance'\)/.test(stop));
  assert.ok(/seamRecStop\(/.test(fnSrc('settleInteractions')), 'pause, seek, end, blur and hidden tab close the recording');
  assert.ok(/touchUp\(room\)/.test(stop), 'a touch still held is closed as a hold');
});

/* ───────── review round ───────── */

test('review: a just-recorded window is not sounded a second time while the playhead crosses it (skip guard)', function () {
  var live = recordLive(), perf = live.perf, h = playbackHarness([]), fps = 1 / 60, t = perf.t0 + 1;
  h.api.seamPlayTick(t);                 // the playhead is running inside the window, before the performance exists
  h.State.seam.performances.push(perf);
  h.Seam.skip[perf.id] = true;           // what stopping a recording does
  for (t += fps; t <= perf.t0 + perf.dur + 0.5; t += fps) h.api.seamPlayTick(t);
  assert.equal(h.handled.filter(function (x) { return x.ev; }).length, 0, 'nothing sounds while the guard is set');
  assert.equal(Object.keys(h.Seam.reps).length, 0);
  assert.equal(h.Seam.skip[perf.id], undefined, 'the guard clears once the window has passed');
  var h2 = playbackHarness([]); t = perf.t0 + 1;   // control: without the guard the same window does sound
  h2.api.seamPlayTick(t); h2.State.seam.performances.push(perf);
  for (t += fps; t <= perf.t0 + perf.dur + 0.5; t += fps) h2.api.seamPlayTick(t);
  assert.ok(h2.handled.filter(function (x) { return x.ev; }).length > 20);
  var stop = fnSrc('seamRecStop');
  assert.ok(stop.indexOf('Seam.skip[perf.id] = true') !== -1 && stop.indexOf('Seam.skip[perf.id] = true') < stop.indexOf("recordHistory('Record Seam performance')"), 'the recorder sets it');
});

function deleteKeyHarness(selKind) {
  var src = script.slice(script.indexOf("document.addEventListener('keydown', function (e) {\n  if (e.key !== 'Delete'"));
  var end = src.indexOf('\n});\n');
  var body = src.slice("document.addEventListener('keydown', ".length, end + 2);
  var log = { history: [], changed: 0 };
  var perfs = [{ id: 'seam1', label: 'Seam 1' }];
  var State = { seam: { performances: perfs }, takes: [], notes: [] };
  var TL = { sel: { kind: selKind, id: 'seam1' } };
  var handler = new Function('s', 'with (s) { return ' + body + '; }')({
    State: State, TL: TL, seamPerfIndex: function (id) { return perfs.findIndex(function (p) { return p.id === id; }); },
    recordHistory: function (l) { log.history.push(l); }, seamStateChanged: function () { log.changed++; },
    renderInspector: function () {}, renderTimeline: function () {}, Clock: { now: function () { return 0; } },
    tlTakeIndex: function () { return -1; }, afterTakesChange: function () {}, commitNotesEdit: function () {}
  });
  return { handler: handler, log: log, perfs: perfs, TL: TL };
}

test('review: the Delete key removes a Seam performance with one undo entry and refreshes the Seam state', function () {
  var h = deleteKeyHarness('seam'), prevented = false;
  h.handler({ key: 'Delete', target: { tagName: 'DIV' }, preventDefault: function () { prevented = true; } });
  assert.ok(prevented);
  assert.equal(h.perfs.length, 0);
  assert.deepEqual(h.log.history, ['Delete Seam 1'], 'exactly one undo entry, so the unsaved flag and Undo follow');
  assert.equal(h.log.changed, 1);
  assert.equal(h.TL.sel, null);
});

test('review: replay runs with the rules stored in the performance when they are valid', function () {
  var keep = JSON.stringify(F.BT);
  // record under different rules (clock A period 5 s, ember life 12 s), then put the build constants back
  F.BT.PERIOD_A = 5; F.BT.EMBER_LIFE = 12;
  var live = recordLive();
  assert.equal(live.perf.rules.clockA.period, 5);
  F.BT.PERIOD_A = 4; F.BT.EMBER_LIFE = 20;
  var plan = F.seamRulesPlan(live.perf.rules);
  assert.equal(plan.mode, 'stored');
  var rep = F.seamReplayCreate(live.perf), got = [];
  F.seamReplayAdvance(rep, live.perf.dur, function (ev) { got.push(ev); });
  assert.deepEqual(got, live.room.events, 'the replay equals the live performance made under the stored rules');
  assert.equal(JSON.stringify(F.BT), keep, 'the build constants are restored after every create and advance');
  // control: the same touches under this build rules sound different, which is what the old replay did
  var cur = clone(live.perf); cur.rules = F.betweenRules();
  var rc = F.seamReplayCreate(cur), gc = [];
  F.seamReplayAdvance(rc, cur.dur, function (ev) { gc.push(ev); });
  assert.notDeepEqual(gc, got);
  assert.equal(F.seamSummary(live.perf).replayRules, 'stored');
});

test('review: rules this build cannot run fall back to the current rules and say why', function () {
  var live = recordLive(), base = F.betweenRules();
  assert.equal(F.seamRulesPlan(base).mode, 'stored');
  [
    function (r) { delete r.clockA; },
    function (r) { r.clockA.euclid = [3, 8]; },
    function (r) { r.clockB.scale = 'other'; },
    function (r) { r.tapMaxSeconds = -1; },
    function (r) { r.maxBodies = 2.5; },
    function (r) { r.scarRadius = NaN; },
    function () {}
  ].forEach(function (mut, i) {
    var r = clone(base); mut(r);
    var plan = F.seamRulesPlan(i === 6 ? null : r);
    if (i === 6) { assert.equal(plan.mode, 'current'); assert.ok(plan.reason.length > 0); return; }
    if (i < 6) { assert.equal(plan.mode, 'current', 'case ' + i); assert.ok(plan.reason.length > 0); }
  });
  var bad = clone(live.perf); bad.rules = {};
  var rep = F.seamReplayCreate(bad), got = [];
  F.seamReplayAdvance(rep, bad.dur, function (e) { got.push(e); });
  assert.deepEqual(got, live.room.events, 'with no usable stored rules the current rules replay it');
  assert.equal(F.seamSummary(bad).replayRules, 'current');
  assert.ok(F.seamSummary(bad).replayWhy.length > 0);
});
