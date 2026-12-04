'use strict';
/**
 * test.trust.cjs - Round 9 FEAT-002 (R9.1 THE HEART): an audio context that the browser suspends, interrupts or closes after
 * Start must be recovered by an explicit tap on Play, never silently, never by auto-resume, and never by reopening a sound cut.
 * The real createAudioStarter, audioPlayDecision, createAudioRecovery and audioChipFor are extracted from index.html and driven
 * with a FAKE audio context (no browser, nothing audible). Wiring in the app is checked from the source text.
 * Required from test.cjs.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);

var lib = new Function(html.slice(s1, s2) +
  '\nreturn { createAudioStarter: createAudioStarter,' +
  ' audioPlayDecision: typeof audioPlayDecision === "function" ? audioPlayDecision : undefined,' +
  ' createAudioRecovery: typeof createAudioRecovery === "function" ? createAudioRecovery : undefined,' +
  ' audioChipFor: typeof audioChipFor === "function" ? audioChipFor : undefined };')();

/* A fake audio context whose resume() the test controls. mode: ok | reject | hang | stay | close | throw */
function makeWorld() {
  var w = { ctxs: [], graphs: 0, mode: 'ok', resumeCalls: 0, timers: [], cut: false, rebinds: [], cur: null };
  function Ctx() {
    var c = this;
    c.state = 'suspended'; c.currentTime = 10; c.closed = false; c.listeners = [];
    c.addEventListener = function (t, f) { c.listeners.push(f); };
    c.resume = function () {
      w.resumeCalls++;
      if (w.mode === 'throw') throw new Error('sync');
      if (w.mode === 'reject') return Promise.reject(new Error('no'));
      if (w.mode === 'hang') return new Promise(function () {});
      if (w.mode === 'stay') return Promise.resolve();
      if (w.mode === 'close') { c.state = 'closed'; return Promise.resolve(); }
      c.state = 'running'; return Promise.resolve();
    };
    c.close = function () { c.closed = true; c.state = 'closed'; return Promise.resolve(); };
    w.ctxs.push(c);
  }
  w.Ctor = Ctx;
  w.starter = lib.createAudioStarter({
    getCtor: function () { return Ctx; },
    initEngine: function () { w.graphs++; },
    setTimer: function (fn, ms) { w.timers.push({ fn: fn, ms: ms }); return w.timers.length; },
    clearTimer: function () {}
  });
  return w;
}
/* Start the instrument the way the Start button does. */
function boot(w) {
  return w.starter.start().then(function (r) { assert.equal(r.ok, true); w.cur = r.ctx; w.resumeCalls = 0; return r.ctx; });
}
function recoveryOf(w) {
  var timers = [];
  w.rtimers = timers;
  return lib.createAudioRecovery({
    start: function () { return w.starter.start(); },
    getCtx: function () { return w.cur; },
    rebind: function (nc, oc) { w.rebinds.push([nc, oc]); w.cur = nc; },
    setTimer: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
    clearTimer: function () {}
  });
}
function flush() { return new Promise(function (r) { setImmediate(r); }); }

test('helpers exist: audioPlayDecision, createAudioRecovery, audioChipFor', function () {
  assert.equal(typeof lib.audioPlayDecision, 'function');
  assert.equal(typeof lib.createAudioRecovery, 'function');
  assert.equal(typeof lib.audioChipFor, 'function');
});

test('audioPlayDecision: a tap on Play only pauses when the context is really running', function () {
  var d = lib.audioPlayDecision;
  assert.equal(d(false, 'running'), 'play');
  assert.equal(d(true, 'running'), 'pause');
  ['suspended', 'interrupted', 'closed', undefined, null, 'weird'].forEach(function (s) {
    assert.equal(d(true, s), 'recover', 'playing but ' + s + ': recover, do not pause');
    assert.equal(d(false, s), 'recover-then-play', 'not playing and ' + s + ': recover first');
  });
});

test('audioChipFor: interrupted is distinct from a voluntary cut and is never "Audio on"', function () {
  var c = lib.audioChipFor;
  assert.deepEqual(c('running', false), { state: 'on', text: 'Audio on' });
  assert.deepEqual(c('running', true), { state: 'cut', text: 'Sound cut' });
  var i = c('suspended', false);
  assert.equal(i.state, 'interrupted'); assert.notEqual(i.text, 'Audio on');
  assert.equal(c('suspended', true).state, 'interrupted');
  assert.equal(c('closed', false).state, 'interrupted');
  assert.notEqual(c('suspended', true).state, 'cut');
  assert.equal(c(undefined, false).state, 'interrupted');
});

