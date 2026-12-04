'use strict';
/**
 * test.firstgesture.cjs - First gesture, FEAT-001: a genuinely empty stage (project field blankStage), the quick edit Loop
 * checkbox size, and a primed first frame for the video export.
 * STAGE_FIRSTGESTURE_HTML=<path> runs the same tests against another copy of the app (used to show they fail on f5cf276).
 * This proves logic with stub canvases and a fake recorder. It does not prove how a real browser paints, and it cannot show
 * that the first frame of a real WebM file is no longer black.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_FIRSTGESTURE_HTML || path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);
var lib = new Function(html.slice(s1, s2) +
  '\nreturn { emptyProjectDoc: emptyProjectDoc, validateProject: validateProject, PLAYER_SCRIPT: PLAYER_SCRIPT,' +
  ' exportableProject: exportableProject, createAvExporter: createAvExporter };')();

var BASE = { bpm: 96, keyframes: {
  v1: [{ t: 0, x: 0.5, y: 0.4, scale: 1 }, { t: 5, x: 0.5, y: 0.4, scale: 1 }],
  v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 5, x: 0.3, y: 0.6, scale: 1 }] } };

/** Source text of a top level function declaration in the page script. */
function fnSource(name) {
  var a = script.indexOf('\nfunction ' + name + '(');
  assert.ok(a >= 0, name + ' exists');
  var e = script.indexOf('\n}\n', a);
  return script.slice(a + 1, e + 2);
}

/* a stub 2D context that records every call by name */
function recorder() {
  var calls = [];
  var ctx = new Proxy({}, {
    get: function (t, k) {
      if (k in t) return t[k];
      return function () {
        calls.push(String(k));
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return { addColorStop: function () {} };
        return undefined;
      };
    },
    set: function (t, k, v) { t[k] = v; return true; }
  });
  return { ctx: ctx, calls: calls };
}

var HAS_HINT = script.indexOf('\nfunction drawBlankHint(') >= 0;

/* run renderStage with every collaborator stubbed, so only the built-in fallback decisions are observed */
function renderRun(blank, withClip, extra) {
  var rec = recorder();
  var log = [];
  var src = [fnSource('drawBase'), fnSource('renderStage')].concat(HAS_HINT ? [fnSource('drawBlankHint')] : []).join('\n');
  var f = new Function('State', 'sCtx', 'W', 'H', 'TL_COL', 'log', 'Fx', 'thereminPos', 'thereminOn', 'stub',
    'var TL_FONT = "sans-serif"; var fxLastTime = null, fxPrevKick = 0, stagePulse = { kick: 0 }, fxParticles = [];\n' +
    'function computeStagePulse() {} function sampleTrack() { return { x: 0.5, y: 0.5, scale: 1, alpha: 1, rot: 0 }; }\n' +
    'function fxReducedMotion() { return false; } function fxBurst() {} function drawParticles() {} function drawSpotlight() {}\n' +
    'function drawTransition() { log.push("transition"); } function drawOverlay() { log.push("overlay"); } function drawThereminGuides() {}\n' +
    'function transitionAt() { return null; }\n' +
    'function drawClip(c, clip, p, t, k) { log.push("clip:" + k); }\n' +
    'function drawTheatreActors() { log.push("theatre"); }\n' +
    'function drawTrackV1() { log.push("V1"); } function drawTrackV2() { log.push("V2"); }\n' +
    src + '\nreturn renderStage;');
  var State = {
    blankStage: blank, effective: { v1: [], v2: [] }, shots: [], clipV1: withClip ? { x: 1 } : null, clipV2: null
  };
  Object.keys(extra || {}).forEach(function (k) { State[k] = extra[k]; });
  var fx = { trails: false, particles: false, spotlight: false };
  var TL = { void: '#0C0D0F', deep: '#141518' };
  var rs = f(State, rec.ctx, 640, 360, TL, log, fx, null, false, null);
  rs(0);
  return { calls: rec.calls, log: log, fillStyleKnown: true };
}

test('blankStage: emptyProjectDoc marks the stage as blank and it validates', function () {
  var d = lib.emptyProjectDoc(BASE);
  assert.equal(d.blankStage, true);
  assert.equal(lib.validateProject(d).ok, true);
});

test('blankStage: only a boolean is accepted when present, absence stays valid', function () {
  var d = lib.emptyProjectDoc(BASE);
  ['yes', 1, null, {}, []].forEach(function (bad) {
    d.blankStage = bad;
    var v = lib.validateProject(d);
    assert.equal(v.ok, false, JSON.stringify(bad));
    assert.ok(v.errors.some(function (m) { return /blankStage/.test(m); }));
  });
  d.blankStage = false;
  assert.equal(lib.validateProject(d).ok, true);
  delete d.blankStage;
  assert.equal(lib.validateProject(d).ok, true, 'older projects have no blankStage');
});

