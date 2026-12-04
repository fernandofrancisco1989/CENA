'use strict';
/**
 * test.confluence.cjs - Round 5 functional fixes (FEAT-003): Load demo piece vs Rebuild storyboard,
 * unsaved-work protection, note length fidelity, notes in the exported player, one Stage tool.
 * Pure helpers come from test.cjs through the shared extraction; app functions are run against stubs.
 * Nothing here proves real rendering, touch, audio or any browser behaviour.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');
var html = textio.readText(path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var S1 = html.slice(html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC'),
  html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK'));
var fns = new Function(S1 + '\nreturn { parseShots: parseShots, carryTransitions: carryTransitions, validateProject: validateProject,' +
  ' needsReplaceConfirm: needsReplaceConfirm, buildPlayerHtml: buildPlayerHtml, PLAYER_SCRIPT: PLAYER_SCRIPT, validateNotes: validateNotes, STAGE_TOOLS: STAGE_TOOLS, stageToolFlags: stageToolFlags, stageToolText: stageToolText };')();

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

/* ── Load demo piece vs Rebuild storyboard ── */

function storyboardHarness(editorText) {
  var env = {
    errors: [], history: [], editor: { value: editorText },
    State: {
      sceneText: 'WIDE | 5 | old', shots: [{ index: 0, type: 'WIDE', duration: 5, text: 'old', start: 0 }],
      channels: { v1: { x: [{ t: 0, v: 0.5 }] }, v2: {} }, takes: [{ id: 1, label: 'Take 1' }],
      notes: [{ t: 1, hz: 220, vel: 0.9, bright: 0.5, src: 'theremin', dur: 1.2 }]
    },
    pattern: { kick: [0, 4], rim: [4], hat: [2] }
  };
  var src = fnSrc('buildStoryboard');
  var factory = new Function('env', 'fns',
    'var State = env.State, parseShots = fns.parseShots, carryTransitions = fns.carryTransitions,' +
    ' document = { getElementById: function () { return env.editor; } },' +
    ' showError = function (m) { env.errors.push(m); }, recalcStarts = function () { var a = 0; State.shots.forEach(function (s) { s.start = a; a += s.duration; }); },' +
    ' recordHistory = function (l) { env.history.push(l); }, renderStoryboard = function () {}, renderTimeline = function () {}, Clock = { now: function () { return 0; } };\n' +
    src + '\nreturn buildStoryboard;');
  env.run = factory(env, fns);
  return env;
}

test('Rebuild storyboard changes only the shots: channels, takes, notes, step pattern and drafts stay identical', function () {
  var h = storyboardHarness('CLOSE | 3 | new line\nWIDE | 2 | another');
  var before = JSON.stringify({ c: h.State.channels, t: h.State.takes, n: h.State.notes, p: h.pattern });
  h.run();
  assert.deepEqual(h.State.shots.map(function (s) { return s.text; }), ['new line', 'another']);
  assert.equal(JSON.stringify({ c: h.State.channels, t: h.State.takes, n: h.State.notes, p: h.pattern }), before);
  assert.equal(h.editor.value, 'CLOSE | 3 | new line\nWIDE | 2 | another', 'the draft text is not rewritten');
  assert.deepEqual(h.history, ['Build storyboard']);
});

test('Rebuild storyboard with no valid shot leaves the storyboard as it was (validate before mutate)', function () {
  var h = storyboardHarness('this is not a shot');
  var before = JSON.stringify(h.State);
  h.run();
  assert.equal(JSON.stringify(h.State), before);
  assert.equal(h.history.length, 0, 'no history entry for a rebuild that changed nothing');
  assert.ok(h.errors.length >= 1);
});

test('Load demo piece is the only replace: it goes through the validated replace path and never through buildStoryboard', function () {
  var ld = fnSrc('loadDemo');
  assert.ok(/replaceProject\(JSON\.parse\(JSON\.stringify\(PIECE_JSON\)\), 'Load demo piece'\)/.test(ld));
  assert.equal(/buildStoryboard|State\.sceneText|State\.bpm/.test(ld), false, 'no partial state writes');
  assert.ok(/id="btn-load-demo"[^>]*>Load demo piece</.test(html));
  assert.ok(/id="btn-build-sb"[^>]*>Rebuild storyboard from text</.test(html));
  var bs = fnSrc('buildStoryboard');
  assert.equal(/State\.(channels|takes|notes|bpm|overlayStrokes)\s*=|SeqState|Clock\.setBPM/.test(bs), false, 'buildStoryboard never writes the other layers');
});

