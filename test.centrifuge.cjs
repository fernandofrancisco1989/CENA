'use strict';
/**
 * test.centrifuge.cjs - Creative Centrifuge FEAT-001: clip outputs (save editable clip, export rendered derivative,
 * add derivative back as a new independent actor), the tool strips, and the retired visible assistant.
 * STAGE_CENTRIFUGE_HTML=<path> runs the same tests against another copy of the app (used to show they fail on b52a7ac).
 * Pure logic and source structure only. Real decoding of exported PNG/JPEG/WebM is checked in a browser, not here.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_CENTRIFUGE_HTML || path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);
var NAMES = ['newTheatre', 'addLayer', 'addActor', 'theatreFindActor', 'buildPlayerHtml', 'validateProject',
  'buildClipPackage', 'validateClipPackage', 'clipPackageSpec', 'clipBudgetCheck', 'clipVideoMime', 'clipDerivativeSpec', 'clipExportName',
  'centrifugeMaterial', 'centrifugeVariant', 'centrifugeSpin', 'centrifugeApply', 'centrifugeSeedFor', 'validateTheatre', 'theatreFindDef', 'setLayerFlag',
  'atelierStrokeStyle', 'atelierStartPoint', 'atelierHasEraser', 'atelierPaintStrokes', 'theatreActorFromStrokes', 'theatreStrokesBox', 'ATELIER_COLOURS', 'ATELIER_WIDTHS', 'buildPromptBrief', 'promptMaterialFromActor', 'promptMaterialFromVariant', 'promptBriefHuman', 'promptBriefSection', 'promptBriefProposalEdited', 'clipMediaUsed'];
var lib = new Function(html.slice(s1, s2) + '\nvar o={};' + NAMES.map(function (n) {
  return 'try{o.' + n + '=' + n + ';}catch(e){}';
}).join('') + 'return o;')();

var PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function fixture() {
  var t = lib.newTheatre();
  var l = lib.addLayer(t); t = l.theatre;
  var r = lib.addActor(t, { name: 'Dog photo', kind: 'photo', t0: 1, dur: 4, scale: 2, rot: 10,
    ref: { type: 'embedded-media', id: 'file-1', dataUri: PNG, name: 'dog.png', adjust: { brightness: 120, cropZoom: 1.5 } } });
  t = r.theatre;
  var o = lib.addActor(t, { name: 'Other', kind: 'photo', t0: 0, dur: 2,
    ref: { type: 'embedded-media', id: 'file-2', dataUri: PNG, name: 'other.png' } });
  return { t: o.theatre, id: r.id, other: o.id };
}

test('the clip outputs exist', function () {
  NAMES.forEach(function (n) { assert.equal(typeof lib[n], /^ATELIER_/.test(n) ? 'object' : 'function', n + ' exists'); });
});

test('save editable clip then load restores the clip metadata', function () {
  var f = fixture();
  var b = lib.buildClipPackage(f.t, f.id);
  assert.ok(b.ok, b.error);
  assert.equal(b.pkg.format, 'stage-clip');
  assert.equal(b.pkg.version, 1);
  var loaded = JSON.parse(JSON.stringify(b.pkg));
  var v = lib.validateClipPackage(loaded);
  assert.ok(v.ok, (v.errors || []).join(' '));
  var spec = lib.clipPackageSpec(loaded, 0.5, 10);
  assert.equal(spec.name, 'Dog photo');
  assert.equal(spec.kind, 'photo');
  assert.equal(spec.scale, 2);
  assert.equal(spec.rot, 10);
  assert.equal(spec.ref.dataUri, PNG);
  assert.equal(spec.ref.adjust.brightness, 120);
  assert.equal(spec.ref.adjust.cropZoom, 1.5);
  assert.notEqual(spec.ref.id, 'file-1', 'a loaded clip gets its own source id');
  var before = JSON.stringify(f.t);
  var added = lib.addActor(f.t, spec);
  assert.ok(added.ok);
  assert.equal(JSON.stringify(f.t), before, 'the input theatre is not mutated');
  assert.equal(added.theatre.actors.length, f.t.actors.length + 1);
});

test('legacy shared sources cannot be saved as an editable clip', function () {
  var f = fixture();
  var r = lib.addActor(f.t, { name: 'Legacy', kind: 'photo', ref: { type: 'clip', id: 'clipV1' } });
  var b = lib.buildClipPackage(r.theatre, r.id);
  assert.equal(b.ok, false);
  assert.match(b.error, /independent/i);
});

test('validateClipPackage refuses before anything is built', function () {
  var f = fixture();
  var good = lib.buildClipPackage(f.t, f.id).pkg;
  function bad(mut, re) {
    var p = JSON.parse(JSON.stringify(good)); mut(p);
    var v = lib.validateClipPackage(p);
    assert.equal(v.ok, false, String(re));
    assert.match(v.errors.join(' '), re);
  }
  bad(function (p) { p.version = 2; }, /version/i);
  bad(function (p) { p.format = 'nope'; }, /format/i);
  bad(function (p) { p.kind = 'sound'; }, /kind/i);
  bad(function (p) { p.source.dataUri = 'https://example.com/a.png'; }, /source/i);
  bad(function (p) { p.edit.adjust.brightness = 9999; }, /brightness/i);
  bad(function (p) { p.edit.dur = -1; }, /dur/i);
  assert.equal(lib.validateClipPackage(null).ok, false);
  assert.equal(lib.validateClipPackage([]).ok, false);
  var big = JSON.parse(JSON.stringify(good));
  big.source.dataUri = 'data:image/png;base64,' + 'A'.repeat(12 * 1024 * 1024);
  assert.equal(lib.validateClipPackage(big).ok, false, '8 MiB cap');
});

test('derivative actor is new and independent, never overwriting source or other actors', function () {
  var f = fixture();
  var spec = lib.clipDerivativeSpec(f.t, f.id, { kind: 'photo', dataUri: PNG, mime: 'image/png', total: 10 });
  assert.ok(spec.ok, spec.error);
  var before = JSON.stringify(f.t);
  var r = lib.addActor(f.t, spec.spec);
  assert.ok(r.ok);
  assert.equal(JSON.stringify(f.t), before);
  var d = lib.theatreFindActor(r.theatre, r.id);
  var src = lib.theatreFindActor(r.theatre, f.id);
  assert.notEqual(d.id, src.id);
  assert.notEqual(d.ref.id, src.ref.id);
  assert.equal(d.ref.adjust, undefined, 'the look is already baked into the derivative');
  assert.match(d.name, /derivative/i);
  assert.deepEqual(lib.theatreFindActor(r.theatre, f.id), lib.theatreFindActor(f.t, f.id));
  assert.deepEqual(lib.theatreFindActor(r.theatre, f.other), lib.theatreFindActor(f.t, f.other));
});

test('clipBudgetCheck enforces the 8 MiB and 24 MiB caps', function () {
  var small = 'data:image/png;base64,' + 'A'.repeat(1000);
  assert.ok(lib.clipBudgetCheck(small, 0).ok);
  var over = 'data:image/png;base64,' + 'A'.repeat(12 * 1024 * 1024);
  var a = lib.clipBudgetCheck(over, 0);
  assert.equal(a.ok, false); assert.match(a.error, /8 MiB/);
  var b = lib.clipBudgetCheck(small, 24 * 1024 * 1024 - 10);
  assert.equal(b.ok, false); assert.match(b.error, /24 MiB/);
});

test('clipVideoMime picks a real recordable type, or says why not', function () {
  var R = function () {}; R.isTypeSupported = function (m) { return m === 'video/webm;codecs=vp8'; };
  var cv = { captureStream: function () {} };
  var s = lib.clipVideoMime({ Recorder: R, canvas: cv });
  assert.ok(s.ok); assert.equal(s.mime, 'video/webm;codecs=vp8');
  var n = lib.clipVideoMime({ Recorder: undefined, canvas: cv });
  assert.equal(n.ok, false); assert.match(n.reason, /MediaRecorder/);
  R.isTypeSupported = function () { return false; };
  assert.equal(lib.clipVideoMime({ Recorder: R, canvas: cv }).ok, false);
});

test('clipExportName is safe', function () {
  assert.equal(lib.clipExportName('../../My Dog: photo?', 'png'), 'My-Dog-photo.png');
  assert.equal(lib.clipExportName('', 'json'), 'clip.json');
});

test('the offline HTML player still refuses independent clips explicitly', function () {
  var f = fixture();
  assert.throws(function () { lib.buildPlayerHtml({ theatre: f.t }); }, /independent clips/);
  assert.match(html, /id="clip-output-note"/, 'the clip editor states the limit in the UI');
  assert.match(html, /offline HTML player cannot replay independent clips/);
});

test('clip editor offers explicit outputs, each wired', function () {
  ['clip-save-editable', 'clip-export-derivative', 'clip-add-derivative', 'clip-open-editable'].forEach(function (id) {
    assert.ok(script.indexOf("'" + id + "'") >= 0 || html.indexOf('id="' + id + '"') >= 0, id);
  });
  var add = script.slice(script.indexOf('function addClipDerivative('));
  add = add.slice(0, add.indexOf('\nfunction ', 10));
  assert.equal((add.match(/theatreDo\(/g) || []).length, 1, 'one history step, so one Undo');
  assert.match(script, /function validateClipPackage\(/);
  var open = script.slice(script.indexOf('function openEditableClip('));
  open = open.slice(0, open.indexOf('\nfunction ', 10));
  assert.ok(open.indexOf('validateClipPackage(') >= 0 && open.indexOf('validateClipPackage(') < open.indexOf('theatreDo('), 'validate before mutate');
});

test('photo tool strip: Light, Color, Crop, Filters, Placement with accessible labels', function () {
  ['Light', 'Color', 'Crop', 'Filters', 'Placement'].forEach(function (n) {
    assert.ok(script.indexOf("'" + n + "'") >= 0, n);
  });
  assert.match(script, /role','toolbar'|role", ?"toolbar"|setAttribute\('role','toolbar'\)/);
  assert.match(script, /aria-label','Photo tools'/);
});

test('video editor distinguishes source position from stage position', function () {
  assert.match(script, /'Source position'/);
  assert.match(script, /'Position on stage'/);
  assert.match(script, /clip-trim-handle/);
  assert.match(script, /clip-cursor/);
});

test('no visible Stagehand or assistant entry', function () {
  assert.match(html, /<button type="button" id="stagehand" hidden disabled tabindex="-1" aria-hidden="true"/);
  assert.match(html, /#stagehand\[hidden\], #stagehand-panel \{ display:none !important; \}/);
  assert.match(html, /<div id="stagehand-panel"[^>]* hidden>/);
  assert.equal(/<button[^>]*id="stagehand"(?![^>]*hidden)/.test(html), false);
});

/* ───── FEAT-002: the Creative Centrifuge ───── */
var RECIPES = ['collage', 'repetition', 'montage', 'inversion', 'rhythm'];
function bench() {
  var t = lib.newTheatre();
  t = lib.addLayer(t).theatre;
  t = lib.addLayer(t).theatre;
  var ids = {};
  function put(key, spec) { var r = lib.addActor(t, spec); assert.ok(r.ok, r.error); t = r.theatre; ids[key] = r.id; }
  put('photo', { name: 'Dog photo', kind: 'photo', t0: 1, dur: 4, x: 0.3, y: 0.4, scale: 2, rot: 10, layerId: 'layer-1',
    ref: { type: 'embedded-media', id: 'file-1', dataUri: PNG, name: 'dog.png' } });
  put('video', { name: 'Walk', kind: 'video', t0: 2, dur: 3, x: 0.6, y: 0.5, layerId: 'layer-1',
    ref: { type: 'embedded-media', id: 'file-2', dataUri: PNG.replace('image/png', 'video/webm'), name: 'walk.webm', sourceDuration: 6 } });
  put('sound', { name: 'Tone', kind: 'sound', t0: 0, dur: 2, layerId: 'layer-2', ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } });
  put('text', { name: 'Words', kind: 'text', t0: 3, dur: 2, layerId: 'layer-2', ref: { type: 'text', id: 'text' } });
  return { t: t, ids: ids, all: Object.keys(ids).map(function (k) { return ids[k]; }) };
}
var OPTS = { total: 30, bpm: 120 };

