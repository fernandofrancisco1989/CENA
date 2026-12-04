'use strict';
/**
 * test.between.cjs - tests for The Seam (between.html).
 * Extracts the engine block and the simulation block from between.html, the same
 * way test.cjs extracts Section 1 from index.html. Browser, canvas and audio code
 * is NOT covered here.
 */
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var textio = require('./examples/textio.cjs');
var readText = textio.readText;
var cp = require('node:child_process');

var between = readText(path.join(__dirname, 'between.html'));
var index = readText(path.join(__dirname, 'index.html'));

function block(src, a, b) {
  var s = src.indexOf(a), e = src.indexOf(b);
  assert.ok(s !== -1 && e > s, 'markers ' + a + ' / ' + b);
  return src.slice(s + a.length, e);
}
var engineSrc = block(between, '/* BETWEEN_ENGINE_BEGIN */', '/* BETWEEN_ENGINE_END */');
var simSrc = block(between, '/* BETWEEN_SIM_BEGIN */', '/* BETWEEN_SIM_END */');

var S = eval('(function(){' + engineSrc + simSrc +
  'return { BT:BT, createRoom:createRoom, roomStep:roomStep, touchDown:touchDown, touchUp:touchUp, touchCancel:touchCancel,' +
  ' replayOps:replayOps, applyDueOps:applyDueOps, validateBetween:validateBetween, buildPerformance:buildPerformance,' +
  ' scaleNotes:scaleNotes, quantizeToScale:quantizeToScale, midiToHz:midiToHz, bodyBeat:bodyBeat };})()');

var DT = S.BT.DT;
function run(room, seconds) { var n = Math.round(seconds / DT); for (var i = 0; i < n; i++) S.roomStep(room, DT); }
function started() { var r = S.createRoom(); r.running = true; return r; }
function tap(room, x, y) { S.touchDown(room, x, y); run(room, 0.1); S.touchUp(room); }
function kinds(room, k) { return room.events.filter(function (e) { return e.kind === k; }); }
function script(room) {
  run(room, 1); tap(room, 0.4, 0.3); run(room, 1.5); tap(room, 0.6, 0.7); run(room, 3);
  S.touchDown(room, 0.2, 0.5); run(room, 1.2); S.touchUp(room); run(room, 6);
}

test('before Start nothing runs and touches are ignored', function () {
  var r = S.createRoom();
  run(r, 5);
  assert.equal(r.clocks[0].ct, 0);
  assert.equal(S.touchDown(r, 0.5, 0.5), false);
  assert.equal(r.events.length, 0);
});

test('clocks turn after Start: A period 4 s with 5 marks, B period 4*sqrt2 with 7 marks, quarter-tone apart', function () {
  var r = started();
  assert.equal(r.clocks[0].marks.length, 5);
  assert.equal(r.clocks[1].marks.length, 7);
  assert.equal(r.clocks[1].period, 4 * Math.SQRT2);
  run(r, 4.1);
  assert.equal(kinds(r, 'mark').filter(function (e) { return e.clock === 0; }).length, 5);
  assert.ok(Math.abs(r.clocks[1].notes[0] - r.clocks[0].notes[0] - 0.5) < 1e-9);
  assert.ok(r.clocks[0].ct > 3.99);
});

test('determinism: the same touch script gives an identical event list', function () {
  var a = started(), b = started();
  script(a); script(b);
  assert.ok(a.events.length > 20);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.log, b.log);
});

test('a single tap plants an ember and makes no body', function () {
  var r = started();
  tap(r, 0.5, 0.5);
  assert.equal(r.embers.length, 1);
  assert.equal(r.bodies.length, 0);
  assert.equal(kinds(r, 'body').length, 0);
});

test('ember plus tap makes exactly one body with fa from scale A and fb from scale B', function () {
  var r = started();
  tap(r, 0.4, 0.25); run(r, 1); tap(r, 0.6, 0.75);
  assert.equal(r.bodies.length, 1);
  assert.equal(r.embers.length, 0);
  var b = r.bodies[0];
  assert.equal(b.fa, S.quantizeToScale(1 - 0.25, r.clocks[0].notes, 2));
  assert.equal(b.fb, S.quantizeToScale(1 - 0.75, r.clocks[1].notes, 2));
  assert.ok(Math.abs(b.x - 0.5) < 1e-9 && Math.abs(b.y - 0.5) < 1e-9);
  assert.equal(kinds(r, 'body').length, 1);
  assert.ok(kinds(r, 'body')[0].beat > 0);
});

