'use strict';
/**
 * test.counterproof.cjs - Riana counterproofs against the shipped code.
 * Run: node --test test.counterproof.cjs
 * Uses the real Section 1 functions and the real commitGesture / refreshEffective
 * source text sliced from index.html (stubs only for UI and history).
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var textio = require('./examples/textio.cjs');
var readText = textio.readText;

var html = readText(path.join(__dirname, 'index.html'));
var S1 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var S2 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
if (S1 === -1 || S2 <= S1) throw new Error('Section 1 markers not found');
var pure = eval('(function(){\n' + html.slice(S1, S2) +
  '\nreturn { simplifyKeyframes: simplifyKeyframes, interpolateLinear: interpolateLinear, composeChannels: composeChannels, channelsFromKeyframes: channelsFromKeyframes, sampleChannel: sampleChannel, makeTake: makeTake, keyframesFromChannels: keyframesFromChannels, closeGesture: closeGesture };})()'); // eslint-disable-line no-eval

/* Slice the real source of a top-level function by brace matching. */
function fnSource(name) {
  var i = html.indexOf('function ' + name + '(');
  if (i === -1) throw new Error(name + ' source not found');
  var depth = 0, j = html.indexOf('{', i);
  for (var k = j; k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}') { depth--; if (depth === 0) return html.slice(i, k + 1); }
  }
  throw new Error(name + ' is unbalanced');
}
var commitSrc = fnSource('commitGesture');
var refreshSrc = fnSource('refreshEffective');
if (/function commitCapture/.test(html)) throw new Error('old destructive commitCapture must be gone');

/* Harness: real commitGesture + refreshEffective, real Section 1 functions, stubbed UI and history. */
function harness(keyframes, now) {
  var State = {
    keyframes: { v1: keyframes, v2: [] }, takes: [], nextTakeId: 1, effective: null,
    channels: { v1: pure.channelsFromKeyframes(keyframes), v2: pure.channelsFromKeyframes([]) }
  };
  var env = {
    State: State, pure: pure,
    noop: function () {}, Clock: { now: function () { return now; } }
  };
  var fn = new Function('env',
    'var State=env.State, makeTake=env.pure.makeTake, composeChannels=env.pure.composeChannels,' +
    'keyframesFromChannels=env.pure.keyframesFromChannels, recordHistory=env.noop, renderTakes=env.noop,' +
    'renderKfTable=env.noop, renderTimeline=env.noop, renderStage=env.noop, Clock=env.Clock, CAPTURE_MIN_DT=0.1;\n' +
    refreshSrc + '\n' + commitSrc + '\nrefreshEffective();\nreturn commitGesture;')(env);
  return { State: State, commit: fn };
}

function gesture(samplesXY, track) {
  var g = { track: track || 'v1', label: 'V1 take', samples: { x: [], y: [], scale: [], rot: [] } };
  samplesXY.forEach(function (p) { g.samples.x.push({ t: p.t, v: p.x }); g.samples.y.push({ t: p.t, v: p.y }); });
  return g;
}

test('A: scale variation inside the gesture interval survives a capture', function () {
  var kfs = [
    { t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 1, x: 0.5, y: 0.5, scale: 1 },
    { t: 2, x: 0.5, y: 0.5, scale: 1.8 }, { t: 3, x: 0.5, y: 0.5, scale: 0.6 },
    { t: 4, x: 0.5, y: 0.5, scale: 1 }, { t: 5, x: 0.5, y: 0.5, scale: 1 }
  ];
  var samples = [];
  for (var i = 0; i <= 40; i++) samples.push({ t: 0.5 + i * 0.1, x: i / 40, y: 0.2 });
  var h = harness(kfs, 4.5);
  var take = h.commit(gesture(samples));
  assert.ok(take, 'a take is recorded');
  var out = h.State.keyframes.v1;
  var s2 = pure.interpolateLinear(out, 2).scale;
  var s3 = pure.interpolateLinear(out, 3).scale;
  console.log('A observed scale(t=2)=' + s2 + ' scale(t=3)=' + s3 + ' kf=' + out.length);
  assert.ok(Math.abs(s2 - 1.8) < 0.05, 'scale at t=2 expected ~1.8, got ' + s2);
  assert.ok(Math.abs(s3 - 0.6) < 0.05, 'scale at t=3 expected ~0.6, got ' + s3);
});

test('B: a 60 ms gesture keeps its end point and is recorded', function () {
  var samples = [{ t: 2.00, x: 0.2, y: 0.3 }, { t: 2.06, x: 0.8, y: 0.3 }];
  var simple = pure.simplifyKeyframes(samples.slice(), 0.1, 0.01);
  console.log('B simplifyKeyframes returned ' + simple.length + ' keyframes: ' + JSON.stringify(simple));
  var base = [{ t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 10, x: 0.5, y: 0.5, scale: 1 }];
  var h = harness(base.map(function (k) { return Object.assign({}, k); }), 2.06);
  h.commit(gesture(samples));
  var out = h.State.keyframes.v1;
  console.log('B after commitGesture: ' + JSON.stringify(out));
  var hasEnd = out.some(function (k) { return Math.abs(k.t - 2.06) < 1e-9 && Math.abs(k.x - 0.8) < 1e-9; });
  assert.equal(simple.length, 2, 'simplifyKeyframes should return 2 keyframes, got ' + simple.length);
  assert.ok(simple.length === 2 && Math.abs(simple[1].t - 2.06) < 1e-9 && Math.abs(simple[1].x - 0.8) < 1e-9, 'end point (2.06, x 0.8) kept');
  assert.ok(hasEnd, 'commitGesture should record the end point t=2.06 x=0.8');
});