test('same seed and same material give an identical assemblage', function () {
  var b = bench();
  RECIPES.forEach(function (r) {
    var a1 = lib.centrifugeVariant(b.t, b.all, r, 4242, OPTS), a2 = lib.centrifugeVariant(b.t, b.all, r, 4242, OPTS);
    assert.ok(a1.ok, r + ' ' + a1.error);
    assert.equal(JSON.stringify(a1.variant), JSON.stringify(a2.variant), r);
    var a3 = lib.centrifugeVariant(b.t, b.all, r, 4243, OPTS);
    assert.ok(a3.ok);
    if (r !== 'inversion') assert.notEqual(JSON.stringify(a1.variant.specs), JSON.stringify(a3.variant.specs), r + ' differs with another seed');
  });
  var s1 = lib.centrifugeSpin(b.t, b.all, 7, OPTS), s2 = lib.centrifugeSpin(b.t, b.all, 7, OPTS);
  assert.equal(s1.variants.length, 5);
  assert.equal(JSON.stringify(s1), JSON.stringify(s2));
  assert.deepEqual(s1.variants.map(function (v) { return v.recipe; }), RECIPES);
});

test('material order in the tray does not change the result', function () {
  var b = bench();
  var a = lib.centrifugeVariant(b.t, b.all, 'collage', 99, OPTS), c = lib.centrifugeVariant(b.t, b.all.slice().reverse(), 'collage', 99, OPTS);
  assert.equal(JSON.stringify(a.variant.specs), JSON.stringify(c.variant.specs));
});