test('the embedded demo piece validates, so Load demo piece can never open an invalid document', function () {
  var m = /var PIECE_JSON = (\{.*\});\n/.exec(script);
  assert.ok(m, 'PIECE_JSON is embedded');
  var v = fns.validateProject(JSON.parse(m[1]));
  assert.equal(v.ok, true, v.errors.join(' '));
});

/* ── Unsaved human work ── */

test('needsReplaceConfirm asks only when work is unsaved AND there is something to lose', function () {
  assert.equal(fns.needsReplaceConfirm(true, true), true);
  assert.equal(fns.needsReplaceConfirm(false, true), false);
  assert.equal(fns.needsReplaceConfirm(true, false), false);
  assert.equal(fns.needsReplaceConfirm(false, false), false);
  assert.equal(fns.needsReplaceConfirm(undefined, true), false);
  assert.equal(fns.needsReplaceConfirm('yes', true), false, 'only a real true counts');
});

test('dirty flag wiring: set by history and notes, cleared by Save, replace and boot; beforeunload only when dirty', function () {
  assert.ok(/Hist\.push\(snap, label\);\s*markDirty\(\);/.test(fnSrc('recordHistory')));
  assert.ok(/markDirty\(\);\s*recNoteLive = n;/.test(fnSrc('recordNote')));
  assert.ok(/dirty = false;/.test(fnSrc('resetHistory')), 'Open, replace and boot go through resetHistory');
  assert.ok(/applyProject\(obj\)/.test(fnSrc('loadProjectObject')) && /resetHistory\(\)/.test(fnSrc('applyProject')));
  var sv = fnSrc('saveProject');
  assert.ok(sv.indexOf('downloadBlob(') !== -1 && sv.indexOf('dirty = false') > sv.indexOf('downloadBlob('));
  var bu = script.slice(script.indexOf("addEventListener('beforeunload'"), script.indexOf("addEventListener('beforeunload'") + 160);
  assert.ok(/if \(!dirty\) return;/.test(bu));
});

