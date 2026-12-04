'use strict';
/**
 * test.seed-payload.cjs - residual case: a Living Seed material whose data URI has no payload
 * bytes ('data:image/png;base64,') must not count as portable in any seed path.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC');
var s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);
var NAMES = [
  'newTheatre', 'addLayer', 'addActor', 'validateLivingSeed', 'buildLivingSeed', 'openLivingSeed',
  'seedReplaceSlot', 'seedRepairSlot', 'seedToPreviewTheatre', 'applyLivingSeed', 'seedPortableMaterialError'
];
var lib = new Function(html.slice(s1, s2) + '\nvar o={};' + NAMES.map(function (n) {
  return 'try{o.' + n + '=' + n + ';}catch(e){}';
}).join('') + 'return o;')();

var PNG_A = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
var PNG_B = 'data:image/png;base64,QkJCQg==';
var EMPTY = 'data:image/png;base64,';
var EMPTY_FORMS = [EMPTY, 'data:image/png;base64,=', 'data:image/png;base64,==', 'data:image/png;base64,\n', 'data:image/png;base64, '];

function photo(id, uri) { return { type: 'embedded-media', id: id, dataUri: uri }; }

function twoSlotSeed() {
  var t = lib.addLayer(lib.newTheatre(), 'P').theatre;
  var a = lib.addActor(t, { name: 'A', kind: 'photo', t0: 0, dur: 1.5, ref: photo('img-a', PNG_A) });
  var b = lib.addActor(a.theatre, { name: 'B', kind: 'photo', t0: 3, dur: 2, ref: photo('img-b', PNG_B) });
  assert.ok(a.ok && b.ok);
  var built = lib.buildLivingSeed(b.theatre, [a.id, b.id], { name: 'Two' });
  assert.ok(built.ok, built.error);
  return built.seed;
}

test('validator: empty or padding-only payloads are not portable; real PNGs still pass', function () {
  EMPTY_FORMS.forEach(function (u) {
    assert.ok(lib.seedPortableMaterialError('photo', photo('x', u)), 'must reject ' + JSON.stringify(u));
  });
  assert.equal(lib.seedPortableMaterialError('photo', photo('x', PNG_A)), null);
  assert.equal(lib.seedPortableMaterialError('photo', photo('x', PNG_B)), null);
});

test('open: bound slot with empty payload becomes missing, siblings and timings preserved', function () {
  var seed = JSON.parse(JSON.stringify(twoSlotSeed()));
  seed.slots[0].material.ref.dataUri = EMPTY;
  var opened = lib.openLivingSeed(seed);
  assert.ok(opened.ok, JSON.stringify(opened.errors));
  assert.deepEqual(opened.missing, ['slot-1']);
  assert.equal(opened.seed.slots[0].state, 'missing');
  assert.equal(opened.seed.slots[0].material, null);
  assert.equal(opened.seed.slots[1].state, 'bound');
  assert.equal(opened.seed.slots[1].material.ref.dataUri, PNG_B);
  assert.equal(opened.seed.slots[0].t0, 0);
  assert.equal(opened.seed.slots[0].dur, 1.5);
  assert.equal(opened.seed.slots[1].t0, 3);
  assert.equal(opened.seed.slots[1].dur, 2);
});

test('capture: actor with empty payload is captured as missing, sibling and timings preserved', function () {
  var t = lib.addLayer(lib.newTheatre(), 'P').theatre;
  var a = lib.addActor(t, { name: 'A', kind: 'photo', t0: 0, dur: 1.5, ref: photo('img-a', PNG_A) });
  var b = lib.addActor(a.theatre, { name: 'B', kind: 'photo', t0: 3, dur: 2, ref: photo('img-b', PNG_B) });
  var th = JSON.parse(JSON.stringify(b.theatre));
  th.actors.forEach(function (x) { if (x.id === a.id) x.ref.dataUri = EMPTY; });
  var built = lib.buildLivingSeed(th, [a.id, b.id], { name: 'Cap' });
  assert.ok(built.ok, built.error);
  assert.equal(built.seed.slots[0].state, 'missing');
  assert.equal(built.seed.slots[0].material, null);
  assert.equal(built.seed.slots[1].state, 'bound');
  assert.equal(built.seed.slots[0].t0, 0);
  assert.equal(built.seed.slots[1].t0, 3);
  assert.equal(built.seed.slots[1].dur, 2);
});

test('replace/repair with empty source is refused without mutating input; valid photo repairs', function () {
  var seed = twoSlotSeed();
  var missing = JSON.parse(JSON.stringify(seed));
  missing.slots[0].state = 'missing';
  missing.slots[0].material = null;
  missing.slots[0].missingReason = 'gone';
  [seed, missing].forEach(function (src) {
    EMPTY_FORMS.forEach(function (u) {
      var before = JSON.stringify(src);
      var r = lib.seedReplaceSlot(src, 'slot-1', { kind: 'photo', name: 'E', ref: photo('e', u) });
      assert.equal(r.ok, false);
      assert.equal(JSON.stringify(src), before, 'input unchanged');
      var rr = lib.seedRepairSlot(src, 'slot-1', { kind: 'photo', name: 'E', ref: photo('e', u) });
      assert.equal(rr.ok, false);
      assert.equal(JSON.stringify(src), before, 'input unchanged');
    });
  });
  var ok = lib.seedRepairSlot(missing, 'slot-1', { kind: 'photo', name: 'Good', ref: photo('g', PNG_A) });
  assert.ok(ok.ok, ok.error);
  assert.equal(ok.seed.slots[0].state, 'bound');
  var prev = lib.seedToPreviewTheatre(ok.seed, { total: 20 });
  assert.ok(prev.ok, prev.error);
  assert.equal(prev.theatre.actors.length, 2, 'passage restored');
  var applied = lib.applyLivingSeed(lib.addLayer(lib.newTheatre(), 'H').theatre, ok.seed, { total: 20, sessionBytes: 0 });
  assert.ok(applied.ok, applied.error);
  assert.equal(applied.ids.length, 2);
});

test('hand-built bound seed with empty payload: validate, preview and apply refuse', function () {
  var seed = JSON.parse(JSON.stringify(twoSlotSeed()));
  seed.slots[0].material.ref.dataUri = EMPTY;
  assert.equal(lib.validateLivingSeed(seed).ok, false);
  assert.equal(lib.seedToPreviewTheatre(seed, { total: 20 }).ok, false);
  assert.equal(lib.applyLivingSeed(lib.addLayer(lib.newTheatre(), 'H').theatre, seed, { total: 20, sessionBytes: 0 }).ok, false);
});