test('blankStage render: no built-in room, star or ribbon on a blank stage', function () {
  var r = renderRun(true, false);
  assert.ok(r.log.indexOf('V1') < 0 && r.log.indexOf('V2') < 0, 'drawTrackV1 and drawTrackV2 are not called');
  assert.equal(r.calls.indexOf('createLinearGradient'), -1, 'no floor gradient');
  assert.ok(r.calls.indexOf('fillRect') >= 0, 'a plain dark stage is still painted');
  assert.ok(r.log.indexOf('theatre') >= 0 && r.log.indexOf('overlay') >= 0 && r.log.indexOf('transition') >= 0, 'actors, strokes and transitions still draw');
});

test('blankStage render: clips still draw on a blank stage', function () {
  var r = renderRun(true, true);
  assert.ok(r.log.indexOf('clip:v1') >= 0);
  assert.ok(r.log.indexOf('V1') < 0);
});

test('blankStage render: without the field the built-in scene is drawn as before', function () {
  var r = renderRun(false, false);
  assert.ok(r.log.indexOf('V1') >= 0 && r.log.indexOf('V2') >= 0, 'built-in star and ribbon');
  assert.ok(r.calls.indexOf('createLinearGradient') >= 0, 'built-in floor');
});

test('blankStage: trails path also paints no room on a blank stage', function () {
  assert.ok(/function drawBase\(ctx, t\) \{\s*if \(State\.blankStage\)/.test(script), 'the check is inside drawBase, which the trails path also calls');
});

test('blankStage: buildProject writes it only when set, applyProject reads it with absent meaning false', function () {
  assert.ok(/State\.blankStage = false;/.test(script), 'initial value');
  assert.ok(/if \(State\.blankStage\) doc\.blankStage = true;/.test(script), 'written only when true');
  assert.ok(/State\.blankStage = obj\.blankStage === true;/.test(script), 'absent or false means the built-in scene');
});

test('blankStage: the Dog piece and PIECE_JSON carry no blankStage and still validate', function () {
  var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
  assert.equal(Object.prototype.hasOwnProperty.call(dog, 'blankStage'), false);
  assert.equal(lib.validateProject(dog).ok, true);
  var a = html.indexOf('PIECE_BEGIN'), e = html.indexOf('PIECE_END', a);
  var block = html.slice(a, e);
  assert.ok(block.indexOf('blankStage') < 0, 'the generated piece block has no blankStage');
});

/* the exported player */
function runPlayer(doc) {
  var rec = recorder();
  var cv = { width: 640, height: 360, getContext: function () { return rec.ctx; } };
  var el = { textContent: '', onclick: null };
  var doc2 = { getElementById: function (id) { return id === 'c' ? cv : el; }, createElement: function () { return {}; } };
  var f = new Function('PROJECT', 'document', 'window', 'requestAnimationFrame', 'performance', lib.PLAYER_SCRIPT);
  f(lib.exportableProject(doc), doc2, {}, function () {}, { now: function () { return 0; } });
  return rec;
}
function playerProject(blank) {
  var d = lib.emptyProjectDoc(BASE);
  if (!blank) delete d.blankStage;
  return d;
}

test('blankStage player: the ES5 player draws no fallback star or circle on a blank stage', function () {
  assert.ok(/blankStage/.test(lib.PLAYER_SCRIPT), 'the player knows the field');
  var blank = runPlayer(playerProject(true));
  assert.equal(blank.calls.indexOf('fill'), -1, 'no star and no circle');
  var normal = runPlayer(playerProject(false));
  assert.ok(normal.calls.indexOf('fill') >= 0, 'without the field the fallback shapes are drawn');
});

test('blankStage player: stays ES5 and evaluates', function () {
  new Function(lib.PLAYER_SCRIPT);
  assert.equal(/=>|\blet\b|\bconst\b/.test(lib.PLAYER_SCRIPT.replace(/"[^"]*"/g, '')), false);
});

/* CSS */
test('loop checkbox: the quick edit checkbox is not stretched to 44px by the coarse pointer rule', function () {
  var coarse = html.indexOf('.floating button, .floating select, .floating input');
  var rule = html.indexOf('#quick-edit input[type=checkbox]');
  assert.ok(rule > coarse && coarse > 0, 'the checkbox rule comes after the coarse pointer rule');
  var body = html.slice(rule, html.indexOf('}', rule));
  assert.ok(/min-width:\s*0/.test(body) && /min-height:\s*0/.test(body));
  assert.ok(/width:\s*24px/.test(body) && /height:\s*24px/.test(body));
  assert.ok(/margin:\s*10px/.test(body), 'a 44px hit area stays through the margin');
});

/* WebM start frame */
function fakeExporter(order, withPrime, throwing) {
  var track = function (k) { return { kind: k, stop: function () {}, requestFrame: function () { order.push('requestFrame'); } }; };
  function Recorder(stream, o) {
    this.mimeType = o.mimeType; this.state = 'inactive';
    this.start = function () { order.push('start'); this.state = 'recording'; };
    this.stop = function () { this.state = 'inactive'; if (this.onstop) this.onstop(); };
  }
  Recorder.isTypeSupported = function () { return true; };
  var deps = {
    Recorder: Recorder,
    canvas: { captureStream: function () { return { getVideoTracks: function () { return [track('video')]; } }; } },
    makeStream: function (t) { return { tracks: t }; },
    getAudioCtx: function () { return { createMediaStreamDestination: function () { return { stream: { getAudioTracks: function () { return [track('audio')]; } } }; } }; },
    getMaster: function () { return { connect: function () {}, disconnect: function () {} }; },
    isCut: function () { return false; }, total: function () { return 5; },
    startPlayback: function () { order.push('play'); }, isPlaying: function () { return true; }, now: function () { return 0; },
    setTimer: function () { return 1; }, clearTimer: function () {}, makeBlob: function () { return { size: 1 }; },
    onFile: function () {}, onStatus: function () {}, onState: function () {}
  };
  if (withPrime) deps.prime = function (vt) { order.push('prime'); if (throwing) throw new Error('paint failed'); if (vt && vt.requestFrame) vt.requestFrame(); };
  return lib.createAvExporter(deps);
}

test('video export: the stage is primed before the recorder starts and again right after', function () {
  var order = [];
  var r = fakeExporter(order, true).start();
  assert.equal(r.ok, true);
  var start = order.indexOf('start');
  assert.ok(start > 0, 'prime ran before start');
  assert.equal(order[start - 1], 'requestFrame', 'the video track was asked for a frame before start');
  assert.equal(order[start - 2], 'prime');
  assert.equal(order[start + 1], 'prime', 'primed again right after start');
  assert.ok(order.indexOf('play') > start + 1, 'playback begins after both primes');
});

test('video export: prime is optional and a throwing prime does not stop the export', function () {
  var order = [];
  assert.equal(fakeExporter(order, false).start().ok, true);
  assert.ok(order.indexOf('start') >= 0);
  var order2 = [];
  var ex = fakeExporter(order2, true, true);
  assert.equal(ex.start().ok, true);
  assert.ok(order2.indexOf('start') >= 0);
});

test('video export: the page wires prime to renderStage', function () {
  var a = script.indexOf('var avExporter = createAvExporter({');
  assert.ok(a > 0);
  var body = script.slice(a, script.indexOf('makeStream:', a));
  assert.ok(/prime: function/.test(body) && /renderStage\(/.test(body));
});

test('blank stage is a distinct surface: void fill and a faint 1px inner border', function () {
  var rec = recorder();
  var src = fnSource('drawBase');
  var f = new Function('State', 'W', 'H', 'TL_COL', src + '\nreturn drawBase;');
  var ctx = rec.ctx;
  f({ blankStage: true }, 640, 360, { void: '#0C0D0F', deep: '#141518' })(ctx, 0);
  assert.equal(ctx.fillStyle, '#0C0D0F');
  assert.ok(rec.calls.indexOf('strokeRect') >= 0, 'inner border');
  assert.equal(ctx.lineWidth, 1);
  assert.equal(rec.calls.indexOf('createLinearGradient'), -1);
});

test('blank stage hint: drawn only when nothing is on the stage', function () {
  function hint(blank, clip, extra) {
    var rec = recorder();
    var r = renderRun(blank, clip, extra);
    return r.calls.indexOf('fillText') >= 0;
  }
  assert.equal(hint(true, false, {}), true, 'empty blank stage shows the hint');
  assert.equal(hint(true, true, {}), false, 'clip');
  assert.equal(hint(true, false, { theatre: { actors: [{ id: 'a' }] } }), false, 'actor');
  assert.equal(hint(true, false, { overlayStrokes: [{}] }), false, 'stroke');
  assert.equal(hint(true, false, { notes: [{}] }), false, 'note');
  assert.equal(hint(false, false, {}), false, 'built-in scene has no hint');
  assert.ok(!/Tap \+ to add/.test(lib.PLAYER_SCRIPT), 'the exported player has no hint');
});

test('timeline: stock V1/V2 keyframes are hidden on a blank stage until edited or a clip is loaded', function () {
  var src = fnSource('tlStockKeysHidden');
  var base = JSON.parse(JSON.stringify(BASE.keyframes));
  var stockCh = { v1: { x: [{ t: 0, v: 1 }] }, v2: { x: [{ t: 0, v: 2 }] } };
  var make = function (State) {
    return new Function('State', 'EMPTY_BASE', 'channelsFromKeyframes', src + '\nreturn tlStockKeysHidden;')(
      State, { keyframes: base }, function (k) { return k === base.v1 ? stockCh.v1 : stockCh.v2; });
  };
  var S = { blankStage: true, clipV1: null, clipV2: null, channels: JSON.parse(JSON.stringify(stockCh)) };
  var h = make(S);
  assert.equal(h('v1'), true);
  assert.equal(h('v2'), true);
  S.channels.v1.x.push({ t: 3, v: 0.5 });
  assert.equal(h('v1'), false, 'an added key shows again');
  assert.equal(h('v2'), true);
  S.clipV2 = { x: 1 };
  assert.equal(h('v2'), false, 'a clip shows the keys');
  S.blankStage = false; S.clipV2 = null; S.channels = JSON.parse(JSON.stringify(stockCh));
  assert.equal(h('v1'), false, 'built-in scene keeps its keys');
  assert.ok(/tlStockKeysHidden\(track\)/.test(fnSource('tlFamilyLayout')), 'layout uses it');
});