test('replace dialog wiring: in-page alertdialog, confirm before loadProjectObject, Cancel and Escape change nothing', function () {
  assert.ok(/id="confirm-replace" role="alertdialog" aria-modal="true"/.test(html));
  ['confirm-save', 'confirm-replace-btn', 'confirm-cancel'].forEach(function (id) { assert.ok(html.indexOf('id="' + id + '"') !== -1, id); });
  assert.equal(/window\.confirm|[^.\w]confirm\(/.test(script), false, 'no window.confirm');
  var rp = fnSrc('replaceProject');
  assert.ok(rp.indexOf('validateProject(obj)') < rp.indexOf('confirmReplace('), 'an invalid file is reported before any question');
  assert.ok(rp.indexOf('confirmReplace(') < rp.indexOf('loadProjectObject(obj, label)'), 'confirm happens before loadProjectObject');
  var cr = fnSrc('confirmReplace');
  assert.ok(/needsReplaceConfirm\(dirty, projectHasContent\(\)\)/.test(cr));
  assert.equal(/loadProjectObject|applyProject|State\./.test(cr), false, 'opening the dialog mutates nothing');
  var cancel = script.slice(script.indexOf("getElementById('confirm-cancel')"), script.indexOf("getElementById('confirm-cancel')") + 80);
  assert.ok(/closeConfirm\)/.test(cancel), 'Cancel only closes');
  assert.ok(/Escape[\s\S]{0,80}closeConfirm\(\)/.test(script.slice(script.indexOf("confirmEl.addEventListener('keydown'"))));
  // every whole-project replace goes through replaceProject
  assert.ok(/replaceProject\(obj, 'Open project'\)/.test(script));
  assert.ok(/replaceProject\(doc, 'Play the piece'/.test(fnSrc('playPiece')));
  assert.ok(/replaceProject\(/.test(fnSrc('loadDemo')));
});

/* confirmReplace behaviour against a stub: proceeds at once when safe, waits when at risk */
function confirmHarness(dirtyFlag, content) {
  var env = { dirty: dirtyFlag, content: content, shown: false, ran: 0, title: '', desc: '' };
  var els = {
    'confirm-title': { set textContent(v) { env.title = v; } },
    'confirm-desc': { set textContent(v) { env.desc = v; } }
  };
  var confirmEl = { set hidden(v) { env.shown = !v; }, get hidden() { return !env.shown; } };
  var f = new Function('env', 'fns', 'confirmEl', 'els',
    'var confirmPending = null, confirmReturnFocus = null, document = { activeElement: null, getElementById: function (i) { return els[i]; } };' +
    'var needsReplaceConfirm = fns.needsReplaceConfirm;' +
    'function confirmButtons() { return [{ focus: function () {} }]; }' +
    'function projectHasContent() { return env.content; }' +
    'var dirty = env.dirty;' +
    fnSrc('confirmReplace') + '\nreturn { ask: confirmReplace, pending: function () { return confirmPending; } };');
  var api = f(env, fns, confirmEl, els);
  return { env: env, api: api };
}

test('confirmReplace runs at once when nothing is at risk and waits (running nothing) when work is unsaved', function () {
  var safe = confirmHarness(false, true);
  var ran = 0;
  safe.api.ask('Open project', function () { ran++; });
  assert.equal(ran, 1);
  assert.equal(safe.env.shown, false);
  var risky = confirmHarness(true, true);
  var ran2 = 0;
  risky.api.ask('Load demo piece', function () { ran2++; });
  assert.equal(ran2, 0, 'nothing happens until the user chooses');
  assert.equal(risky.env.shown, true);
  assert.ok(/Load demo piece/.test(risky.env.desc));
  assert.equal(typeof risky.api.pending(), 'function');
});

/* ── Recorded note length: the held length reaches the voice ── */

function noteSchedulerHarness(notes) {
  var start = script.indexOf('var Scheduler = (function () {');
  var endMark = 'return { start: start, stop: stop, reset: reset, syncNotes: syncNotes };\n})();';
  var end = script.indexOf(endMark, start);
  assert.ok(start !== -1 && end > start);
  var src = script.slice(start, end) + 'return { start: start, stop: stop, reset: reset, syncNotes: syncNotes };\n})()';
  var env = { played: [], now: 100, State: { notes: notes } };
  var factory = new Function('env',
    'var State = env.State, applyTakeSoundToNote = function (n) { return { hz: n.hz, vel: n.vel, bright: n.bright }; }, noteCursor = function (n, t) { var i = 0; while (i < n.length && n[i].t < t) i++; return i; }, nextGridStep = function () { return 0; }, beatInterval = function () { return 0.6; },' +
    'swingOffset = function () { return 0; }, Music = { swing: 0 }, SeqState = { getSteps: function () { return 16; }, isActive: function () { return false; } },' +
    'Clock = { getBPM: function () { return 100; } }, audioCtx = { get currentTime() { return env.now; } },' +
    'setInterval = function () { return 1; }, clearInterval = function () {},' +
    'AudioEngine = { isInitialized: function () { return true; }, stopVoices: function () {}, playMetro: function () {}, playKick: function () {}, playRim: function () {}, playHat: function () {},' +
    ' playKey: function (t, hz, vel, bright, dur) { env.played.push({ t: t, hz: hz, dur: dur }); } };\n' +
    'var Scheduler = ' + src.replace(/^var Scheduler = /, '') + ';\nreturn Scheduler;');
  return { env: env, sched: factory(env) };
}

test('a note held 1.2 s is scheduled with dur 1.2 (it used to reach the voice without any length)', function () {
  var h = noteSchedulerHarness([{ t: 1, hz: 220, vel: 0.9, bright: 0.5, src: 'theremin', dur: 1.2 }, { t: 3, hz: 330, dur: 0.25 }]);
  h.sched.start(100, 0);
  h.env.now = 101.0; h.sched.start(101, 1.0);
  assert.deepEqual(h.env.played.map(function (p) { return p.dur; }), [1.2]);
  h.env.now = 103.0; h.sched.start(103, 3.0);
  assert.deepEqual(h.env.played.map(function (p) { return p.dur; }), [1.2, 0.25]);
});

function playKeyHarness() {
  var env = { gains: [], stops: [], started: 0 };
  function param(log) {
    return { value: 0, setValueAtTime: function (v, t) { log.push(['set', v, t]); }, linearRampToValueAtTime: function (v, t) { log.push(['lin', v, t]); },
      exponentialRampToValueAtTime: function (v, t) { log.push(['exp', v, t]); } };
  }
  var audioCtx = {
    createOscillator: function () { return { frequency: param([]), detune: param([]), connect: function () {}, disconnect: function () {}, addEventListener: function () {} }; },
    createBiquadFilter: function () { return { frequency: param([]), Q: {}, connect: function () {}, disconnect: function () {} }; },
    createGain: function () { return { gain: param(env.gains), connect: function () {}, disconnect: function () {} }; }
  };
  var src = fnSrc('playKey');
  var f = new Function('env', 'audioCtx',
    'var initialized = true, keysGain = {}, startVoice = function (s, t, end) { env.stops.push(end); env.started++; };\n' + src + '\nreturn playKey;');
  return { env: env, play: f(env, audioCtx) };
}

test('playKey sustains for the real length and releases after it; without dur it keeps the short decay', function () {
  var h = playKeyHarness();
  h.play(10, 440, 0.8, 0.5, 1.2);
  var sustainEnd = h.env.gains.filter(function (g) { return g[0] === 'set' && Math.abs(g[2] - 11.2) < 1e-9; });
  assert.equal(sustainEnd.length, 1, 'gain holds until time + 1.2');
  var rel = h.env.gains.filter(function (g) { return g[0] === 'exp'; }).map(function (g) { return g[2]; });
  assert.deepEqual(rel.map(function (t) { return +t.toFixed(3); }), [11.32], 'release ends 0.12 s after the held length');
  assert.ok(h.env.stops.every(function (e) { return e >= 11.32; }), 'oscillators run through the whole held note');
  var d = playKeyHarness();
  d.play(10, 440, 0.8, 0.5);   // live play: no dur
  assert.deepEqual(d.env.gains.filter(function (g) { return g[0] === 'exp'; }).map(function (g) { return +g[2].toFixed(3); }), [10.45]);
  assert.ok(d.env.stops.every(function (e) { return Math.abs(e - 10.46) < 1e-9; }));
  var z = playKeyHarness();
  z.play(10, 440, 0.8, 0.5, 0);  // a note whose length was never closed
  assert.ok(z.env.stops.every(function (e) { return Math.abs(e - 10.46) < 1e-9; }), 'dur 0 falls back to the default length');
});

/* recording: real held length, also across a pitch change */
function recorderHarness() {
  var env = { now: 0, notes: [], history: [] };
  var src = fnSrc('endRecordedNote') + '\n' + fnSrc('recordNote');
  var f = new Function('env',
    'var State = { notes: env.notes }, recNoteLive = null, notesUncommitted = false, notesRecArmed = true, NOTES_MAX = 100,' +
    ' Clock = { isPlaying: function () { return true; }, now: function () { return env.now; }, getTotalDuration: function () { return 20; } },' +
    ' noteCursor = function (n, t) { var i = 0; while (i < n.length && n[i].t < t) i++; return i; },' +
    ' Scheduler = { syncNotes: function () {} }, renderNotesStatus = function () {}, showError = function () {}, markDirty = function () {},' +
    ' recordHistory = function (l) { env.history.push(l); };\n' + src + '\nreturn { rec: recordNote, end: endRecordedNote };');
  return { env: env, api: f(env) };
}

test('recorded notes keep the real held length, pitch change included, with one history entry per gesture', function () {
  var h = recorderHarness();
  h.env.now = 2; h.api.rec(220, 0.9, 0.5, 'theremin');
  h.env.now = 3.2; h.api.end();                       // released after 1.2 s
  assert.ok(Math.abs(h.env.notes[0].dur - 1.2) < 1e-9);
  h.env.now = 5; h.api.rec(220, 0.9, 0.5, 'theremin');
  h.env.now = 5.5; h.api.rec(330, 0.9, 0.5, 'theremin'); // pitch change closes the first at 0.5 s
  h.env.now = 6.75; h.api.end();
  assert.deepEqual(h.env.notes.map(function (n) { return +n.dur.toFixed(3); }), [1.2, 0.5, 1.25]);
  assert.equal(h.env.history.length, 2, 'one entry for each pointer gesture');
});

/* ── Notes in the exported player ── */

function baseProject(notes) {
  var p = {
    version: 1, bpm: 96, sceneText: 'WIDE | 5.0 | Test',
    shots: [{ index: 0, type: 'WIDE', duration: 5, text: 'Test', start: 0 }],
    keyframes: { v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 5, x: 0.5, y: 0.5, scale: 1 }], v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 5, x: 0.3, y: 0.6, scale: 1 }] },
    overlayStrokes: [], stepPattern: { kick: [], rim: [], hat: [] }, trackMutes: { a1: false, a2: false }
  };
  if (notes) p.notes = notes;
  return p;
}