test('Start -> Play -> suspend -> Play: one tap recovers the same context, no new context or graph', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'suspended';
  var r = await rec.recover();
  assert.equal(r.ok, true);
  assert.equal(w.cur.state, 'running');
  assert.equal(w.ctxs.length, 1, 'no second AudioContext');
  assert.equal(w.graphs, 1, 'no second graph');
  assert.equal(w.rebinds.length, 0, 'same context: nothing to rebind');
  assert.equal(w.resumeCalls, 1);
});

test('two quick taps share one attempt', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'suspended';
  var a = rec.recover(), b = rec.recover();
  assert.equal(rec.isBusy(), true);
  var ra = await a, rb = await b;
  assert.equal(ra.ok, true); assert.equal(rb.ok, true);
  assert.equal(w.resumeCalls, 1, 'one resume for two taps');
  assert.equal(rec.isBusy(), false);
});

test('resume rejected: honest retryable failure, playhead untouched, a later tap can succeed', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'suspended'; w.mode = 'reject';
  var r = await rec.recover();
  assert.equal(r.ok, false);
  assert.equal(typeof r.code, 'string'); assert.ok(r.message.length > 10);
  assert.equal(w.cur.state, 'suspended');
  w.mode = 'ok';
  r = await rec.recover();
  assert.equal(r.ok, true, 'retry works');
  assert.equal(w.ctxs.length, 1);
});

test('resume that resolves but leaves the state not running is a failure, not success', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'suspended'; w.mode = 'stay';
  var r = await rec.recover();
  assert.equal(r.ok, false);
  assert.equal(r.code, 'resume');
});

test('resume that never settles times out, and the next tap starts a new attempt', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'suspended'; w.mode = 'hang';
  var p = rec.recover();
  await flush();
  assert.ok(w.timers.length >= 1, 'the starter timeout is armed');
  w.timers[w.timers.length - 1].fn();
  var r = await p;
  assert.equal(r.ok, false); assert.equal(r.code, 'timeout');
  assert.equal(rec.isBusy(), false);
  w.mode = 'ok';
  r = await rec.recover();
  assert.equal(r.ok, true);
});

test('recovery is bounded even if the starter itself never settles', async function () {
  var timers = [], busyCtx = { state: 'suspended' };
  var rec = lib.createAudioRecovery({
    start: function () { return new Promise(function () {}); },
    getCtx: function () { return busyCtx; }, rebind: function () {},
    setTimer: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return 1; }, clearTimer: function () {}
  });
  var p = rec.recover();
  assert.equal(rec.isBusy(), true);
  assert.equal(timers.length, 1);
  assert.ok(timers[0].ms > 0 && timers[0].ms <= 10000);
  timers[0].fn();
  var r = await p;
  assert.equal(r.ok, false); assert.equal(r.code, 'timeout');
  assert.equal(rec.isBusy(), false);
});

test('a start() that throws or rejects becomes a failure result', async function () {
  var rec = lib.createAudioRecovery({ start: function () { throw new Error('x'); }, getCtx: function () { return null; }, rebind: function () {},
    setTimer: function () { return 1; }, clearTimer: function () {} });
  var r = await rec.recover();
  assert.equal(r.ok, false);
  rec = lib.createAudioRecovery({ start: function () { return Promise.reject(new Error('x')); }, getCtx: function () { return null; }, rebind: function () {},
    setTimer: function () { return 1; }, clearTimer: function () {} });
  r = await rec.recover();
  assert.equal(r.ok, false);
});

test('closed context: the starter builds one new context and graph, rebind is called once with new and old', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'closed';
  var r = await rec.recover();
  assert.equal(r.ok, true);
  assert.equal(w.ctxs.length, 2, 'exactly one replacement context');
  assert.equal(w.graphs, 2, 'exactly one replacement graph');
  assert.equal(w.rebinds.length, 1);
  assert.equal(w.rebinds[0][0], w.ctxs[1]); assert.equal(w.rebinds[0][1], ctx);
  assert.equal(w.cur.state, 'running');
  assert.equal(r.rebound, true);
  // a further tap while running does nothing more
  var r2 = await rec.recover();
  assert.equal(r2.ok, true); assert.equal(w.ctxs.length, 2); assert.equal(w.rebinds.length, 1);
});

test('closed context with two quick taps still builds only one replacement', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'closed';
  var a = rec.recover(), b = rec.recover();
  await a; await b;
  assert.equal(w.ctxs.length, 2); assert.equal(w.graphs, 2); assert.equal(w.rebinds.length, 1);
});

test('a failed recovery never calls rebind and never reports ok', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryOf(w);
  ctx.state = 'closed'; w.mode = 'reject';
  var r = await rec.recover();
  // the replacement context failed to resume: not ok, nothing bound
  assert.equal(r.ok, false);
  assert.equal(w.rebinds.length, 0);
});