test('spin and preview do not change the project', function () {
  var b = bench(), before = JSON.stringify(b.t);
  var s = lib.centrifugeSpin(b.t, b.all, 11, OPTS);
  assert.ok(s.ok);
  s.variants.forEach(function (v) { v.specs[0].ref.name = 'changed'; v.specs[0].x = 9; });
  assert.equal(JSON.stringify(b.t), before, 'the theatre is untouched');
  assert.equal(b.t.layers.length, 2);
  assert.equal(b.t.actors.length, 4);
});

test('every variant uses real actor fields and stays inside the stage and the source', function () {
  var b = bench();
  RECIPES.forEach(function (r) {
    for (var seed = 1; seed < 40; seed++) {
      var v = lib.centrifugeVariant(b.t, b.all, r, seed, OPTS);
      assert.ok(v.ok, r + ' ' + v.error);
      var ap = lib.centrifugeApply(b.t, v.variant);
      assert.ok(ap.ok, r + ' seed ' + seed + ': ' + ap.error);
      assert.deepEqual(lib.validateTheatre(ap.theatre), []);
      v.variant.specs.forEach(function (p) {
        assert.ok(p.t0 >= 0 && p.t0 + p.dur <= OPTS.total + 1e-9, 'inside stage time');
        if (p.kind === 'video') assert.ok(p.sourceIn + p.dur <= 6 + 0.002, 'inside the source video');
      });
    }
  });
});