/** Run the exported player's script against stubs. Returns the audio log and a way to advance time. */
function runPlayer(project) {
  var log = { osc: [], ctxCreated: 0, stops: [] };
  var now = 0, perf = 0, rafCb = null;
  function param() { return { value: 0, setValueAtTime: function () {}, linearRampToValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }; }
  function Ctx() {
    log.ctxCreated++;
    this.state = 'running'; this.sampleRate = 8000; this.destination = {};
    Object.defineProperty(this, 'currentTime', { get: function () { return now; } });
    this.resume = function () { return { then: function (f) { f(); } }; };
    this.createOscillator = function () {
      var o = { type: '', frequency: param(), detune: param(), connect: function () {}, start: function (t) { log.osc.push({ type: o.type, hz: o.frequencyHz, t: t, o: o }); },
        stop: function (t) { o.stopAt = t; log.stops.push(t); } };
      return o;
    };
    this.createGain = function () { return { gain: param(), connect: function () {} }; };
    this.createBiquadFilter = function () { return { frequency: param(), Q: {}, connect: function () {} }; };
    this.createBuffer = function (c, n) { return { getChannelData: function () { return new Float32Array(n); } }; };
    this.createBufferSource = function () { return { connect: function () {}, start: function () {} }; };
  }
  var g2d = new Proxy({}, { get: function (t, k) { return k in t ? t[k] : function () {}; }, set: function (t, k, v) { t[k] = v; return true; } });
  var canvas = { width: 640, height: 360, getContext: function () { return g2d; } };
  var btn = { textContent: '' }, status = { textContent: '' };
  var els = { c: canvas, b: btn, s: status };
  var document = { getElementById: function (id) { return els[id]; }, createElement: function () { return { setAttribute: function () {} }; } };
  var win = { AudioContext: Ctx };
  var perfObj = { now: function () { return perf; } };
  var script2 = fns.PLAYER_SCRIPT;
  var run = new Function('PROJECT', 'document', 'window', 'performance', 'requestAnimationFrame', script2);
  run(project, document, win, perfObj, function (cb) { rafCb = cb; });
  // frequency is set through setValueAtTime in the player: capture it per oscillator
  return {
    log: log, btn: btn,
    press: function () { btn.onclick(); },
    advance: function (sec) { now += sec; perf += sec * 1000; if (rafCb) { var cb = rafCb; rafCb = null; cb(); } },
    ctxCreated: function () { return log.ctxCreated; }
  };
}