function recoveryWithPeek(w) {
  var timers = [];
  w.rtimers = timers;
  return lib.createAudioRecovery({
    start: function () { return w.starter.start(); },
    getCtx: function () { return w.cur; },
    peekCtx: function () { return w.starter.getContext(); },
    rebind: function (nc, oc) { w.rebinds.push([nc, oc]); w.cur = nc; },
    setTimer: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
    clearTimer: function () {}
  });
}

test('closed context then a rejected resume: still a failure, but the app follows the engine to the new context', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryWithPeek(w);
  ctx.state = 'closed'; w.mode = 'reject';
  var r = await rec.recover();
  assert.equal(r.ok, false);
  assert.equal(w.ctxs.length, 2);
  assert.equal(w.rebinds.length, 1, 'rebound although the resume failed');
  assert.equal(w.cur, w.ctxs[1], 'the app and the engine share one context');
  assert.notEqual(w.cur, ctx);
});

test('closed context then a resume timeout: failure, and the app follows the engine to the new context', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryWithPeek(w);
  ctx.state = 'closed'; w.mode = 'hang';
  var p = rec.recover();
  await flush();
  w.rtimers[0].fn();   // the recovery's own timeout fires
  var r = await p;
  assert.equal(r.ok, false); assert.equal(r.code, 'timeout');
  assert.equal(w.cur, w.ctxs[1]);
  assert.equal(w.rebinds.length, 1);
});

test('a failed recovery with no new context does not rebind', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryWithPeek(w);
  ctx.state = 'suspended'; w.mode = 'reject';
  var r = await rec.recover();
  assert.equal(r.ok, false); assert.equal(w.rebinds.length, 0); assert.equal(w.cur, ctx);
});

test('recovery failures say Tap Play, never "Click Try again"', async function () {
  var w = makeWorld(), ctx = await boot(w), rec = recoveryWithPeek(w);
  ctx.state = 'suspended'; w.mode = 'reject';
  var r = await rec.recover();
  assert.equal(r.ok, false);
  assert.ok(!/Click Try again/.test(r.message), r.message);
  assert.match(r.message, /Tap Play/);
  w.cur.state = 'closed'; w.mode = 'close';
  var r2 = await rec.recover();
  assert.equal(r2.ok, false);
  assert.ok(!/Try again\.?$/.test(r2.message) || /Tap Play to try again\.$/.test(r2.message), r2.message);
  assert.ok(!/Click Try again/.test(r2.message), r2.message);
});

test('app wires peekCtx to the starter context', function () {
  assert.match(html, /peekCtx: function \(\) \{ return audioStarter\.getContext\(\); \}/);
});

test('behaviour: a running context still pauses while playing, and plays when stopped', function () {
  assert.equal(lib.audioPlayDecision(true, 'running'), 'pause');
  assert.equal(lib.audioPlayDecision(false, 'running'), 'play');
  assert.equal(lib.audioPlayDecision(true, 'suspended'), 'recover');
  assert.equal(lib.audioPlayDecision(true, 'closed'), 'recover');
});

test('a rebind that throws is reported as a failure, not swallowed as success', async function () {
  var w = makeWorld(), ctx = await boot(w);
  var rec = lib.createAudioRecovery({ start: function () { return w.starter.start(); }, getCtx: function () { return w.cur; },
    rebind: function () { throw new Error('boom'); }, setTimer: function () { return 1; }, clearTimer: function () {} });
  ctx.state = 'closed';
  var r = await rec.recover();
  assert.equal(r.ok, false);
});

test('already running: recover() succeeds without resuming or building anything', async function () {
  var w = makeWorld(); await boot(w); var rec = recoveryOf(w);
  var r = await rec.recover();
  assert.equal(r.ok, true);
  assert.equal(w.resumeCalls, 0); assert.equal(w.ctxs.length, 1); assert.equal(w.graphs, 1);
});

test('the recovery wrapper never resumes by itself: nothing happens until recover() is called', async function () {
  var w = makeWorld(), ctx = await boot(w); recoveryOf(w);
  ctx.state = 'suspended';
  ctx.listeners.forEach(function (f) { f(); });
  await flush();
  assert.equal(w.resumeCalls, 0);
});

/* ── Wiring in the app, read from the source text ── */
var code = html;
function between(a, b) { var i = code.indexOf(a); assert.ok(i > 0, a); var j = code.indexOf(b, i); assert.ok(j > i, b); return code.slice(i, j); }

