'use strict';
/**
 * test.clips.cjs - editable video clip roundtrip (P0 from the 04.12.2026 counterprobe):
 * build -> validate -> spec -> add -> project save/open keeps sourceIn, sourceDuration, dur, start and adjustments.
 * Pure logic with a synthetic video data URI (no decoding). STAGE_CENTRIFUGE_HTML=<path> runs against another copy.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_CENTRIFUGE_HTML || path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);
var NAMES = ['newTheatre', 'addLayer', 'addActor', 'editInstance', 'theatreFindActor', 'validateProject', 'validateTheatre',
  'buildClipPackage', 'validateClipPackage', 'clipPackageSpec', 'setClipAdjustments'];
var lib = new Function(html.slice(s1, s2) + '\nvar o={};' + NAMES.map(function (n) {
  return 'try{o.' + n + '=' + n + ';}catch(e){}';
}).join('') + 'return o;')();

var VIDEO = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAHT';
var PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function videoTheatre(o) {
  var t = lib.addLayer(lib.newTheatre()).theatre;
  var r = lib.addActor(t, { name: 'Clip', kind: 'video', t0: o.t0 || 0, dur: o.dur, sourceIn: o.sourceIn, scale: o.scale || 1, rot: o.rot || 0, opacity: o.opacity === undefined ? 1 : o.opacity,
    ref: { type: 'embedded-media', id: 'file-v', dataUri: VIDEO, name: 'v.webm', sourceDuration: o.sourceDuration } });
  assert.ok(r.ok, r.error);
  return { t: r.theatre, id: r.id };
}
function reopen(pkg, start, total) {
  var json = JSON.parse(JSON.stringify(pkg));
  var v = lib.validateClipPackage(json);
  assert.ok(v.ok, v.errors.join(' | '));
  var t = lib.addLayer(lib.newTheatre()).theatre;
  var r = lib.addActor(t, lib.clipPackageSpec(json, start, total));
  assert.ok(r.ok, r.error);
  assert.deepEqual(lib.validateTheatre(r.theatre), []);
  return { t: t, r: r, actor: lib.theatreFindActor(r.theatre, r.id) };
}

test('video clip sourceDuration=8 sourceIn=3 dur=2: the package validates', function () {
  var f = videoTheatre({ sourceDuration: 8, sourceIn: 3, dur: 2 });
  var b = lib.buildClipPackage(f.t, f.id);
  assert.ok(b.ok, b.error);
  var v = lib.validateClipPackage(b.pkg);
  assert.ok(v.ok, v.errors.join(' | '));
});

test('video clip: clipPackageSpec keeps sourceIn and sourceDuration', function () {
  var f = videoTheatre({ sourceDuration: 8, sourceIn: 3, dur: 2 });
  var spec = lib.clipPackageSpec(lib.buildClipPackage(f.t, f.id).pkg, 0, 20);
  assert.equal(spec.sourceIn, 3);
  assert.equal(spec.ref.sourceDuration, 8);
  assert.equal(spec.dur, 2);
});

test('invalid video packages are still refused', function () {
  var f = videoTheatre({ sourceDuration: 8, sourceIn: 3, dur: 2 });
  var p = lib.buildClipPackage(f.t, f.id).pkg;
  function bad(fn, re) { var c = JSON.parse(JSON.stringify(p)); fn(c); var v = lib.validateClipPackage(c); assert.equal(v.ok, false); assert.match(v.errors.join(' '), re); }
  bad(function (c) { delete c.source.sourceDuration; }, /source duration/);
  bad(function (c) { c.source.sourceDuration = 4; }, /longer than its source/);
  bad(function (c) { c.edit.sourceIn = -1; }, /sourceIn/);
  bad(function (c) { c.edit.adjust = { brightness: 120 }; }, /adjustments require a photo/);
});

test('video clip: window longer than the stage keeps sourceIn and shrinks only dur', function () {
  var f = videoTheatre({ sourceDuration: 8, sourceIn: 3, dur: 5 });
  var spec = lib.clipPackageSpec(lib.buildClipPackage(f.t, f.id).pkg, 4, 2);
  assert.equal(spec.sourceIn, 3);
  assert.equal(spec.dur, 2);
  assert.equal(spec.t0, 0);
});

test('property: seeded video edits roundtrip build -> validate -> spec -> add -> project save/open', function () {
  var seed = 20261204;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
  for (var i = 0; i < 40; i++) {
    var sd = r3(1 + rnd() * 60), sIn = i % 5 === 0 ? 0 : r3(rnd() * (sd - 0.5)), dur = r3(0.1 + rnd() * (sd - sIn - 0.1));
    if (i === 1) { sd = 8; sIn = 3; dur = 2; }
    var total = 60, t0 = r3(rnd() * (total - dur)), sc = r3(0.1 + rnd() * 4), rot = r3(rnd() * 360 - 180), op = r3(rnd());
    var f = videoTheatre({ sourceDuration: sd, sourceIn: sIn, dur: dur, t0: t0, scale: sc, rot: rot, opacity: op });
    var b = lib.buildClipPackage(f.t, f.id);
    assert.ok(b.ok, b.error);
    var o = reopen(b.pkg, t0, total), a = o.actor, tag = ' case ' + i;
    assert.equal(a.sourceIn || 0, sIn, 'sourceIn' + tag);
    assert.equal(a.ref.sourceDuration, sd, 'sourceDuration' + tag);
    assert.equal(a.dur, dur, 'dur' + tag);
    assert.equal(a.t0, t0, 'start' + tag);
    assert.equal(a.scale, sc); assert.equal(a.rot, rot); assert.equal(a.opacity, op);
    assert.equal(a.ref.dataUri, VIDEO);
    assert.notEqual(a.ref.id, 'file-v', 'new independent source id');
    // project save and open
    var proj = JSON.parse(JSON.stringify(dog)); proj.theatre = o.r.theatre;
    var reread = JSON.parse(JSON.stringify(proj));
    var pv = lib.validateProject(reread);
    assert.ok(pv.ok, 'project' + tag + ': ' + (pv.errors || []).join(' | '));
    var a2 = reread.theatre.actors[0];
    assert.equal(a2.sourceIn || 0, sIn, 'project sourceIn' + tag);
    assert.equal(a2.ref.sourceDuration, sd);
    assert.equal(a2.dur, dur); assert.equal(a2.t0, t0);
    // saving the reopened clip again gives the same edit
    var again = lib.buildClipPackage(reread.theatre, a2.id);
    assert.ok(again.ok);
    assert.deepEqual(again.pkg.edit, b.pkg.edit, 'second roundtrip' + tag);
    assert.equal(again.pkg.source.sourceDuration, sd);
    // Undo/Redo: the input theatre is untouched by add, so Undo is the previous object and Redo the added one
    assert.equal(o.t.actors.length, 0);
    assert.equal(o.r.theatre.actors.length, 1);
  }
});

test('photo clips with adjustments still roundtrip, and carry no sourceIn', function () {
  var t = lib.addLayer(lib.newTheatre()).theatre;
  var r = lib.addActor(t, { name: 'Photo', kind: 'photo', t0: 1, dur: 4, scale: 2, rot: 10,
    ref: { type: 'embedded-media', id: 'file-p', dataUri: PNG, name: 'p.png', adjust: { brightness: 120, contrast: 90, saturation: 80, cropZoom: 1.5, cropAspect: '16:9' } } });
  var b = lib.buildClipPackage(r.theatre, r.id);
  assert.ok(b.ok, b.error);
  var o = reopen(b.pkg, 1, 20);
  assert.deepEqual(o.actor.ref.adjust, { brightness: 120, contrast: 90, saturation: 80, cropZoom: 1.5, cropAspect: '16:9' });
  assert.equal(o.actor.sourceIn, undefined);
  assert.equal(o.actor.dur, 4); assert.equal(o.actor.t0, 1);
});

test('older projects: the Dog piece still validates', function () {
  var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
  assert.equal(lib.validateProject(dog).ok, true);
});