test('the exported player embeds notes and plays each one at its time, creating audio only on Play', function () {
  var notes = [
    { t: 0.5, hz: 220, vel: 0.9, bright: 0.4, src: 'theremin', dur: 1.2 },
    { t: 2, hz: 330, vel: 0.7, src: 'keys', dur: 0.3 }
  ];
  var out = fns.buildPlayerHtml(baseProject(notes));
  assert.ok(out.indexOf('"hz":220') !== -1 && out.indexOf('"dur":1.2') !== -1, 'the notes are in the page data');
  assert.ok(out.indexOf('function key(n,tm)') !== -1 && out.indexOf('snotes()') !== -1, 'the schedule code is in the page');
  assert.equal(/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(out), false);
  var p = runPlayer(JSON.parse(JSON.stringify(baseProject(notes))));
  assert.equal(p.ctxCreated(), 0, 'no AudioContext before the Play press');
  p.press();
  assert.equal(p.ctxCreated(), 1);
  for (var i = 0; i < 60; i++) p.advance(0.05);   // 3 s of playback
  var saw = p.log.osc.filter(function (o) { return o.type === 'sawtooth'; });
  assert.equal(saw.length, 2, 'one voice for each note, no repeat');
  assert.ok(Math.abs(saw[0].t - 0.55) < 0.2 && Math.abs(saw[1].t - 2.05) < 0.2, 'start times follow the note times: ' + saw.map(function (o) { return o.t; }));
  assert.ok(saw[0].o.stopAt - saw[0].t > 1.2 && saw[0].o.stopAt - saw[0].t < 1.6, 'the 1.2 s note runs for its held length');
  assert.ok(saw[1].o.stopAt - saw[1].t < 0.6, 'the short note ends soon');
});