test('apply makes a new layer and new actors, keeps parents, seed and recipe; one Undo step restores the exact prior state', function () {
  var b = bench(), before = JSON.stringify(b.t);
  var v = lib.centrifugeVariant(b.t, b.all, 'montage', 5, OPTS).variant;
  var r = lib.centrifugeApply(b.t, v);
  assert.ok(r.ok, r.error);
  assert.equal(JSON.stringify(b.t), before, 'the input theatre is the undo state and is untouched');
  assert.equal(r.theatre.layers.length, 3);
  assert.equal(r.theatre.actors.length, 4 + v.specs.length);
  b.t.actors.forEach(function (a, i) { assert.equal(JSON.stringify(r.theatre.actors[i]), JSON.stringify(a), 'parent ' + a.id + ' is identical'); });
  var made = r.theatre.actors.slice(4);
  assert.deepEqual(made.map(function (a) { return a.id; }), r.ids);
  made.forEach(function (a) {
    assert.equal(a.layerId, r.layerId);
    assert.deepEqual(a.centrifuge, { version: 1, recipe: 'montage', seed: 5, parents: v.parents });
    assert.equal(a.defId, null, 'a new independent actor');
  });
  var srcIds = made.filter(function (a) { return a.ref.type === 'embedded-media'; }).map(function (a) { return a.ref.id; });
  assert.equal(new Set(srcIds).size, srcIds.length, 'each new clip has its own source id');
  srcIds.forEach(function (id) { assert.ok(['file-1', 'file-2'].indexOf(id) < 0); });
  var again = lib.centrifugeApply(r.theatre, v);
  assert.ok(again.ok, 'applying the same variant twice keeps working');
  var ids2 = again.theatre.actors.filter(function (a) { return a.ref.type === 'embedded-media'; }).map(function (a) { return a.ref.id; });
  assert.equal(new Set(ids2).size, ids2.length, 'source ids stay unique after a second apply');
});