test('A (pure path): composeChannels keeps scale 1.8 at t=2 after an x/y-only take', function () {
  var kfs = [
    { t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 1, x: 0.5, y: 0.5, scale: 1 },
    { t: 2, x: 0.5, y: 0.5, scale: 1.8 }, { t: 3, x: 0.5, y: 0.5, scale: 0.6 },
    { t: 4, x: 0.5, y: 0.5, scale: 1 }, { t: 5, x: 0.5, y: 0.5, scale: 1 }
  ];
  var xs = [], ys = [];
  for (var i = 0; i <= 40; i++) { xs.push({ t: 0.5 + i * 0.1, v: i / 40 }); ys.push({ t: 0.5 + i * 0.1, v: 0.2 }); }
  var take = pure.makeTake('v1', 0.5, 4.5, { x: xs, y: ys }, { id: 'a', minDt: 0.1 });
  var out = pure.composeChannels({ v1: pure.channelsFromKeyframes(kfs), v2: pure.channelsFromKeyframes([]) }, [take]);
  assert.ok(Math.abs(pure.sampleChannel(out.v1.scale, 2, 1) - 1.8) < 1e-9);
  assert.ok(Math.abs(pure.sampleChannel(out.v1.scale, 3, 1) - 0.6) < 1e-9);
});

/* ── Review fixes: gesture lifecycle, run against the real source ── */
function lifecycle(now) {
  var State = { keyframes: { v1: [], v2: [] }, takes: [], nextTakeId: 1, effective: null,
    channels: { v1: pure.channelsFromKeyframes([]), v2: pure.channelsFromKeyframes([]) } };
  var env = { State: State, pure: pure, noop: function () {}, Clock: { now: function () { return env.now; } }, now: now,
    gestureProps: function () { return { rot: 0, scale: 1 }; } };
  var factory = new Function('env',
    'var State=env.State, makeTake=env.pure.makeTake, composeChannels=env.pure.composeChannels,' +
    'keyframesFromChannels=env.pure.keyframesFromChannels, recordHistory=env.noop, renderTakes=env.noop,' +
    'renderKfTable=env.noop, renderTimeline=env.noop, renderStage=env.noop, Clock=env.Clock, CAPTURE_MIN_DT=0.1,' +
    'CAPTURE_MAX_GESTURES=2, W=100, H=100, gestureProps=env.gestureProps, closeGesture=env.pure.closeGesture, captureGestures={}, captureActive=[];\n' +
    ['refreshEffective', 'commitGesture', 'pushSample', 'captureSample', 'finishAllGestures', 'closeAndCommit', 'pickGestureTrack', 'resetCaptureState']
      .map(fnSource).join('\n') +
    '\nreturn { refreshEffective: refreshEffective, finishAllGestures: finishAllGestures, pickGestureTrack: pickGestureTrack,' +
    ' resetCaptureState: resetCaptureState, start: function (g) { captureActive.push(g); g.ids.forEach(function (i) { captureGestures[i] = g; }); },' +
    ' live: function () { return { n: captureActive.length, ids: Object.keys(captureGestures).length }; } };');
  var api = factory(env);
  api.refreshEffective();
  return { State: State, env: env, api: api };
}

function liveGesture(track) {
  var g = { track: track, mode: track, label: track.toUpperCase() + ' take', ids: [1], pts: { 1: { x: 80, y: 40 } }, start: null, prevRot: 0,
    scale0: 1, rot0: 0, samples: { x: [], y: [], scale: [], rot: [] } };
  g.samples.x.push({ t: 1, v: 0.1 }, { t: 1.5, v: 0.5 });
  g.samples.y.push({ t: 1, v: 0.2 }, { t: 1.5, v: 0.3 });
  return g;
}

test('disarming Capture mid-gesture commits the live gesture as a take', function () {
  var L = lifecycle(2);
  L.api.start(liveGesture('v1'));
  L.api.finishAllGestures();
  assert.equal(L.State.takes.length, 1, 'the in-progress take is kept');
  assert.deepEqual(L.api.live(), { n: 0, ids: 0 });
  assert.ok(/if \(!captureArmed\) finishAllGestures\(\)/.test(html), 'the capture button calls finishAllGestures');
});

test('applyProject drops live gestures so they cannot commit into the new project', function () {
  var L = lifecycle(2);
  L.api.start(liveGesture('v1'));
  L.api.resetCaptureState();
  assert.deepEqual(L.api.live(), { n: 0, ids: 0 });
  assert.equal(L.State.takes.length, 0);
  var apply = fnSource('applyProject');
  assert.ok(apply.indexOf('resetCaptureState();') !== -1 && apply.indexOf('resetCaptureState();') < apply.indexOf("discardClip('clipV1')"));
});

test('pickGestureTrack allows one gesture per track', function () {
  var L = lifecycle(0);
  var v1 = liveGesture('v1');
  assert.equal(L.api.pickGestureTrack('v1', []), 'v1');
  assert.equal(L.api.pickGestureTrack('v1', [v1]), null, 'second finger on V1 is ignored');
  assert.equal(L.api.pickGestureTrack('v2', [v1]), 'v2');
  assert.equal(L.api.pickGestureTrack('pair', [v1]), 'v2');
  assert.equal(L.api.pickGestureTrack('pair', [v1, liveGesture('v2')]), null);
});