test('Stop in the exported player stops sounding notes; a project without notes still plays', function () {
  var p = runPlayer(baseProject([{ t: 0.1, hz: 440, vel: 0.8, src: 'keys', dur: 30 }]));
  p.press();
  p.advance(0.2);
  var saw = p.log.osc.filter(function (o) { return o.type === 'sawtooth'; });
  assert.equal(saw.length, 1);
  p.log.stops.length = 0;
  p.press();   // Stop
  assert.ok(p.log.stops.length >= 1, 'the held note is stopped at once');
  var q = runPlayer(baseProject());
  q.press(); q.advance(0.3);
  assert.equal(q.log.osc.filter(function (o) { return o.type === 'sawtooth'; }).length, 0);
});

test('the player ignores unusable note entries and validateProject still guards the document', function () {
  var p = runPlayer(baseProject([{ t: 'x', hz: 440 }, { t: 1, hz: -5 }, { t: 99, hz: 440, vel: 1, src: 'keys' }, { t: 1, hz: 440, vel: 1, src: 'keys', dur: 0.2 }]));
  p.press();
  for (var i = 0; i < 40; i++) p.advance(0.05);
  assert.equal(p.log.osc.filter(function (o) { return o.type === 'sawtooth'; }).length, 1);
  var bad = baseProject([{ t: 1, hz: 5, vel: 1, src: 'keys' }]);
  assert.throws(function () { fns.buildPlayerHtml(bad); }, /notes\[0\]\.hz/);
});

/* ── One Stage tool ── */

test('stageToolFlags: exactly one tool is active at a time and unknown names mean Select', function () {
  assert.deepEqual(fns.STAGE_TOOLS, ['select', 'draw', 'capture', 'theremin']);
  fns.STAGE_TOOLS.forEach(function (t) {
    var f = fns.stageToolFlags(t);
    var on = ['draw', 'capture', 'theremin'].filter(function (k) { return f[k]; });
    assert.equal(on.length, t === 'select' ? 0 : 1, t);
    if (t !== 'select') assert.equal(on[0], t);
  });
  assert.deepEqual(fns.stageToolFlags('nonsense'), { draw: false, capture: false, theremin: false });
  fns.STAGE_TOOLS.forEach(function (t) {
    assert.ok(fns.stageToolText(t, 'v1').indexOf(t.charAt(0).toUpperCase() + t.slice(1) + ':') === 0, 'status line names the tool');
  });
  assert.ok(/V2 ribbon/.test(fns.stageToolText('capture', 'v2')) && /both V1 and V2/.test(fns.stageToolText('capture', 'pair')));
});