test('an ember expires after 20 s of piece time into a scar and makes no body', function () {
  var r = started();
  tap(r, 0.3, 0.3);
  run(r, 19); assert.equal(r.embers.length, 1);
  run(r, 1.5);
  assert.equal(r.embers.length, 0);
  assert.equal(r.bodies.length, 0);
  assert.equal(r.scars.length, 1);
  assert.equal(kinds(r, 'expire').length, 1);
});

test('max 3 bodies: the fourth birth dissolves the oldest', function () {
  var r = started();
  for (var i = 0; i < 4; i++) { tap(r, 0.4, 0.2 + i * 0.1); tap(r, 0.5, 0.2 + i * 0.1); }
  assert.equal(r.bodies.length, 3);
  assert.equal(kinds(r, 'dissolve').length, 1);
  assert.equal(kinds(r, 'body').length, 4);
});

test('wear: six marks by the nearer clock graft a new mark and a new note and leave a scar', function () {
  var r = started();
  tap(r, 0.1, 0.4); tap(r, 0.2, 0.6);   // body at x=0.15, nearer clock A
  var A = r.clocks[0];
  var marksBefore = A.marks.length, notesBefore = A.notes.length;
  run(r, 12);
  assert.equal(r.bodies.length, 0, 'body dissolved after grafting');
  assert.equal(kinds(r, 'graft').length, 1);
  assert.equal(kinds(r, 'graft')[0].clock, 0);
  assert.equal(A.marks.length, marksBefore + 1);
  assert.equal(A.extra.length, 1);
  assert.equal(A.notes.length, notesBefore + 1);
  assert.equal(r.scars.length, 1);
  assert.ok(kinds(r, 'wear').length >= 5);
  assert.equal(r.clocks[1].extra.length, 0, 'the other clock is unchanged');
});

test('wear moves fa and fb 25 percent toward the wearing clock scale', function () {
  var r = started();
  tap(r, 0.1, 0.4); tap(r, 0.2, 0.6);
  var b = r.bodies[0], fa0 = b.fa;
  var target = r.clocks[0].notes.map(function (n) { return n; });
  var best = Infinity, tn = 0;
  for (var k = -4; k <= 4; k++) target.forEach(function (n) { var d = Math.abs(n + 12 * k - fa0); if (d < best) { best = d; tn = n + 12 * k; } });
  while (kinds(r, 'wear').length === 0) run(r, 0.05);
  assert.ok(Math.abs(b.fa - (fa0 + 0.25 * (tn - fa0))) < 1e-9);
});

test('the grafted note and mark persist: later bodies use the changed clock', function () {
  var r = started();
  tap(r, 0.1, 0.4); tap(r, 0.2, 0.6);
  run(r, 12);
  var A = r.clocks[0];
  var extra = kinds(r, 'graft')[0].hz;
  assert.ok(A.notes.some(function (n) { return Math.abs(S.midiToHz(n) - extra) < 1e-6; }));
  var fresh = S.createRoom();
  assert.notEqual(A.notes.length, fresh.clocks[0].notes.length);
});

test('scar resonance: a body born within 0.15 of a scar gains a third partial', function () {
  var r = started();
  tap(r, 0.1, 0.4); tap(r, 0.2, 0.6);
  run(r, 12);
  assert.equal(r.scars.length, 1);
  var sc = r.scars[0];
  // body at the scar position: taps symmetric around it
  tap(r, sc.x - 0.02, sc.y); tap(r, sc.x + 0.02, sc.y);
  var born = kinds(r, 'body');
  var last = born[born.length - 1];
  assert.ok(last.scarHz > 0);
  var m = 69 + 12 * Math.log2(last.scarHz / 440);
  assert.ok(m >= 60 - 1e-9 && m < 72 + 1e-9, 'folded into one octave');
  // far from any scar: no third partial
  var far = S.createRoom(); far.running = true;
  tap(far, 0.9, 0.9); tap(far, 0.9, 0.8);
  assert.equal(kinds(far, 'body')[0].scarHz, null);
});

test('scars cap at 8, oldest dropped', function () {
  var r = started();
  for (var i = 0; i < 10; i++) { tap(r, 0.05 * i + 0.1, 0.5); run(r, 21); }
  assert.equal(r.scars.length, 8);
  assert.ok(Math.abs(r.scars[0].x - (0.05 * 2 + 0.1)) < 1e-9);
});