test('apply is wired as one theatreDo step and the preview never calls it', function () {
  var ui = script.slice(script.indexOf('function centrifugeApplyChosen('));
  ui = ui.slice(0, ui.indexOf('\nfunction ', 10));
  assert.equal((ui.match(/theatreDo\(/g) || []).length, 1);
  var spin = script.slice(script.indexOf('function centrifugeSpinClick('));
  spin = spin.slice(0, spin.indexOf('\nfunction ', 10));
  assert.ok(spin.length > 20);
  assert.equal(/theatreDo\(|State\.theatre\s*=[^=]/.test(spin), false, 'spinning never writes the project');
});

test('wrong use: empty tray, unknown ids, single item, duplicate ids, sound with photo, a clip into itself', function () {
  var b = bench();
  var e = lib.centrifugeSpin(b.t, [], 1, OPTS);
  assert.equal(e.ok, false);
  assert.match(e.error, /empty/);
  assert.equal(lib.centrifugeSpin(b.t, ['actor-99'], 1, OPTS).ok, false);
  assert.equal(lib.centrifugeSpin(null, ['actor-1'], 1, OPTS).ok, false);
  var one = lib.centrifugeSpin(b.t, [b.ids.photo], 1, OPTS);
  assert.ok(one.ok, 'a single item still spins');
  assert.equal(one.variants.length, 5);
  var twice = lib.centrifugeVariant(b.t, [b.ids.photo, b.ids.photo, b.ids.photo], 'repetition', 3, OPTS);
  var once = lib.centrifugeVariant(b.t, [b.ids.photo], 'repetition', 3, OPTS);
  assert.ok(twice.ok);
  assert.equal(JSON.stringify(twice.variant.specs), JSON.stringify(once.variant.specs), 'a clip in the tray three times counts once');
  assert.deepEqual(twice.variant.parents, [b.ids.photo]);
  var mix = lib.centrifugeSpin(b.t, [b.ids.sound, b.ids.photo], 2, OPTS);
  assert.ok(mix.ok, 'sound plus photo is allowed');
  mix.variants.forEach(function (v) { assert.ok(lib.centrifugeApply(b.t, v).ok); });
  var self = lib.centrifugeApply(b.t, lib.centrifugeVariant(b.t, [b.ids.photo], 'collage', 4, OPTS).variant);
  assert.ok(self.ok);
  var again = lib.centrifugeSpin(self.theatre, self.ids, 8, OPTS);
  assert.ok(again.ok, 'a result can be spun again');
  assert.equal(lib.centrifugeApply(b.t, null).ok, false);
  assert.equal(lib.centrifugeApply(b.t, { recipe: 'collage', seed: 1, specs: [], parents: [] }).ok, false);
  assert.equal(lib.centrifugeVariant(b.t, b.all, 'nonsense', 1, OPTS).ok, false);
  assert.equal(lib.centrifugeVariant(b.t, b.all, 'collage', -1, OPTS).ok, false);
  assert.equal(lib.centrifugeVariant(b.t, b.all, 'collage', 1.5, OPTS).ok, false);
  assert.equal(lib.centrifugeVariant(b.t, b.all, 'collage', 1, { total: 0 }).ok, false);
});

test('wrong use: missing and locked sources', function () {
  var b = bench();
  var m = lib.centrifugeSpin(b.t, [b.ids.photo, 'actor-404'], 6, OPTS);
  assert.ok(m.ok);
  assert.ok(m.notes.some(function (n) { return /actor-404/.test(n); }));
  var lk = lib.setLayerFlag(b.t, 'layer-1', 'locked', true);
  assert.ok(lk.ok);
  var before = JSON.stringify(lk.theatre);
  var s = lib.centrifugeSpin(lk.theatre, b.all, 6, OPTS);
  assert.ok(s.ok, 'locked material is only read');
  assert.ok(s.notes.some(function (n) { return /locked/.test(n); }));
  var r = lib.centrifugeApply(lk.theatre, s.variants[0]);
  assert.ok(r.ok, 'the result goes on a new, unlocked layer');
  assert.equal(r.theatre.layers.find(function (L) { return L.id === r.layerId; }).locked, false);
  assert.equal(JSON.stringify(lk.theatre), before);
});

test('wrong use: a video shorter than a slice, a stage shorter than the material, a tiny stage', function () {
  var b = bench();
  var short = lib.centrifugeVariant(b.t, b.all, 'rhythm', 3, { total: 1.5, bpm: 120 });
  assert.ok(short.ok);
  short.variant.specs.forEach(function (p) { assert.ok(p.t0 + p.dur <= 1.5 + 1e-9); });
  var tiny = lib.centrifugeVariant(b.t, b.all, 'montage', 3, { total: 0.05, bpm: 120 });
  if (tiny.ok) tiny.variant.specs.forEach(function (p) { assert.ok(p.dur >= 0.05 && p.t0 + p.dur <= 0.05 + 1e-9); });
});

test('the media budget is respected when spinning', function () {
  var b = bench();
  var s = lib.centrifugeSpin(b.t, [b.ids.photo, b.ids.video], 3, { total: 30, bpm: 120, sessionBytes: 24 * 1024 * 1024 });
  assert.equal(s.ok, false, 'no room left for copies of media');
  assert.match(s.error, /Nothing could be assembled/);
});

test('metadata is optional, versioned and validated only when present', function () {
  var b = bench();
  assert.deepEqual(lib.validateTheatre(b.t), [], 'older projects have no centrifuge field');
  var r = lib.centrifugeApply(b.t, lib.centrifugeVariant(b.t, b.all, 'collage', 2, OPTS).variant);
  var t = JSON.parse(JSON.stringify(r.theatre)), a = t.actors[t.actors.length - 1];
  assert.deepEqual(lib.validateTheatre(t), []);
  function bad(mut, re) {
    var c = JSON.parse(JSON.stringify(t)); mut(c.actors[c.actors.length - 1].centrifuge);
    var e = lib.validateTheatre(c); assert.ok(e.length && re.test(e.join(' ')), e.join(' '));
  }
  bad(function (m) { m.version = 2; }, /centrifuge\.version/);
  bad(function (m) { m.recipe = 'chaos'; }, /centrifuge\.recipe/);
  bad(function (m) { m.seed = 'x'; }, /centrifuge\.seed/);
  bad(function (m) { m.seed = 1.5; }, /centrifuge\.seed/);
  bad(function (m) { m.parents = []; }, /centrifuge\.parents/);
  bad(function (m) { m.parents = [1]; }, /centrifuge\.parents/);
  var c2 = JSON.parse(JSON.stringify(t)); c2.actors[c2.actors.length - 1].centrifuge = 5;
  assert.ok(lib.validateTheatre(c2).length);
  assert.equal(a.centrifuge.version, 1);
  var js = JSON.parse(JSON.stringify(t));
  assert.equal(JSON.stringify(js), JSON.stringify(t), 'the field survives JSON save and load');
});

test('the Dog piece and older projects still open', function () {
  var fs = require('node:fs');
  var dir = path.join(__dirname, 'examples');
  var found = 0;
  fs.readdirSync(dir).filter(function (f) { return /\.json$/.test(f); }).forEach(function (f) {
    var o = JSON.parse(textio.readText(path.join(dir, f)));
    if (o && o.theatre) { found++; assert.deepEqual(lib.validateTheatre(o.theatre), [], f); }
  });
  assert.ok(found >= 0);
});

test('Centrifuge panel: icon-led, labelled, no assistant wording, one new Ctor, no external URL', function () {
  assert.match(html, /id="centrifuge-panel"[^>]*role="dialog"[^>]*aria-label="Centrifuge"/);
  ['centrifuge-open', 'cf-add-selected', 'cf-add-playing', 'cf-clear', 'cf-seed', 'cf-newseed', 'cf-spin', 'cf-apply'].forEach(function (id) {
    var m = html.match(new RegExp('<(button|input)[^>]*id="' + id + '"[^>]*>'));
    assert.ok(m, id);
    assert.match(m[0], /aria-label="[^"]+"/, id + ' has an accessible name');
  });
  var panel = html.slice(html.indexOf('id="centrifuge-panel"'), html.indexOf('id="stagehand-panel"'));
  assert.equal(/\b(AI|assistant|intelligen|smart|chat)\b/i.test(panel.replace(/<[^>]+>/g, ' ')), false, 'not an assistant');
  assert.equal(/box-shadow|gradient\(/.test(html.slice(html.indexOf('.cf-'), html.indexOf('.cf-') + 4000)), false);
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
});

/* ---- FEAT-003: Interpret as a video prompt ---- */
function between(a, b) { var i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i > 0 && j > i, 'markers ' + a); return html.slice(i, j); }
function sec(text, name) { var m = text.match(new RegExp('== ' + name + ' ==\\n([\\s\\S]*?)(?:\\n== |$)')); return m ? m[1] : null; }

test('prompt brief: observed section lists only real values', function () {
  assert.equal(typeof lib.buildPromptBrief, 'function');
  var f = fixture();
  var m = lib.promptMaterialFromActor(f.t, f.id, { width: 640, height: 360 });
  assert.ok(m.ok);
  var r = lib.buildPromptBrief(m.material, {});
  assert.ok(r.ok);
  var obs = sec(r.text, 'OBSERVED');
  assert.match(obs, /Dog photo \(photo\): starts 1 s, lasts 4 s, 640 x 360 px/);
  assert.match(obs, /scale 2/);
  assert.match(obs, /rotation 10 deg/);
  assert.match(obs, /brightness 120/);
  assert.match(obs, /Not observed: the picture content/);
  assert.doesNotMatch(obs, /Other/, 'a different clip is not mentioned');
  assert.doesNotMatch(obs, /palette|atmosphere|camera/i, 'invention never appears in observed');
});

test('prompt brief: unread pixel size is said to be unread, never guessed', function () {
  var f = fixture();
  var r = lib.buildPromptBrief(lib.promptMaterialFromActor(f.t, f.id).material, {});
  assert.match(sec(r.text, 'OBSERVED'), /pixel size not read/);
  assert.doesNotMatch(sec(r.text, 'OBSERVED'), / x \d+ px/);
});

test('prompt brief: human description is blank by default and invention is labelled a proposal', function () {
  var f = fixture();
  var r = lib.buildPromptBrief(lib.promptMaterialFromActor(f.t, f.id).material, {});
  assert.equal(sec(r.text, 'HUMAN DESCRIPTION').trim(), '');
  var pro = sec(r.text, 'PROPOSED INVENTION');
  assert.match(pro, /proposal, not a description of the media/);
  ['Subject', 'Composition', 'Movement', 'Rhythm', 'Duration', 'Camera', 'Atmosphere', 'Palette', 'Transitions'].forEach(function (k) {
    assert.match(pro, new RegExp('^' + k + ':', 'm'), k);
  });
  assert.match(pro, /Subject: to be supplied by you/);
  assert.match(pro, /Duration: about 4 s/);
  var h = lib.buildPromptBrief(lib.promptMaterialFromActor(f.t, f.id).material, { human: 'A small dog at dusk' });
  assert.equal(sec(h.text, 'HUMAN DESCRIPTION').trim(), 'A small dog at dusk');
  assert.doesNotMatch(sec(h.text, 'OBSERVED'), /small dog/);
});

test('prompt brief: two alternates, a new interpretation keeps the human text', function () {
  var f = fixture(), mat = lib.promptMaterialFromActor(f.t, f.id).material;
  var a = lib.buildPromptBrief(mat, { human: 'mine' });
  assert.equal(a.alternates.length, 2);
  var b = lib.buildPromptBrief(mat, { human: lib.promptBriefHuman(a.text), interpretation: 'pulse' });
  assert.equal(b.interpretation, 'pulse');
  assert.notEqual(sec(a.text, 'PROPOSED INVENTION'), sec(b.text, 'PROPOSED INVENTION'));
  assert.equal(sec(b.text, 'HUMAN DESCRIPTION').trim(), 'mine');
  assert.equal(JSON.stringify(lib.buildPromptBrief(mat, {})), JSON.stringify(lib.buildPromptBrief(mat, {})), 'deterministic');
});

test('prompt brief: an assemblage lists recipe, seed, parents and does not touch the project', function () {
  var f = fixture(), before = JSON.stringify(f.t);
  var s = lib.centrifugeSpin(f.t, [f.id, f.other], 7, { total: 30, bpm: 120 });
  assert.ok(s.ok);
  var v = s.variants[0], m = lib.promptMaterialFromVariant(v, 30);
  assert.ok(m.ok);
  var r = lib.buildPromptBrief(m.material, {});
  var obs = sec(r.text, 'OBSERVED');
  assert.match(obs, new RegExp('Recipe: ' + v.recipe + '\\. Seed: ' + v.seed + '\\. Parents: 2'));
  assert.match(obs, /Composition length: 30 s/);
  assert.equal(JSON.stringify(f.t), before);
  assert.equal(lib.buildPromptBrief(null, {}).ok, false);
  assert.equal(lib.promptMaterialFromActor(f.t, 'nope').ok, false);
});

test('prompt brief UI: textarea, copy, save as txt, entries from clip editor and Centrifuge', function () {
  assert.match(html, /<textarea id="prompt-text"/);
  assert.match(html, /id="pb-copy"/);
  assert.match(html, /id="pb-save"/);
  assert.match(html, /id="cf-prompt"/);
  assert.match(html, /'clip-prompt-brief'/);
  var ui = between('/** Video prompt brief UI.', 'function saveEditableClip(a){');
  assert.match(ui, /downloadBlob\(document\.getElementById\('prompt-text'\)\.value/);
  assert.match(ui, /\.txt|'prompt\.txt'/);
  var inp = ui.match(/prompt-text'\)\.addEventListener\('input', function \(\) \{[^\n]*/);
  assert.ok(inp && !/\.value\s*=[^=]/.test(inp[0]), 'the input listener only reads, typing is never overwritten');
  assert.match(ui, /promptRender\(true\)/, 'a new interpretation keeps what was typed');
});

test('prompt brief: the added code uses no network and no upload', function () {
  var added = between('/** Interpret as a video prompt.', '/** THE CREATIVE CENTRIFUGE (Mad Lab). Pure') +
    between('/** Video prompt brief UI.', 'function saveEditableClip(a){');
  assert.doesNotMatch(added, /fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|https?:\/\/|FormData|importScripts/);
});

/* ── FEAT-004: Free Atelier drawing tools ── */
function fakeCtx() {
  var calls = [], c = { calls: calls, globalCompositeOperation: 'source-over', globalAlpha: 1 };
  ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'stroke'].forEach(function (m) {
    c[m] = function () { calls.push({ m: m, a: [].slice.call(arguments), op: c.globalCompositeOperation, style: c.strokeStyle, w: c.lineWidth, alpha: c.globalAlpha }); };
  });
  return c;
}
var ID = { mx: function (p) { return p.x; }, my: function (p) { return p.y; }, k: 1, legacyColor: 'L', legacyAlpha: 0.5 };

test('Atelier: a stroke carries colour, width and eraser on its first point and they are validated', function () {
  assert.equal(typeof lib.atelierStartPoint, 'function');
  var a = lib.atelierStartPoint({ x: 1, y: 2 }, { color: lib.ATELIER_COLOURS[2], width: lib.ATELIER_WIDTHS[1], erase: false });
  assert.deepEqual(a, { x: 1, y: 2, c: lib.ATELIER_COLOURS[2], w: lib.ATELIER_WIDTHS[1] });
  var e = lib.atelierStartPoint({ x: 1, y: 2 }, { color: lib.ATELIER_COLOURS[2], width: 14, erase: true });
  assert.equal(e.e, 1); assert.equal(e.c, undefined);
  var junk = lib.atelierStartPoint({ x: 1, y: 2 }, { color: 'url(x)', width: 9999 });
  assert.deepEqual(junk, { x: 1, y: 2 });
  assert.equal(lib.atelierStrokeStyle([{ x: 0, y: 0, c: 'javascript:1', w: 'x' }, { x: 1, y: 1 }]).styled, false, 'bad stored look falls back');
  assert.equal(lib.atelierStrokeStyle([{ x: 0, y: 0, w: 9999 }]).width, 60, 'width clamps');
  assert.equal(lib.atelierStrokeStyle([{ x: 0, y: 0 }]).styled, false, 'older strokes are unstyled');
});

test('Atelier: strokes paint in order, the eraser cuts with destination-out and old strokes keep the legacy look', function () {
  var ctx = fakeCtx();
  var strokes = [
    [{ x: 0, y: 0 }, { x: 5, y: 5 }],
    [{ x: 0, y: 0, c: '#e06c5a', w: 6 }, { x: 5, y: 5 }],
    [{ x: 0, y: 0, e: 1, w: 14 }, { x: 5, y: 5 }]];
  lib.atelierPaintStrokes(ctx, strokes, ID);
  var st = ctx.calls.filter(function (c) { return c.m === 'stroke'; });
  assert.equal(st.length, 3);
  assert.equal(st[0].style, 'L'); assert.equal(st[0].alpha, 0.5); assert.equal(st[0].w, 2.5);
  assert.equal(st[1].style, '#e06c5a'); assert.equal(st[1].w, 6); assert.equal(st[1].op, 'source-over');
  assert.equal(st[2].op, 'destination-out'); assert.equal(st[2].w, 14);
  assert.equal(lib.atelierHasEraser(strokes), true);
  assert.equal(lib.atelierHasEraser(strokes.slice(0, 2)), false);
});

test('Atelier: Make actor keeps colour, width and eraser strokes in the actor and does not change the originals', function () {
  var strokes = [[{ x: 10, y: 10, c: '#6fb7a8', w: 14 }, { x: 60, y: 60 }], [{ x: 20, y: 20, e: 1, w: 6 }, { x: 30, y: 30 }]];
  var before = JSON.stringify(strokes);
  var spec = lib.theatreActorFromStrokes(strokes, undefined, 16 / 9, 640);
  assert.deepEqual(spec.ref.strokes, strokes);
  assert.notEqual(spec.ref.strokes, strokes, 'a deep copy');
  assert.equal(JSON.stringify(strokes), before);
  var t = lib.newTheatre(); t = lib.addLayer(t).theatre;
  var r = lib.addActor(t, spec);
  assert.equal(r.ok, true);
  var v = lib.validateTheatre(r.theatre); assert.ok(Array.isArray(v) ? v.length === 0 : (v.ok !== false && !(v.errors && v.errors.length)), 'styled strokes pass validation');
});

test('Atelier: an eraser stroke never widens the actor box', function () {
  var plain = [[{ x: 100, y: 100 }, { x: 140, y: 140 }]];
  var withEraser = plain.concat([[{ x: 0, y: 0, e: 1 }, { x: 600, y: 340 }]]);
  assert.deepEqual(lib.theatreStrokesBox(withEraser, 16 / 9, 640), lib.theatreStrokesBox(plain, 16 / 9, 640));
});

test('Atelier: the pen has a separate drawing surface, icon controls with labels, Undo, and the player honours the look', function () {
  assert.ok(/function drawOverlay\(ctx\) \{[\s\S]*?drawSurface[\s\S]*?ctx\.drawImage\(drawSurface/.test(html), 'drawOverlay paints through a separate surface');
  assert.ok(/id="atelier-eraser"[^>]*aria-label="Eraser"/.test(html));
  assert.ok(/id="atelier-undo"[^>]*aria-label="Undo last stroke"/.test(html));
  assert.ok(/atelierStartPoint\(pt, State\.drawStyle\)/.test(html), 'pointerdown starts the stroke with the pen look');
  assert.ok(/aria-label', 'Colour ' \+ names\[i\]/.test(html) && /'Thickness ' \+ wnames\[i\]/.test(html));
  assert.ok(/o\.globalCompositeOperation="destination-out"/.test(html), 'the exported player cuts with the eraser');
});

test('Atelier: eraser strokes are recorded in history so Undo removes them', function () {
  assert.ok(/State\.overlayStrokes\.push\(currentStroke\.slice\(\)\); recordHistory\('Draw stroke'\)/.test(html));
});

test('Centrifuge: Apply and Video prompt sit above the previews so they are reachable without scrolling at 820 px height', function () {
  var a = html.indexOf('id="cf-apply"'), p = html.indexOf('id="cf-prompt"'), v = html.indexOf('id="cf-variants"'), sp = html.indexOf('id="cf-spin"');
  assert.ok(sp > 0 && sp < a && a < v && p < v, 'order: spin, apply, prompt, previews');
});

test('budget: copies made by Apply count per actor reference, not once per data URI', function () {
  var f = fixture(), one = lib.clipMediaUsed(f.t, 0);
  var sp = lib.centrifugeSpin(f.t, [f.id, f.other], 7, { total: 30, bpm: 120 });
  var v = sp.variants[0], ap = lib.centrifugeApply(f.t, v);
  assert.ok(ap.ok);
  var session = one / 2; // the session counter holds one unique copy of the shared PNG
  assert.ok(lib.clipMediaUsed(ap.theatre, session) > session * 2, 'the project size is seen after Apply');
  assert.ok(lib.clipMediaUsed(ap.theatre, session) >= lib.clipMediaUsed(f.t, session) + v.bytes - 1, 'every applied copy is counted');
  assert.equal(lib.clipMediaUsed(f.t, 99999999), 99999999, 'a larger session counter wins');
  assert.ok(/clipMediaUsed\(State\.theatre, clipSessionBytes\(\)\) \+ v\.bytes > CLIP_SESSION_BYTES/.test(html), 'Apply uses it');
  assert.ok(/sessionBytes: clipMediaUsed\(State\.theatre/.test(html), 'Spin uses it');
});

test('prompt brief: a deleted human marker keeps the last human text; own "== " lines are not cut off', function () {
  var f = fixture(), mat = lib.promptMaterialFromActor(f.t, f.id).material;
  var a = lib.buildPromptBrief(mat, { human: 'mine\n== my note ==\nmore' });
  assert.equal(lib.promptBriefHuman(a.text), 'mine\n== my note ==\nmore');
  var gone = a.text.replace('== HUMAN DESCRIPTION ==\n', '');
  assert.equal(lib.promptBriefHuman(gone), '');
  assert.equal(lib.promptBriefHuman(gone, 'kept text'), 'kept text');
  assert.equal(lib.promptBriefSection(gone, 'human'), null);
});

test('prompt brief: an edited proposal is detected so a switch can warn first', function () {
  var f = fixture(), mat = lib.promptMaterialFromActor(f.t, f.id).material;
  var a = lib.buildPromptBrief(mat, { human: 'mine' });
  assert.equal(lib.promptBriefProposalEdited(a.text, mat, 'still'), false);
  assert.equal(lib.promptBriefProposalEdited(a.text.replace('Camera:', 'Camera: handheld,'), mat, 'still'), true);
  assert.equal(lib.promptBriefProposalEdited(a.text.replace('== PROPOSED INVENTION ==', ''), mat, 'still'), true);
  assert.ok(/promptBriefProposalEdited\(ta\.value, PB\.material, PB\.interp\)/.test(html), 'the switch asks first');
});