function toolHarness() {
  var env = { finished: 0, ended: 0, ui: 0, touch: 0, rendered: 0, strokeDropped: false };
  var f = new Function('env', 'fns',
    'var STAGE_TOOLS = fns.STAGE_TOOLS, stageToolFlags = fns.stageToolFlags, stageToolText = fns.stageToolText,' +
    ' State = { drawMode: false }, captureArmed = false, thereminOn = false, thereminPos = { x: 1, y: 1 }, thereminLast = 5, currentStroke = [1],' +
    ' thereminNote = { textContent: \'x\' }, Clock = { now: function () { return 0; } }, stageTool = "select",' +
    ' finishAllGestures = function () { env.finished++; }, endRecordedNote = function () { env.ended++; }, renderStage = function () { env.rendered++; },' +
    ' syncStageToolUi = function () { env.ui++; };\n' +
    fnSrc('setStageTool') + '\nreturn { set: setStageTool, state: function () { return { tool: stageTool, draw: State.drawMode, capture: captureArmed, theremin: thereminOn, stroke: currentStroke, pos: thereminPos }; } };');
  return { env: env, api: f(env, fns) };
}

test('setStageTool keeps the three stage flags mutually exclusive across every transition and closes what was live', function () {
  var h = toolHarness();
  fns.STAGE_TOOLS.forEach(function (from) {
    fns.STAGE_TOOLS.forEach(function (to) {
      h.api.set(from); h.api.set(to);
      var st = h.api.state();
      assert.equal(st.tool, to);
      assert.equal([st.draw, st.capture, st.theremin].filter(Boolean).length, to === 'select' ? 0 : 1, from + ' -> ' + to);
    });
  });
  var g = toolHarness();
  g.api.set('capture'); g.api.set('theremin');
  assert.ok(g.env.finished >= 1, 'leaving Capture commits the live gesture');
  var n = g.env.ended;
  g.api.set('select');
  assert.equal(g.env.ended, n + 1, 'leaving Theremin ends the held note');
  assert.equal(g.api.state().pos, null, 'Theremin position is cleared');
  var d = toolHarness();
  d.api.set('draw'); d.api.set('select');
  assert.equal(d.api.state().stroke, null, 'an unfinished stroke is dropped');
  d.api.set('bogus');
  assert.equal(d.api.state().tool, 'select');
});

test('the stage tool controls route through setStageTool, and the tool strip under the stage shows the active tool options', function () {
  // Round 7: #draw-mode-btn (a second Draw entry on the stage) is removed, Draw is reached through #tool-draw only.
  // The capture and theremin options moved from the inspector column to a strip under the tool buttons (#insp-tool).
  assert.equal(html.indexOf('id="draw-mode-btn"'), -1, 'one Draw entry only');
  assert.equal(/drawBtn/.test(script), false);
  ['btn-capture', 'btn-theremin', 'capture-target', 'btn-rec-notes', 'btn-clear-notes', 'notes-count'].forEach(function (id) {
    assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id + ' exists exactly once');
  });
  assert.ok(/captureBtn\.addEventListener\('click', function \(\) \{ setStageTool\(captureArmed \? 'select' : 'capture'\); \}\)/.test(script));
  assert.ok(/thereminBtn\.addEventListener\('click', function \(\) \{ setStageTool\(thereminOn \? 'select' : 'theremin'\); \}\)/.test(script));
  assert.ok(/id="stage-tools" role="group"/.test(html) && /id="stage-tool-status" role="status" aria-live="polite"/.test(html));
  ['select', 'draw', 'capture', 'theremin'].forEach(function (t) { assert.ok(new RegExp('id="tool-' + t + '" data-tool="' + t + '"').test(html), t); });
  var insp = html.slice(html.indexOf('<section id="insp-tool"'), html.indexOf('<section id="timeline-panel"'));
  assert.ok(html.indexOf('<section id="insp-tool"') > html.indexOf('id="stage-toolbar"') && html.indexOf('<section id="insp-tool"') < html.indexOf('<section id="timeline-panel"'), 'the options strip sits in the stage box');
  ['capture-target', 'btn-capture', 'btn-rec-notes', 'tool-scale', 'tool-root'].forEach(function (id) { assert.ok(insp.indexOf('id="' + id + '"') !== -1, id + ' lives in the tool strip'); });
  assert.ok(/Rec notes records Theremin notes only/.test(insp), 'the Keys limitation is stated');
  assert.ok(/thereminOn && !State\.drawMode && !captureArmed/.test(script), 'thereminActive keeps its semantics');
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
});