test('grip: holding slows the nearer clock to 0.25, release returns to 1 over 2 s, and a hold plants no ember', function () {
  var r = started();
  S.touchDown(r, 0.8, 0.5);                 // nearer to B
  run(r, 0.34); assert.equal(r.grip, null);
  run(r, 1.5);
  assert.equal(r.grip, 1);
  assert.ok(Math.abs(r.clocks[1].rate - 0.25) < 1e-9);
  assert.equal(r.clocks[0].rate, 1);
  S.touchUp(r);
  assert.equal(r.grip, null);
  assert.equal(r.embers.length, 0);
  assert.equal(r.log[0].kind, 'hold');
  run(r, 1); assert.ok(r.clocks[1].rate > 0.25 && r.clocks[1].rate < 1);
  run(r, 1.1); assert.equal(r.clocks[1].rate, 1);
});

test('a hold released without steps in between still plants no ember', function () {
  var r = started();
  S.touchDown(r, 0.5, 0.5); r.now += 1; S.touchUp(r);
  assert.equal(r.embers.length, 0);
  assert.equal(r.log[0].kind, 'hold');
});

test('stillness: 45 s without touch stops the clocks; first touch resumes from the same phases', function () {
  var r = started();
  run(r, 44);
  assert.equal(r.still, false);
  run(r, 1.2);
  assert.equal(r.still, true);
  assert.equal(kinds(r, 'still').length, 1);
  var ct = r.clocks[0].ct, cb = r.clocks[1].ct, marks = kinds(r, 'mark').length;
  run(r, 10);
  assert.equal(r.clocks[0].ct, ct);
  assert.equal(r.clocks[1].ct, cb);
  assert.equal(kinds(r, 'mark').length, marks);
  S.touchDown(r, 0.5, 0.5);
  assert.equal(r.still, false);
  assert.equal(kinds(r, 'resume').length, 1);
  S.touchUp(r);
  run(r, 1);
  assert.ok(r.clocks[0].ct > ct);
});

test('a touch resets the stillness timer and a held touch is not stillness', function () {
  var r = started();
  run(r, 40); tap(r, 0.5, 0.5); run(r, 40);
  assert.equal(r.still, false);
  S.touchDown(r, 0.5, 0.5); run(r, 60);
  assert.equal(r.still, false);
});

test('replay of a logged performance reproduces the live event list', function () {
  var live = started();
  script(live);
  var rep = started();
  var ops = S.replayOps(live.log), cur = 0, n = Math.round(live.now / DT);
  for (var i = 0; i < n + 5; i++) { cur = S.applyDueOps(rep, ops, cur); S.roomStep(rep, DT); }
  assert.equal(cur, ops.length);
  assert.deepEqual(rep.log.map(function (t) { return t.kind; }), live.log.map(function (t) { return t.kind; }));
  var a = live.events.filter(function (e) { return e.t <= live.t; });
  assert.deepEqual(rep.events.slice(0, a.length), a);
});

test('buildPerformance has the documented shape and validates', function () {
  var r = started(); script(r);
  var p = S.buildPerformance(r);
  assert.equal(p.format, 'stage-between');
  assert.equal(p.version, 1);
  assert.ok(p.rules && p.touches.length === r.log.length && Array.isArray(p.scars));
  var v = S.validateBetween(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(v, { ok: true, errors: [] });
});

test('validateBetween rejects bad files and never mutates its input', function () {
  var good = S.buildPerformance((function () { var r = started(); script(r); return r; })());
  function bad(mut) {
    var o = JSON.parse(JSON.stringify(good)); mut(o);
    var before = JSON.stringify(o);
    var v = S.validateBetween(o);
    assert.equal(JSON.stringify(o), before, 'input unchanged');
    assert.equal(v.ok, false); assert.ok(v.errors.length > 0);
  }
  [null, 5, 'x', [], {}].forEach(function (x) { assert.equal(S.validateBetween(x).ok, false); });
  bad(function (o) { o.format = 'other'; });
  bad(function (o) { o.version = 2; });
  bad(function (o) { o.touches = 'no'; });
  bad(function (o) { o.touches[0].x = 2; });
  bad(function (o) { o.touches[0].kind = 'swipe'; });
  bad(function (o) { o.touches[0].t = -1; });
  bad(function (o) { o.touches[0].duration = NaN; });
  bad(function (o) { o.touches[0].kind = 'hold'; });
  bad(function (o) { o.touches = o.touches.reverse(); });
  bad(function (o) { o.scars = [{ x: 0 }]; });
  bad(function (o) { o.rules = 3; });
  bad(function (o) { o.touches = new Array(2001).fill(o.touches[0]); });
});

test('markup: STOP SOUND, Reset, Back to Stage, footer, Escape handler and role=alert are present', function () {
  assert.match(between, /<button[^>]*id="stop"[^>]*>STOP SOUND<\/button>/);
  assert.match(between, /id="reset"[^>]*>Reset the room</);
  assert.match(between, /<a id="back" href="index\.html">Back to Stage<\/a>/);
  assert.match(between, /id="start"[^>]*>Start sound</);
  assert.match(between, /Programmed: two clocks, scales, rules\. Human: every touch\. Replay is a recording of a human performance\./);
  assert.match(between, /ev\.key === 'Escape'[^}]*stopSound\(\)/);
  assert.match(between, /\$\('stop'\)\.addEventListener\('click', stopSound\)/);
  assert.match(between, /id="errors" role="alert"/);
  assert.match(between, /touch-action: none/);
  assert.match(between, /The room is still\. Touch to continue\./);
  assert.match(between, /min-height: 44px/);
});