test('app: createAudioStarter is untouched and there is exactly one new Ctor(', function () {
  assert.equal((code.match(/new Ctor\(/g) || []).length, 1);
  assert.equal((code.match(/\.resume\(/g) || []).length, 3, 'only the starter and the two pre-existing places call resume');
});

test('app: the Play button decides from the real context state and recovers on a tap', function () {
  var h = between("document.getElementById('btn-play').addEventListener('click'", "document.getElementById('btn-pause').addEventListener");
  assert.match(h, /audioPlayDecision\(Clock\.isPlaying\(\), audioCtx\.state\)/);
  assert.match(h, /recoverAudioFromTap\(/);
  assert.match(h, /isBusy\(\)/);
  var f = between('function recoverAudioFromTap', "document.getElementById('btn-play')");
  assert.match(f, /audioRecovery\.recover\(\)/);
  assert.match(f, /if \(!r\.ok\)[^\n]*return r/, 'on failure nothing starts');
  assert.match(f, /Scheduler\.reset\(audioCtx\.currentTime, Clock\.now\(\)\)/);
});

test('app: statechange and visibilitychange only update the chip; they never resume or touch the cut', function () {
  var w = between('function watchAudioCtx', '\n}\n');
  assert.match(w, /statechange/);
  assert.doesNotMatch(w, /resume|soundOn|stopAll|recover/);
  var v = between("document.addEventListener('visibilitychange', function () {\n  if (!document.hidden) syncAudioChip", '});');
  assert.doesNotMatch(v.replace(/\/\/[^\n]*/g, ''), /resume|soundOn|stopAll|recover/);
});

test('app: rebind keeps the playhead, keeps the cut and drops the old Seam voices', function () {
  var r = between('function rebindAudio', '\n}\n');
  assert.match(r, /Clock\.now\(\)/);
  assert.match(r, /Clock\.seek\(/);
  assert.match(r, /Sound\.sync\(\)/);
  assert.match(r, /Seam\.voices = null/);
  assert.doesNotMatch(r, /soundOn\(/);
});

test('app: video export recovers audio first and records nothing if it cannot', function () {
  var h = between("avBtn.addEventListener('click'", 'avExporter.start()');
  assert.match(h, /audioRecovery\.recover\(\)/);
});

/* ═══ FEAT-003 (R9.1 THE HOME): honest saving ═══ */
var sv = new Function(html.slice(s1, s2) +
  '\nreturn { MEDIA_MAX_BYTES: MEDIA_MAX_BYTES, validateProject: validateProject,' +
  ' packMediaReport: typeof packMediaReport === "function" ? packMediaReport : undefined,' +
  ' theatreMediaOmissions: typeof theatreMediaOmissions === "function" ? theatreMediaOmissions : undefined,' +
  ' saveOutcome: typeof saveOutcome === "function" ? saveOutcome : undefined,' +
  ' planSave: typeof planSave === "function" ? planSave : undefined,' +
  ' omissionLine: typeof omissionLine === "function" ? omissionLine : undefined };')();

function b64(n) { return Buffer.alloc(n, 65).toString('base64'); }
function img(name, n) { return { type: 'image', mime: 'image/png', name: name, dataUri: 'data:image/png;base64,' + b64(n) }; }
function need(f) { assert.equal(typeof sv[f], 'function', f + ' must exist'); }
var BIG = 8 * 1024 * 1024 + 3;

test('save: small complete clips give status complete and nothing omitted', function () {
  need('packMediaReport');
  var r = sv.packMediaReport({ v1: img('a.png', 30), v2: img('b.png', 60) });
  assert.equal(r.status, 'complete'); assert.deepEqual(r.omitted, []);
  assert.deepEqual(Object.keys(r.media).sort(), ['v1', 'v2']);
  assert.equal(sv.packMediaReport({ v1: null, v2: null }).status, 'complete');
  assert.equal(sv.packMediaReport({ v1: null, v2: null }).media, null);
});
test('save: an over-limit clip is partial with reason too-large and the name', function () {
  need('packMediaReport');
  var r = sv.packMediaReport({ v1: img('big.png', BIG), v2: null });
  assert.equal(r.status, 'partial');
  assert.deepEqual(r.omitted, [{ clip: 'v1', name: 'big.png', reason: 'too-large' }]);
  assert.equal(r.media, null);
});
test('save: read failure and missing file are named with their reasons', function () {
  need('packMediaReport');
  var r = sv.packMediaReport({ v1: { failed: 'unreadable', name: 'x.mp4' }, v2: { failed: 'no-file', name: '' } });
  assert.equal(r.status, 'partial');
  assert.deepEqual(r.omitted, [{ clip: 'v1', name: 'x.mp4', reason: 'unreadable' }, { clip: 'v2', name: '', reason: 'no-file' }]);
  var r2 = sv.packMediaReport({ v1: { failed: 'too-large', name: 'huge.mov' }, v2: null });
  assert.equal(r2.omitted[0].reason, 'too-large');
});
test('save: invalid embedded media is unreadable, not silently kept', function () {
  need('packMediaReport');
  var bad = { type: 'image', mime: 'image/png', name: 'e.png', dataUri: 'https://example.com/e.png' };
  assert.deepEqual(sv.packMediaReport({ v1: bad, v2: null }).omitted, [{ clip: 'v1', name: 'e.png', reason: 'unreadable' }]);
});
test('save: two clips with one omitted keeps the good one and reports the other', function () {
  need('packMediaReport');
  var r = sv.packMediaReport({ v1: img('ok.png', 20), v2: img('big.png', BIG) });
  assert.equal(r.status, 'partial');
  assert.deepEqual(Object.keys(r.media), ['v1']);
  assert.deepEqual(r.omitted.map(function (o) { return o.clip; }), ['v2']);
});
test('save: theatre actor and def payloads over the limit or invalid are reported in the same list', function () {
  need('theatreMediaOmissions'); need('packMediaReport');
  var t = { actors: [{ id: 'a1', name: 'Photo', kind: 'photo', ref: { type: 'media', id: 'v1', dataUri: 'data:image/png;base64,' + b64(BIG) } },
                     { id: 'a2', name: 'Ok', kind: 'photo', ref: { type: 'media', id: 'v2', dataUri: 'data:image/png;base64,' + b64(10) } }],
            defs: [{ id: 'd1', name: 'Def', kind: 'video', ref: { type: 'media', id: 'v1', dataUri: 'blob:x' } }], layers: [] };
  var o = sv.theatreMediaOmissions(t);
  assert.deepEqual(o.map(function (x) { return x.clip + ':' + x.reason; }), ['actor a1:too-large', 'def d1:unreadable']);
  var r = sv.packMediaReport({ v1: img('a.png', 5), v2: null }, o);
  assert.equal(r.status, 'partial'); assert.equal(r.omitted.length, 2);
  assert.deepEqual(sv.theatreMediaOmissions({ actors: [], defs: [], layers: [] }), []);
  assert.deepEqual(sv.theatreMediaOmissions(null), []);
});
test('save: outcome failed when the document cannot be built, and nothing is offered', function () {
  need('saveOutcome'); need('planSave');
  var rep = sv.packMediaReport({ v1: null, v2: null });
  assert.equal(sv.saveOutcome(rep, null), 'complete');
  assert.equal(sv.saveOutcome(rep, new Error('boom')), 'failed');
  var f = sv.planSave('failed', null);
  assert.deepEqual([f.ask, f.download, f.clearDirty, f.runAfter], [false, false, false, false]);
});
test('save: complete clears dirty and runs after (Save first then Replace)', function () {
  need('planSave');
  var p = sv.planSave('complete', null);
  assert.equal(p.download, true); assert.equal(p.file, 'cena-project.json');
  assert.equal(p.clearDirty, true); assert.equal(p.runAfter, true); assert.equal(p.ask, false);
});
test('save: partial asks first, never clears dirty, never runs after (no Replace)', function () {
  need('planSave');
  var p = sv.planSave('partial', null);
  assert.deepEqual([p.ask, p.download, p.clearDirty, p.runAfter], [true, false, false, false]);
  var c = sv.planSave('partial', 'cancel');
  assert.deepEqual([c.ask, c.download, c.clearDirty, c.runAfter], [false, false, false, false]);
});
test('save: partial copy is explicit, identified, and the work stays dirty', function () {
  need('planSave');
  var p = sv.planSave('partial', 'save-partial');
  assert.equal(p.download, true); assert.equal(p.file, 'cena-project-PARTIAL.json');
  assert.equal(p.clearDirty, false); assert.equal(p.runAfter, false); assert.equal(p.ask, false);
});
test('save: omission lines name reason and the 8 MiB limit, and never say saved for partial', function () {
  need('omissionLine');
  var l = sv.omissionLine({ clip: 'v1', name: 'big.mp4', reason: 'too-large' });
  assert.match(l, /big\.mp4/); assert.match(l, /8 MB|8 MiB/);
  assert.match(sv.omissionLine({ clip: 'v2', name: 'a', reason: 'unreadable' }), /could not be read/);
  assert.match(sv.omissionLine({ clip: 'v2', name: '', reason: 'no-file' }), /original file is not available/);
});
test('save: a complete save reopens equal and an old document still validates', function () {
  need('packMediaReport');
  var r = sv.packMediaReport({ v1: img('a.png', 40), v2: null });
  var doc = { version: 1, bpm: 100, sceneText: '', draftSceneText: '', shots: [], keyframes: { v1: [], v2: [] }, channels: {}, takes: [], overlayStrokes: [],
    stepPattern: { kick: [], rim: [], hat: [] }, trackMutes: { a1: false, a2: false }, music: { scale: 'minor', root: 9, swing: 0.3 },
    fx: { trails: true, particles: true, spotlight: true, palette: 'ice' }, look: { v1: { mask: 'none', blend: 'normal' }, v2: { mask: 'none', blend: 'normal' } }, media: r.media };
  var back = JSON.parse(JSON.stringify(doc));
  assert.deepEqual(back, doc);
  assert.equal(sv.validateProject(back).ok, true, JSON.stringify(sv.validateProject(back).errors));
  delete doc.media;
  assert.equal(sv.validateProject(JSON.parse(JSON.stringify(doc))).ok, true);
  var dog = path.join(__dirname, 'examples');
  var fs = require('node:fs');
  fs.readdirSync(dog).filter(function (f) { return /dog.*\.json$/i.test(f); }).forEach(function (f) {
    assert.equal(sv.validateProject(JSON.parse(textio.readText(path.join(dog, f)))).ok, true, f);
  });
});

function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
test('save PBT: status complete iff nothing omitted, and omitted is the exact dropped set', function () {
  need('packMediaReport');
  var rnd = rng(90301);
  for (var i = 0; i < 300; i++) {
    var items = {}, expect = [];
    ['v1', 'v2'].forEach(function (k) {
      var c = rnd();
      if (c < 0.25) items[k] = null;
      else if (c < 0.5) items[k] = img(k + '.png', 1 + Math.floor(rnd() * 500));
      else if (c < 0.65) { items[k] = img(k + '-big.png', BIG); expect.push({ clip: k, name: k + '-big.png', reason: 'too-large' }); }
      else if (c < 0.8) { items[k] = { failed: 'unreadable', name: k + '.mp4' }; expect.push({ clip: k, name: k + '.mp4', reason: 'unreadable' }); }
      else if (c < 0.9) { items[k] = { failed: 'no-file', name: '' }; expect.push({ clip: k, name: '', reason: 'no-file' }); }
      else items[k] = { type: 'image', mime: 'image/png', name: k + '.x', dataUri: 'http://x/y' }, expect.push({ clip: k, name: k + '.x', reason: 'unreadable' });
    });
    var r = sv.packMediaReport(items);
    assert.deepEqual(r.omitted, expect);
    assert.equal(r.status === 'complete', expect.length === 0);
    assert.equal(r.status, expect.length ? 'partial' : 'complete');
    ['v1', 'v2'].forEach(function (k) {
      var kept = !!(r.media && r.media[k]);
      assert.equal(kept, !!items[k] && !expect.some(function (e) { return e.clip === k; }));
    });
  }
});

test('app: Save wiring uses the plan, a partial dialog with Cancel default and Escape, and states honest wording', function () {
  var sp = between('function saveProject', "document.getElementById('btn-save')");
  assert.match(sp, /planSave\(/);
  assert.match(sp, /PARTIAL|plan\.file/);
  assert.doesNotMatch(sp.replace(/\/\/[^\n]*/g, ''), /dirty = false;\s*dirtyLoose = false;\s*if \(after\) after\(\);/);
  assert.match(code, /id="partial-save"/);
  var dlg = between('var partialEl', 'function replaceProject');
  assert.match(dlg, /Escape/); assert.match(dlg, /Tab/); assert.match(dlg, /focus\(\)/);
  assert.match(dlg, /prepared|offered/);
  var ui = code.slice(code.indexOf('id="partial-save"'), code.indexOf('id="partial-save"') + 900);
  assert.doesNotMatch(ui, /Project saved|was saved/);
  var ic = between('function installClip', 'function handleClipInput');
  assert.match(ic, /MEDIA_MAX_BYTES/);
});

/* ---- FEAT-004: the empty stage, the truthful media note ---- */
var s2 = html.indexOf(HDR + '2 — CLOCK');
var lib4 = new Function(html.slice(s1, s2) + '\nreturn { emptyProjectDoc: typeof emptyProjectDoc === "function" ? emptyProjectDoc : undefined, validateProject: validateProject };')();
var BASE = { bpm: 96, keyframes: { v1: [{ t: 0, x: 0.5, y: 0.42, scale: 1 }, { t: 20, x: 0.5, y: 0.42, scale: 1 }], v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 20, x: 0.32, y: 0.6, scale: 1 }] } };

test('empty stage: emptyProjectDoc is a valid, empty, fresh project', function () {
  assert.equal(typeof lib4.emptyProjectDoc, 'function');
  var d = lib4.emptyProjectDoc(BASE);
  var v = lib4.validateProject(d);
  assert.deepEqual(v.errors || [], []);
  assert.equal(v.ok, true);
  assert.equal(d.shots.length, 0);
  assert.equal(d.sceneText, '');
  ['kick', 'rim', 'hat'].forEach(function (k) { assert.equal(d.stepPattern[k].length, 0); });
  ['notes', 'seam', 'theatre', 'media', 'takes'].forEach(function (k) { assert.equal(k in d, false); });
  d.keyframes.v1[0].x = 0.9;
  assert.equal(BASE.keyframes.v1[0].x, 0.5);
  assert.notEqual(lib4.emptyProjectDoc(BASE), lib4.emptyProjectDoc(BASE));
});

test('empty stage: New / Empty Stage and Start empty go through replaceProject, demo stays separate', function () {
  assert.match(code, /id="btn-new-empty"[^>]*>New \/ Empty Stage</);
  assert.match(code, /id="btn-load-demo"[^>]*>Load demo piece</);
  assert.match(code, /id="welcome-empty"[^>]*>Start empty\. Make a thing\.</);
  var ne = between('function newEmptyStage', 'document.getElementById(\'btn-build-sb\')');
  assert.match(ne, /replaceProject\(emptyProjectDoc\(/);
  assert.doesNotMatch(ne, /PIECE_JSON|loadDemo/);
  var ld = between('function loadDemo', 'function buildStoryboard');
  assert.match(ld, /PIECE_JSON/);
  var we = between("getElementById('welcome-empty')", '\n');
  assert.match(we, /closeWelcome\(\)/); assert.match(we, /newEmptyStage\(\)/);
  assert.doesNotMatch(we, /loadDemo|playPiece|audioCtx/);
  assert.match(code, /getElementById\('welcome-play'\)[^\n]*playPiece/);
  // welcome-perform and welcome-tour buttons were removed from the welcome dialog (subtraction)
  assert.doesNotMatch(code, /getElementById\('welcome-(perform|tour)'\)/);
});

test('media note: truthful, keeps its id, no longer claims session-only', function () {
  var m = /id="media-note">([^<]*)</.exec(code);
  assert.ok(m);
  assert.doesNotMatch(m[1], /session-only|will not survive/);
  assert.match(m[1], /8 MB/); assert.match(m[1], /two clip slots/i);
  assert.ok(m[1].length < 160);
});

/* ---------- R10 learning C transfer: take ops preserve dependencies or declare the loss ---------- */
var SRC1 = html.slice(s1, s2);
var OPS = '\nreturn { makeTake: makeTake, moveTake: moveTake, resizeTake: resizeTake, duplicateTake: typeof duplicateTake === "function" ? duplicateTake : undefined,' +
  ' splitTakeAt: typeof splitTakeAt === "function" ? splitTakeAt : undefined, normalizeTakes: normalizeTakes, validateProject: validateProject };';
function buildOps(src) { return new Function(src + OPS)(); }
var Ops = buildOps(SRC1);

function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function cloneJ(o) { return JSON.parse(JSON.stringify(o)); }
function genTakes(rnd, O) {
  var n = 1 + Math.floor(rnd() * 5), out = [];
  for (var i = 0; i < n; i++) {
    var t0 = rnd() * 8, xs = [], ys = [], t = t0, m = 2 + Math.floor(rnd() * 20);
    for (var k = 0; k < m; k++) { xs.push({ t: t, v: rnd() }); ys.push({ t: t, v: rnd() }); t += 0.05 + rnd() * 0.4; }
    var tk = O.makeTake(rnd() < 0.5 ? 'v1' : 'v2', t0, xs[xs.length - 1].t, { x: xs, y: ys }, { id: 'take-' + (i * 3 + 1), label: 'T' + i, minDt: 0.05 });
    if (rnd() < 0.7 && tk.channels.x) tk.sound = { param: ['pitch', 'gain', 'filter'][Math.floor(rnd() * 3)], from: rnd() < 0.5 ? 'x' : 'y', amount: rnd() };
    if (tk.sound && !tk.channels[tk.sound.from]) tk.sound.from = 'x';
    out.push(tk);
  }
  return out;
}
/* Every op: relation and channels survive, or the loss is declared (null / ok false / loss list), and the input is untouched. */
function checkOps(O, seed) {
  var rnd = mulberry(seed), takes = genTakes(rnd, O), before = JSON.stringify(takes), nextId = 20 + Math.floor(rnd() * 3);
  var tk = takes[Math.floor(rnd() * takes.length)], total = 12;
  var sameSound = function (a, b) { return JSON.stringify(a.sound) === JSON.stringify(b.sound); };
  var mv = O.moveTake(tk, (rnd() - 0.5) * 10, total);
  assert.ok(sameSound(mv, tk), 'move keeps take.sound, seed ' + seed);
  var rs = O.resizeTake(tk, rnd() < 0.5 ? 'start' : 'end', rnd() * 12, total);
  if (rs && rs.sound) assert.ok(rs.channels[rs.sound.from], 'resize: the relation still has its channel, seed ' + seed);
  var d = O.duplicateTake(takes, tk.id, nextId, rnd() < 0.5 ? undefined : (rnd() - 0.5) * 6, total);
  if (d.ok) {
    assert.equal(d.takes.length, takes.length + 1);
    var cp = d.takes.filter(function (x) { return x.id === d.added[0]; })[0];
    assert.deepEqual(cp.sound, tk.sound, 'duplicate keeps take.sound, seed ' + seed);
    assert.deepEqual(Object.keys(cp.channels).sort(), Object.keys(tk.channels).sort());
    var ids = d.takes.map(function (x) { return x.id; });
    assert.equal(new Set(ids).size, ids.length, 'unique ids');
    var maxN = Math.max.apply(null, ids.map(function (x) { return parseInt(x.slice(5), 10); }));
    assert.ok(d.nextTakeId > maxN, 'nextTakeId above all');
  } else { assert.ok(d.loss.length > 0, 'a refusal declares the loss'); assert.equal(d.takes, takes); }
  var cut = tk.t0 + (tk.t1 - tk.t0) * (0.05 + rnd() * 0.9);
  var sp = O.splitTakeAt(takes, tk.id, cut, nextId);
  if (sp.ok) {
    var parts = sp.takes.filter(function (x) { return x.id === tk.id || x.id === sp.added[0]; });
    assert.equal(parts.length, 2);
    parts.forEach(function (part) {
      if (tk.sound) {
        if (part.sound) assert.deepEqual(part.sound, tk.sound, 'split part keeps take.sound, seed ' + seed);
        else assert.ok(sp.loss.some(function (l) { return l.what === 'sound' && l.take === part.id; }), 'a dropped relation is declared, seed ' + seed);
      }
    });
    var ids2 = sp.takes.map(function (x) { return x.id; });
    assert.equal(new Set(ids2).size, ids2.length, 'unique ids after split');
    assert.ok(sp.nextTakeId > Math.max.apply(null, ids2.map(function (x) { return parseInt(x.slice(5), 10); })));
    var np = O.normalizeTakes(sp.takes);
    assert.equal(np.takes.length, sp.takes.length, 'validation keeps both parts');
    np.takes.forEach(function (x, i) { assert.deepEqual(x.sound, sp.takes[i].sound, 'normalizeTakes keeps what split declared'); });
  } else { assert.ok(sp.loss.length > 0); assert.equal(sp.takes, takes); }
  assert.equal(JSON.stringify(takes), before, 'originals untouched, seed ' + seed);
}

test('R10 C: duplicate and split exist as pure ops', function () {
  assert.equal(typeof Ops.duplicateTake, 'function');
  assert.equal(typeof Ops.splitTakeAt, 'function');
});
test('R10 C: PBT, move/resize/duplicate/split keep take.sound and ids, or declare the loss, originals untouched', function () {
  for (var s = 1; s <= 300; s++) checkOps(Ops, s);
});
test('R10 C: split declares a sound relation that cannot follow into a part, and refuses an empty part', function () {
  var tk = Ops.makeTake('v1', 0, 2, { x: [{ t: 0, v: 0 }, { t: 1, v: 1 }], y: [{ t: 0, v: 0 }, { t: 2, v: 1 }] }, { id: 'take-1', label: 'A', minDt: 0.01 });
  tk.sound = { param: 'pitch', from: 'x', amount: 0.5 };
  var r = Ops.splitTakeAt([tk], 'take-1', 1.5, 2);
  assert.equal(r.ok, true);
  assert.deepEqual(r.takes[0].sound, tk.sound);
  assert.equal(r.takes[1].sound, undefined);
  assert.equal(r.loss.length, 1); assert.equal(r.loss[0].take, 'take-2');
  assert.equal(tk.sound.from, 'x'); assert.ok(tk.channels.x && tk.t1 === 2, 'original untouched');
  var bad = Ops.splitTakeAt([tk], 'take-1', 5, 2);
  assert.equal(bad.ok, false); assert.ok(bad.loss.length);
});
test('R10 C mutation: the same PBT fails against a copy that drops take.sound', function () {
  var line = "if (tk.sound) c.sound = { param: tk.sound.param, from: tk.sound.from, amount: tk.sound.amount };";
  assert.ok(SRC1.indexOf(line) > 0, 'mutation target present');
  var Broken = buildOps(SRC1.replace(line, ''));
  var failed = 0;
  for (var s = 1; s <= 50; s++) { try { checkOps(Broken, s); } catch (e) { failed++; } }
  assert.ok(failed > 0, 'the PBT must catch a version that drops take.sound');
  for (var s2 = 1; s2 <= 50; s2++) checkOps(Ops, s2);
});