/* ── Review round: unsaved work that the undo history does not hold ── */

function looseHarness() {
  var env = { dirty: false, dirtyLoose: false, notes: [], hist: false };
  var make = new Function('env', 'var State = { notes: [], seam: { performances: [] }, takes: [], overlayStrokes: [] };' +
    'var Hist = { canUndo: function () { return env.hist; } };' +
    'var dirty = false, dirtyLoose = false;' +
    'function snapshotState() { return "s"; }' +
    'function createHistory() { return { push: function () {}, canUndo: function () { return false; } }; }' +
    'function syncHistoryButtons() {}' +
    fnSrc('markLoose') + fnSrc('projectHasContent') + fnSrc('resetHistory') +
    'return { markLoose: markLoose, projectHasContent: projectHasContent, resetHistory: resetHistory, get dirty() { return dirty; } };');
  return make(env);
}

test('review: an edit the undo history does not hold (BPM, scene draft, look, FX, music, mutes, clips) still counts as unsaved work', function () {
  var h = looseHarness();
  assert.equal(fns.needsReplaceConfirm(h.dirty, h.projectHasContent()), false, 'a clean session replaces without asking');
  h.markLoose();
  assert.equal(h.dirty, true);
  assert.equal(h.projectHasContent(), true, 'a loose edit alone is something a replace would lose');
  assert.equal(fns.needsReplaceConfirm(h.dirty, h.projectHasContent()), true);
  h.resetHistory();
  assert.equal(h.dirty, false);
  assert.equal(h.projectHasContent(), false, 'Open or replace starts clean again');
});

test('review: every control that edits state outside the history calls markLoose', function () {
  var anchors = [
    "bpmInput.addEventListener('change'", "scaleSel.addEventListener('change'", "rootSel.addEventListener('change'",
    "swingInput.addEventListener('input'", "getElementById('tool-scale').addEventListener", "getElementById('tool-root').addEventListener",
    "fxButtons[k].addEventListener('click'", "fxPaletteSel.addEventListener('change'", "lookMaskSel.addEventListener('change'",
    "lookBlendSel.addEventListener('change'", "getElementById('btn-mute-a1').addEventListener", "getElementById('btn-mute-a2').addEventListener",
    "getElementById('scene-editor').addEventListener('input'", "tr.addEventListener('change'", "getElementById(inputId).addEventListener('change'"
  ];
  anchors.forEach(function (a) {
    var i = script.indexOf(a);
    assert.ok(i !== -1, a + ' exists');
    assert.ok(/markLoose/.test(script.slice(i, i + 420)), a + ' marks the project as unsaved');
  });
  assert.ok(/dirtyLoose = false;/.test(fnSrc('saveProject')), 'Save clears it');
  assert.ok(/dirtyLoose/.test(fnSrc('projectHasContent')));
});

test('review: the Export notice about the Seam uses the status channel, not the error bus', function () {
  var exp = script.slice(script.indexOf("getElementById('btn-export-experience')"), script.indexOf("getElementById('btn-export-experience')") + 1100);
  assert.ok(/reportExportStatus\('Export: the exported player does not play the Seam/.test(exp));
  assert.equal(/showError\('Export: the exported player/.test(exp), false);
  assert.ok(/id="export-status"[^>]*role="status"/.test(html));
});

test('review: no em dashes in the README headings or aria labels this branch added', function () {
  // Public distribution adaptation: apply the existing editorial assertion to the
  // shipped README; the private development history is not part of this release.
  var readme = textio.readText(path.join(__dirname, 'README.md'));
  assert.equal(/^### [12] \u2014/m.test(readme), false);
  assert.equal(/aria-label="Scene editor[^"]*\u2014/.test(html), false);
  assert.equal(/id="media-note">[^<]*\u2014/.test(html), false);
});