test('STOP ramps the master to zero within 50 ms, stops oscillators and suspends', function () {
  var fn = block(between, 'function stopSound() {', 'function playHit(');
  assert.match(fn, /linearRampToValueAtTime\(0, now \+ 0\.04\)/);
  assert.match(fn, /o\.stop\(now \+ 0\.05\)/);
  assert.match(fn, /ctx\.suspend\(\)/);
});

test('STOP pressed while resume is pending cancels the late sound-on', function () {
  var start = block(between, 'function startSound() {', 'function startDrone(');
  assert.match(start, /var gen = \+\+soundGen/);
  assert.match(start, /if \(gen !== soundGen\) return;/);
  assert.match(block(between, 'function stopSound() {', 'function playHit('), /soundGen\+\+/);
  assert.match(start, /if \(!replay\) syncBodies\(\)/);
});

test('no audio before Start: no AudioContext is created at load', function () {
  var tail = between.slice(between.indexOf('/* BETWEEN_SIM_END */'));
  var calls = tail.split('\n').filter(function (l) { return /ensureAudio\(\)/.test(l) && !/function ensureAudio/.test(l); });
  assert.equal(calls.length, 1);
  assert.match(tail, /function startSound\(\) \{\s*showError\(''\);\s*if \(!ensureAudio\(\)\)/);
});

test('single file: no http(s) URLs, no external src/href, exactly one new Ctor(, no Math.random in the simulation', function () {
  assert.equal(/https?:/i.test(between), false);
  assert.equal((between.match(/new Ctor\(/g) || []).length, 1);
  assert.equal(/<script[^>]*\ssrc=/i.test(between), false);
  assert.equal(/<link[^>]*rel=["']?stylesheet/i.test(between), false);
  assert.equal(/Math\.random|Date\.now|performance\.now/.test(simSrc), false);
  assert.equal(/localStorage/.test(between), false);
});

test('drift: the embedded engine equals the functions in index.html and the build is reproducible', function () {
  ['scaleNotes', 'quantizeToScale', 'midiToHz', 'euclidean', 'easeValue', 'isScaleName'].forEach(function (name) {
    var s = index.indexOf('\nfunction ' + name + '(');
    var e = index.indexOf('\n}\n', s);
    var src = index.slice(s + 1, e + 3).replace(/\s+$/, '');
    assert.ok(engineSrc.indexOf(src) !== -1, name + ' matches index.html');
  });
  var s2 = index.indexOf('\nvar SCALE_INTERVALS = {');
  var e2 = index.indexOf('\n};\n', s2);
  assert.ok(engineSrc.indexOf(index.slice(s2 + 1, e2 + 4).replace(/\s+$/, '')) !== -1, 'SCALE_INTERVALS');
  var before = readText(path.join(__dirname, 'between.html'));
  cp.execFileSync(process.execPath, [path.join(__dirname, 'examples', 'build_between.cjs')], { stdio: 'pipe' });
  assert.equal(readText(path.join(__dirname, 'between.html')), before);
});

test('classic Stage links to the separate page and keeps no external URLs in its script', function () {
  // the welcome link was removed (subtraction); the link remains in the Seam section
  assert.match(index, /<a href="between\.html">Open the original Seam<\/a>/);
  assert.equal(/https?:\/\/(?!www\.w3\.org)/.test(index.slice(index.indexOf('<script>'))), false);
});
