'use strict';
/**
 * test.theatre.cjs - The Theatre data model (actors, free layers, defs) from SECTION 1 of index.html.
 * Each rule has a "before" counterexample (the naive behaviour the model replaces) and the "after" check.
 * Required from test.cjs.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var b = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var T = new Function(html.slice(b, e) + '\nreturn { validateProject: validateProject, validateTheatre: validateTheatre, newTheatre: newTheatre,' +
  ' addLayer: addLayer, renameLayer: renameLayer, setLayerFlag: setLayerFlag, reorderLayer: reorderLayer, addActor: addActor,' +
  ' moveActor: moveActor, resizeActor: resizeActor, moveActorToLayer: moveActorToLayer, duplicateActor: duplicateActor,' +
  ' makeInstance: makeInstance, makeIndependentCopy: makeIndependentCopy, editDef: editDef, editInstance: editInstance,' +
  ' wouldCreateCycle: wouldCreateCycle, insertChildInto: insertChildInto, innerTime: innerTime, resolveActorsAt: resolveActorsAt,' +
  ' migrateTheatre: migrateTheatre, THEATRE_MAX_DEPTH: THEATRE_MAX_DEPTH,' +
  ' removeActor: removeActor, removeLayer: removeLayer, splitActorAt: splitActorAt, makeDefOf: makeDefOf, theatreLaneBlocks: theatreLaneBlocks,' +
  ' backstagePlan: backstagePlan, BACKSTAGE_CONTEXTS: BACKSTAGE_CONTEXTS, switcherContexts: switcherContexts, workspacePlan: workspacePlan, workshopForKind: workshopForKind, placeFloating: placeFloating, theatreActorFromStrokes: theatreActorFromStrokes, actorStageBox: actorStageBox, actorHitTest: actorHitTest };')();

function oldProject() {
  return {
    version: 1, bpm: 96, sceneText: 'WIDE | 6 | A',
    shots: [{ index: 0, type: 'WIDE', duration: 6, text: 'A', start: 0 }],
    keyframes: { v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1 }], v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }] },
    overlayStrokes: [], stepPattern: { kick: [0, 4], rim: [4], hat: [0, 2] },
    trackMutes: { v1: false, v2: false, a1: false, a2: false }
  };
}
function ok(r) { assert.equal(r.ok, true, r.error); return r; }
function photo(over) {
  var s = { name: 'Moon', kind: 'photo', ref: { type: 'media', id: 'm1' }, t0: 1, dur: 4 };
  Object.keys(over || {}).forEach(function (k) { s[k] = over[k]; });
  return s;
}
function withLayer() { return ok(T.addLayer(T.newTheatre(), 'Back')).theatre; }
function withActor() { var t = withLayer(); var r = ok(T.addActor(t, photo())); return { t: r.theatre, id: r.id }; }
function composition(t, name) {
  // a composition def built from a standalone actor of kind composition
  var r = ok(T.addActor(t, { name: name, kind: 'composition', ref: { type: 'composition', id: name }, dur: 8 }));
  var m = ok(T.makeInstance(r.theatre, r.id));
  return { t: m.theatre, defId: m.defId, actorId: r.id };
}

test('theatre (a) editing a def changes every instance; an independent copy changes none', function () {
  var s = withActor();
  var inst = ok(T.makeInstance(s.t, s.id));
  var t = inst.theatre, a2 = inst.id;
  // BEFORE: a naive model that shares one object between "copies" changes both when one is edited.
  var shared = { name: 'Moon' };
  var naiveA = shared, naiveB = shared;
  naiveB.name = 'Sun';
  assert.equal(naiveA.name, 'Sun', 'counterexample: naive shared clone leaks the edit');
  // AFTER: def edit reaches both instances through resolveActorsAt
  t = ok(T.editDef(t, inst.defId, { name: 'Sun' })).theatre;
  var names = T.resolveActorsAt(t, 2).map(function (x) { return x.name; });
  assert.deepEqual(names, ['Sun', 'Sun']);
  // local edit stays local
  t = ok(T.editInstance(t, a2, { x: 0.9 })).theatre;
  assert.equal(t.actors[0].x, 0.5);
  assert.equal(t.actors[1].x, 0.9);
  assert.equal(T.editInstance(t, a2, { name: 'Local' }).ok, false, 'name belongs to the def');
  // independent copy: a2 gets its own def, later def edits no longer reach it
  var c = ok(T.makeIndependentCopy(t, a2));
  assert.notEqual(c.defId, inst.defId);
  t = ok(T.editDef(c.theatre, inst.defId, { name: 'Star' })).theatre;
  names = T.resolveActorsAt(t, 2).map(function (x) { return x.name; });
  assert.deepEqual(names, ['Star', 'Sun copy']);
  t = ok(T.editDef(t, c.defId, { name: 'Comet' })).theatre;
  assert.deepEqual(T.resolveActorsAt(t, 2).map(function (x) { return x.name; }), ['Star', 'Comet']);
  assert.equal(T.makeIndependentCopy(withActor().t, 'actor-1').ok, false, 'a standalone actor has no def to copy');
});

test('theatre (b) cycles, self containment and depth', function () {
  var t = withLayer();
  var A = composition(t, 'A'); t = A.t;
  var B = composition(t, 'B'); t = B.t;
  // BEFORE: without a check a def can be put inside itself (the plain data allows it)
  var raw = JSON.parse(JSON.stringify(t));
  raw.defs[0].children.push({ id: 'c1', name: 'A', kind: 'composition', defId: raw.defs[0].id, t0: 0, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'composition', id: 'A' } });
  assert.ok(T.validateTheatre(raw).length > 0, 'counterexample: the self-containing data exists, only validation stops it');
  // AFTER
  assert.equal(T.insertChildInto(t, A.defId, { name: 'A', kind: 'composition', defId: A.defId, ref: { type: 'composition', id: 'A' } }).ok, false, 'self containment');
  t = ok(T.insertChildInto(t, A.defId, { name: 'B', kind: 'composition', defId: B.defId, ref: { type: 'composition', id: 'B' } })).theatre;
  assert.equal(T.wouldCreateCycle(t, B.defId, A.defId), true);
  var before = JSON.stringify(t);
  var bad = T.insertChildInto(t, B.defId, { name: 'A', kind: 'composition', defId: A.defId, ref: { type: 'composition', id: 'A' } });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /itself/);
  assert.equal(JSON.stringify(t), before, 'state untouched on failure');
  // depth: chain of N defs, N = 4 accepted, 5 rejected
  var chain = withLayer(), ids = [];
  for (var i = 0; i < 5; i++) { var c = composition(chain, 'D' + i); chain = c.t; ids.push(c.defId); }
  for (var k = 0; k < 3; k++) {
    chain = ok(T.insertChildInto(chain, ids[k], { name: 'n', kind: 'composition', defId: ids[k + 1], ref: { type: 'composition', id: 'n' } })).theatre;
  }
  assert.equal(T.THEATRE_MAX_DEPTH, 4);
  assert.deepEqual(T.validateTheatre(chain), [], 'depth 4 is accepted');
  var five = T.insertChildInto(chain, ids[3], { name: 'n', kind: 'composition', defId: ids[4], ref: { type: 'composition', id: 'n' } });
  assert.equal(five.ok, false, 'depth 5 is rejected');
  assert.match(five.error, /deep/);
});

test('theatre (c) an old project without theatre validates and round-trips unchanged', function () {
  var p = oldProject();
  var text = JSON.stringify(p);
  assert.equal(T.validateProject(p).ok, true);
  var m = T.migrateTheatre(p);
  assert.equal(m.migrated, false);
  assert.equal(m.doc, p, 'the same object, not a rewrite');
  assert.equal(JSON.stringify(m.doc), text);
  assert.equal(Object.prototype.hasOwnProperty.call(m.doc, 'theatre'), false);
  // a valid theatre rides along and a version 0 field migrates
  var q = oldProject(); q.theatre = withActor().t;
  assert.equal(T.validateProject(q).ok, true);
  var v0 = oldProject(); v0.theatre = { layers: [{ id: 'l', name: 'L', hidden: false, locked: false }], actors: [] };
  assert.equal(T.validateProject(v0).ok, false, 'before migration a versionless field is refused');
  var mm = T.migrateTheatre(v0);
  assert.equal(mm.migrated, true);
  assert.equal(T.validateProject(mm.doc).ok, true);
  assert.equal(v0.theatre.version, undefined, 'input not mutated');
  assert.equal(T.migrateTheatre({ theatre: { version: 7 } }).ok, false);
});

test('theatre (d) invalid theatre is rejected and state stays untouched', function () {
  var s = withActor();
  var good = JSON.stringify(s.t);
  function broken(fn) { var c = JSON.parse(good); fn(c); return c; }
  var dupe = broken(function (c) { c.actors.push(JSON.parse(JSON.stringify(c.actors[0]))); });
  assert.ok(T.validateTheatre(dupe).some(function (m) { return /repeats/.test(m); }), 'duplicate ids');
  var missing = broken(function (c) { c.actors[0].layerId = 'nope'; });
  assert.ok(T.validateTheatre(missing).some(function (m) { return /missing layer/.test(m); }), 'missing layer');
  var badKind = broken(function (c) { c.actors[0].kind = 'hologram'; });
  assert.ok(T.validateTheatre(badKind).some(function (m) { return /kind/.test(m); }), 'bad type');
  var badLoop = broken(function (c) { c.actors[0].loop = { on: true, innerDur: -1 }; });
  assert.ok(T.validateTheatre(badLoop).length > 0);
  var dangling = broken(function (c) { c.actors[0].defId = 'ghost'; });
  assert.ok(T.validateTheatre(dangling).some(function (m) { return /missing def/.test(m); }));
  [dupe, missing, badKind].forEach(function (d) {
    var p = oldProject(); p.theatre = d;
    assert.equal(T.validateProject(p).ok, false);
  });
  // operations that would produce an invalid theatre fail and leave the input as it was
  var r = T.addActor(s.t, photo({ kind: 'hologram' }));
  assert.equal(r.ok, false);
  assert.equal(T.addActor(s.t, photo({ opacity: 3 })).ok, false);
  assert.equal(T.addActor(s.t, photo({ layerId: 'nope' })).ok, false);
  assert.equal(JSON.stringify(s.t), good);
  // an invalid input theatre is never edited
  assert.equal(T.addLayer(dupe, 'x').ok, false);
});

test('theatre (e) locked layers refuse moves; hidden layers are not resolved', function () {
  var t = withLayer();
  t = ok(T.addLayer(t, 'Front')).theatre;
  var l1 = t.layers[0].id, l2 = t.layers[1].id;
  var a = ok(T.addActor(t, photo({ layerId: l1 })));
  t = a.theatre;
  // BEFORE: a plain field assignment ignores the lock
  var naive = JSON.parse(JSON.stringify(t));
  naive.layers[1].locked = true;
  naive.actors[0].layerId = l2;
  assert.equal(naive.actors[0].layerId, l2, 'counterexample: a raw assignment moves into a locked layer');
  // AFTER
  t = ok(T.setLayerFlag(t, l2, 'locked', true)).theatre;
  var moved = T.moveActorToLayer(t, a.id, l2);
  assert.equal(moved.ok, false);
  assert.match(moved.error, /locked/);
  assert.equal(t.actors[0].layerId, l1);
  assert.equal(T.addActor(t, photo({ layerId: l2 })).ok, false);
  t = ok(T.setLayerFlag(t, l2, 'locked', false)).theatre;
  t = ok(T.moveActorToLayer(t, a.id, l2)).theatre;
  assert.equal(t.actors[0].layerId, l2);
  // hidden
  assert.equal(T.resolveActorsAt(t, 2).length, 1);
  t = ok(T.setLayerFlag(t, l2, 'hidden', true)).theatre;
  assert.equal(T.resolveActorsAt(t, 2).length, 0);
  assert.equal(T.setLayerFlag(t, l2, 'visible', true).ok, false);
});

test('theatre (f) innerTime loops a 10 s actor over a 3 s content', function () {
  var a = { t0: 2, dur: 10, loop: { on: true, innerDur: 3 } };
  assert.equal(T.innerTime(a, 2), 0);
  assert.equal(T.innerTime(a, 4), 2);
  assert.equal(T.innerTime(a, 5), 0);
  assert.equal(T.innerTime(a, 9), 1);
  assert.equal(T.innerTime(a, 12), 1);
  assert.equal(T.innerTime(a, 12.5), null);
  assert.equal(T.innerTime(a, 1), null);
  // BEFORE: without the loop the time runs on past the content length
  assert.equal(T.innerTime({ t0: 2, dur: 10, loop: null }, 9), 7);
  assert.equal(T.innerTime({ t0: 2, dur: 10, loop: { on: false, innerDur: 3 } }, 9), 7);
});

test('theatre layers, order, move and resize', function () {
  var t = withLayer();
  t = ok(T.addLayer(t, 'Mid')).theatre; t = ok(T.addLayer(t, 'Top')).theatre;
  t = ok(T.reorderLayer(t, t.layers[2].id, 0)).theatre;
  assert.deepEqual(t.layers.map(function (l) { return l.name; }), ['Top', 'Back', 'Mid']);
  assert.equal(T.reorderLayer(t, 'nope', 0).ok, false);
  assert.equal(T.reorderLayer(t, t.layers[0].id, 9).ok, false);
  t = ok(T.renameLayer(t, t.layers[0].id, 'Sky')).theatre;
  assert.equal(t.layers[0].name, 'Sky');
  var a = ok(T.addActor(t, photo({ layerId: t.layers[0].id }))); t = a.theatre;
  var b = ok(T.addActor(t, photo({ layerId: t.layers[2].id, name: 'Up' }))); t = b.theatre;
  assert.deepEqual(T.resolveActorsAt(t, 2).map(function (x) { return x.name; }), ['Moon', 'Up'], 'bottom layer first');
  var act = t.actors[0];
  assert.equal(T.moveActor(act, 100, 10).t0, 6);
  assert.equal(T.moveActor(act, -100, 10).t0, 0);
  assert.equal(T.resizeActor(act, 99, 10).dur, 9);
  assert.equal(T.resizeActor(act, 0, 10).dur, 0.05);
  assert.equal(act.t0, 1, 'actor untouched');
  var d = ok(T.duplicateActor(t, a.id)); assert.equal(d.theatre.actors.length, 3);
  assert.equal(new Set(d.theatre.actors.map(function (x) { return x.id; })).size, 3);
});


/* ── FEAT-002: Theatre UI, static checks and the pure helpers behind it. Nothing here ran in a browser. ── */
function uiLayer() {
  var t = T.addLayer(T.newTheatre(), 'Front').theatre;
  var a = T.addActor(t, { name: 'Moon', kind: 'photo', ref: { type: 'photo', id: 'moon' }, t0: 1, dur: 4 });
  return { t: a.theatre, id: a.id, layerId: t.layers[0].id };
}

test('ui: one #quick-edit window, Stop sound in the compact bar before the workspace, nothing open by default', function () {
  assert.equal((html.match(/id="quick-edit"/g) || []).length, 1, 'single #quick-edit element');
  assert.ok(/<div id="quick-edit" class="floating" role="dialog"[^>]*aria-modal="false"/.test(html), 'a non-modal dialog');
  var bar = html.slice(html.indexOf('<header id="topbar"'), html.indexOf('<div id="shell">'));
  assert.ok(/id="btn-seam-stop"[^>]*>[\s\S]*?<span class="sr">Stop sound<\/span>/.test(bar), 'Stop sound button is in the top bar (an icon, with its words for screen readers)');
  // Round 7: the Backstage dropdown, the Library toggle and the Inspector toggle are gone from the bar. The bar now holds
  // Round 8: one row of icons: undo, redo, play, timecode, Stop sound, save, More and full screen. The workshops live on the rail.
  ['btn-play', 'btn-undo', 'btn-redo', 'time-readout', 'btn-save-quick', 'btn-fullscreen', 'project-menu', 'btn-more'].forEach(function (id) { assert.ok(bar.indexOf('id="' + id + '"') !== -1, id + ' in the compact bar'); });
  ['backstage-menu', 'btn-toggle-library', 'btn-toggle-inspector'].forEach(function (id) { assert.equal(html.indexOf('id="' + id + '"'), -1, id + ' is removed'); });
  assert.ok(/id="btn-preview"/.test(html) && /id="btn-open-inspector"/.test(html), 'Preview and the Inspector are reachable from More');
  assert.ok(/<div id="app"[^>]*data-ctx="PALCO"[^>]*data-ws="stage"/.test(html), 'the stage workspace is the start');
  ['quick-edit', 'project-items', 'inspector'].forEach(function (id) {
    assert.ok(new RegExp('id="' + id + '"[^>]*class="floating"[^>]*hidden|id="' + id + '" class="floating"[^>]*hidden').test(html), id + ' is a floating window, closed at start');
  });
  ['data-close="more"', 'data-close="insp"'].forEach(function (c) { assert.ok(html.indexOf(c) !== -1, 'a Close button for ' + c); });
  assert.equal(/<details[^>]*id="(?:project-menu|backstage-menu)"/.test(html), false, 'no dropdown menus built on <details>');
});

test('ui: no external URLs, one Ctor, orientation and safe-area rules, reduced motion', function () {
  assert.equal(/(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html), false);
  assert.equal(/url\(\s*["']?https?:/i.test(html), false);
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  // Round 7: portrait is handled together with narrow widths ((max-width: 900px), (orientation: portrait)), which is also when
  // placeFloating makes a bottom sheet. Landscape keeps a reduced-height rule for browser bars.
  assert.ok(/@media \(max-width: 900px\), \(orientation: portrait\)/.test(css) && /@media \(orientation: landscape\) and \(max-height: 760px\)/.test(css));
  assert.ok(/env\(safe-area-inset-top/.test(css) && /env\(safe-area-inset-left/.test(css));
  assert.ok(/prefers-reduced-motion: reduce/.test(css));
  assert.equal(/box-shadow|gradient\(/.test(css), false);
});

test('ui: preview has a visible Exit, Create has Return to the stage, neither starts audio', function () {
  assert.ok(/id="preview-exit"/.test(html) && /id="btn-create-return"[^>]*>Return to the stage</.test(html));
  var src = html.slice(html.indexOf('function requestFs'), html.indexOf('function enterCreateFull'));
  assert.equal(/audioCtx|AudioContext|resume\(|Clock\.play|play\(/.test(src), false, 'preview never starts audio or playback');
  assert.ok(/requestFullscreen/.test(src) && /catch/.test(src), 'Fullscreen API with a CSS fallback');
});

test('backstage: six context ids stay valid, the switcher shows four, each a view over the same project', function () {
  // Round 7 (The Art of Subtraction): the old plan fields lib and pane described the library drawer, which no longer exists.
  // The plan now names the workshop that fills the work area. The id list is unchanged so old calls and documents stay valid.
  assert.deepEqual(Object.keys(T.BACKSTAGE_CONTEXTS), ['PALCO', 'FOTO', 'VIDEO', 'SOM', 'OBJECTOS', 'LIVRE']);
  assert.deepEqual(T.switcherContexts(), ['PALCO', 'FOTO', 'SOM', 'OBJECTOS'], 'LIVRE is not a screen, VIDEO shares the FOTO workshop');
  assert.equal(T.backstagePlan('PALCO').workshop, 'stage');
  assert.equal(T.backstagePlan('FOTO').workshop, 'media');
  assert.equal(T.backstagePlan('VIDEO').workshop, 'media', 'FOTO and VIDEO have identical capabilities, one workshop');
  assert.equal(T.backstagePlan('SOM').workshop, 'sound');
  assert.equal(T.backstagePlan('OBJECTOS').tool, 'draw');
  assert.equal(T.backstagePlan('LIVRE').workshop, 'stage', 'an old LIVRE id opens the stage, never an empty screen');
  assert.equal(T.backstagePlan('constructor'), null, 'prototype names are not contexts');
  assert.equal(T.backstagePlan('nope'), null);
});

test('workspace plan: exactly one workshop at a time, stage-hosting rules, deep-edit mapping', function () {
  var p = T.workspacePlan('PALCO', 'stage');
  assert.deepEqual([p.stage, p.timeline, p.region, p.back], [true, true, null, false]);
  var s = T.workspacePlan('SOM', 'stage');
  assert.deepEqual([s.stage, s.timeline, s.region, s.back], [false, false, 'sound', true]);
  var o = T.workspacePlan('OBJECTOS', 'stage');
  assert.deepEqual([o.stage, o.timeline, o.region], [true, false, 'objects'], 'drawing needs the stage');
  assert.equal(T.workspacePlan('OBJECTOS', 'create').stage, false);
  assert.equal(T.workspacePlan('SOM', 'create').fullscreen, true);
  assert.equal(T.workspacePlan('PALCO', 'create').fullscreen, false, 'the stage workshop has no create view');
  assert.equal(T.workspacePlan('LIVRE', 'stage').region, null);
  assert.equal(T.workspacePlan('nope', 'stage'), null);
  Object.keys(T.BACKSTAGE_CONTEXTS).forEach(function (c) {
    var w = T.workspacePlan(c, 'stage');
    assert.equal([w.stage && w.timeline, w.region].filter(Boolean).length <= 1 || w.region === 'objects', true, c + ' shows one workshop');
  });
  assert.equal(T.workshopForKind('photo'), 'FOTO');
  assert.equal(T.workshopForKind('video'), 'VIDEO');
  assert.equal(T.workshopForKind('instrument'), 'SOM');
  assert.equal(T.workshopForKind('seam'), 'SOM');
  assert.equal(T.workshopForKind('drawing'), 'OBJECTOS');
  assert.equal(T.workshopForKind('text'), null, 'no workshop with real tools for text');
  assert.equal(T.workshopForKind('composition'), null);
  assert.equal(T.workshopForKind('constructor'), null);
  Object.keys({ photo: 1, video: 1, sound: 1, instrument: 1, seam: 1, drawing: 1 }).forEach(function (k) {
    assert.ok(T.backstagePlan(T.workshopForKind(k)), k + ' maps to a real context');
  });
});

test('placeFloating: always fully inside the viewport, sheet or popover, tiny and oversized windows', function () {
  var vps = [[820, 1180], [1024, 1366], [1180, 820], [1366, 1024], [1180, 700], [900, 600], [901, 600], [320, 480], [100, 100], [40, 30]];
  var sizes = [[300, 200], [300, 2000], [3000, 200], [3000, 3000], [0, 0], [360, 560]];
  var anchors = [null, { left: 0, top: 0, right: 10, bottom: 10 }, { left: 100, top: 300, right: 160, bottom: 340 },
    { left: 1100, top: 780, right: 1170, bottom: 815 }, { left: -50, top: -50, right: 5000, bottom: 5000 }, { left: 500, top: 10, right: 520, bottom: 30 }];
  var margins = [8, { top: 4, right: 12, bottom: 20, left: 6 }, 0, undefined];
  var n = 0;
  vps.forEach(function (v) { sizes.forEach(function (sz) { anchors.forEach(function (an) { margins.forEach(function (mg) {
    var r = T.placeFloating(an, { width: sz[0], height: sz[1] }, { width: v[0], height: v[1] }, mg);
    var m = typeof mg === 'number' ? { top: mg, right: mg, bottom: mg, left: mg } : mg ? mg : { top: 8, right: 8, bottom: 8, left: 8 };
    var tag = JSON.stringify([an, sz, v, mg, r]);
    var h = Math.min(sz[1], r.maxHeight);
    var availW = Math.max(0, v[0] - m.left - m.right), availH = Math.max(0, v[1] - m.top - m.bottom);
    assert.ok(r.left >= m.left - 1e-9 && r.top >= m.top - 1e-9, 'top-left inside ' + tag);
    assert.ok(r.left + r.width <= v[0] - m.right + 1e-9 || r.width === 0, 'right edge inside ' + tag);
    assert.ok(r.top + h <= v[1] - m.bottom + 1e-9, 'bottom edge inside ' + tag);
    assert.ok(r.width <= availW + 1e-9 && r.maxHeight <= availH + 1e-9, 'never larger than the usable area ' + tag);
    // Round 7 (FEAT-002, B2): narrow or portrait is always a sheet; a landscape popover that fits nowhere beside the anchor
    // also becomes the sheet (placement 'sheet') instead of the old clamp that could cover the anchor.
    var narrow = v[0] <= 900 || v[1] > v[0];
    if (narrow) assert.equal(r.sheet, true, 'sheet when narrow or portrait ' + tag);
    // Round 7 E3: a sheet is 'sheet' or, when the anchor lies under the bottom sheet, 'sheet-top' (over the stage, ending above the anchor).
    assert.equal(r.sheet, r.placement === 'sheet' || r.placement === 'sheet-top', 'sheet and placement agree ' + tag);
    if (!r.sheet && an && an.right > an.left && an.bottom > an.top) {
      var h2 = Math.min(sz[1], availH);
      var overlap = r.left < an.right && r.left + r.width > an.left && r.top < an.bottom && r.top + h2 > an.top;
      assert.equal(overlap, false, 'a popover never covers the anchor ' + tag);
    }
    assert.ok(Number.isFinite(r.left) && Number.isFinite(r.top) && Number.isFinite(r.maxHeight) && Number.isFinite(r.width), tag);
    n++;
  }); }); }); });
  assert.ok(n > 1000);
});

test('placeFloating: placement choices and bad input', function () {
  var vp = { width: 1180, height: 820 };
  // Round 7 (FEAT-002, B2): the order is right, left, below, above (it was below, above, right, left, which put the window
  // under a selected actor and over the timeline). Each case below pins one step of the order.
  assert.equal(T.placeFloating({ left: 100, top: 100, right: 160, bottom: 140 }, { width: 300, height: 200 }, vp, 8).placement, 'right');
  var l = T.placeFloating({ left: 1000, top: 100, right: 1160, bottom: 140 }, { width: 300, height: 200 }, vp, 8);
  assert.equal(l.placement, 'left', 'no room on the right: the left side'); assert.ok(l.left + l.width <= 1000);
  var below = T.placeFloating({ left: 300, top: 60, right: 880, bottom: 140 }, { width: 300, height: 200 }, vp, 8);
  assert.equal(below.placement, 'below', 'no room at either side: below'); assert.ok(below.top >= 140);
  var above = T.placeFloating({ left: 8, top: 700, right: 1172, bottom: 740 }, { width: 300, height: 400 }, vp, 8);
  assert.equal(above.placement, 'above', 'no room at the sides or below: above'); assert.ok(above.top + 400 <= 700);
  var side = T.placeFloating({ left: 100, top: 100, right: 160, bottom: 740 }, { width: 300, height: 500 }, vp, 8);
  assert.equal(side.placement, 'right', 'tall anchor: beside it');
  assert.ok(side.left >= 160);
  var fits = T.placeFloating({ left: 8, top: 8, right: 1172, bottom: 812 }, { width: 300, height: 200 }, vp, 8);
  assert.equal(fits.placement, 'sheet', 'an anchor that fills the screen leaves nowhere: the bottom sheet');
  assert.equal(fits.sheet, true);
  // the timeline (avoid rect) is not covered: the window is lifted above it instead of sitting over it
  var tl = { left: 8, top: 520, right: 1172, bottom: 812 };
  var lifted = T.placeFloating({ left: 557, top: 300, right: 700, bottom: 480 }, { width: 360, height: 340 }, { width: 1180, height: 700 }, 8, [tl]);
  assert.equal(lifted.sheet, false);
  assert.ok(lifted.top + 340 <= 520 || lifted.left >= 1172 || lifted.left + lifted.width <= 8, 'does not cover the timeline');
  assert.ok(lifted.left >= 700 || lifted.left + lifted.width <= 557, 'does not cover the actor');
  var covered = T.placeFloating({ left: 8, top: 8, right: 1172, bottom: 300 }, { width: 360, height: 500 }, { width: 1180, height: 700 }, 8, [{ left: 8, top: 300, right: 1172, bottom: 692 }]);
  assert.equal(covered.placement, 'sheet', 'when avoiding both leaves no place: the sheet');
  // Round 7 review v2: the portrait top sheet (a block in a lower lane lies under the bottom sheet) ends above the stage tool strip too
  var strip = { left: 8, top: 520, right: 812, bottom: 560 }, tlp = { left: 8, top: 566, right: 812, bottom: 1052 };
  var topSheet = T.placeFloating({ left: 300, top: 900, right: 420, bottom: 916 }, { width: 360, height: 800 }, { width: 820, height: 1060 }, 8, [tlp, strip]);
  assert.equal(topSheet.placement, 'sheet-top');
  assert.ok(topSheet.top + topSheet.maxHeight <= 520, 'the top sheet does not cover the stage tool strip');
  var upper = T.placeFloating({ left: 300, top: 600, right: 420, bottom: 616 }, { width: 360, height: 800 }, { width: 820, height: 1060 }, 8, [tlp, strip]);
  assert.ok(upper.top + upper.maxHeight <= 520 || upper.top >= 560, 'an upper-lane block: the strip is not covered either');
  assert.equal(T.placeFloating(null, { width: 300, height: 200 }, vp, 8).placement, 'corner');
  var sheet = T.placeFloating(null, { width: 300, height: 2000 }, { width: 820, height: 1180 }, 8);
  assert.equal(sheet.sheet, true);
  assert.equal(sheet.width, 804, 'a sheet is full width');
  assert.ok(sheet.maxHeight <= Math.floor(1180 * 0.56), 'a sheet is at most 56 percent of the height, the rest scrolls inside');
  var bad = T.placeFloating({ left: NaN, top: 'x', right: 1, bottom: 2 }, { width: NaN, height: -5 }, { width: 'a', height: Infinity }, NaN);
  ['left', 'top', 'width', 'maxHeight'].forEach(function (k) { assert.ok(Number.isFinite(bad[k]), k); });
});

test('ops: removeActor, removeLayer, splitActorAt, makeDefOf validate before mutate', function () {
  var w = uiLayer();
  var before = JSON.stringify(w.t);
  var s = T.splitActorAt(w.t, w.id, 3);
  assert.ok(s.ok);
  assert.equal(s.theatre.actors.length, 2);
  var first = s.theatre.actors[0], second = s.theatre.actors[1];
  assert.equal(first.t0 + first.dur, second.t0, 'the halves meet');
  assert.equal(second.t0 + second.dur, 5, 'the end is unchanged');
  assert.equal(T.splitActorAt(w.t, w.id, 1).ok, false, 'a cut at the start is refused');
  assert.equal(T.splitActorAt(w.t, w.id, 9).ok, false, 'a cut outside is refused');
  assert.equal(JSON.stringify(w.t), before, 'inputs never change');
  var rl = T.removeLayer(w.t, w.layerId);
  assert.equal(rl.ok, false, 'a layer with actors stays');
  assert.ok(/still holds 1 actor/.test(rl.error));
  var ra = T.removeActor(w.t, w.id);
  assert.ok(ra.ok && ra.theatre.actors.length === 0);
  assert.ok(T.removeLayer(ra.theatre, w.layerId).ok);
  var locked = T.setLayerFlag(w.t, w.layerId, 'locked', true).theatre;
  assert.equal(T.removeActor(locked, w.id).ok, false, 'a locked layer refuses delete');
  assert.equal(T.splitActorAt(locked, w.id, 3).ok, false, 'a locked layer refuses split');
  var d = T.makeDefOf(w.t, w.id);
  assert.ok(d.ok && d.theatre.actors.length === 1 && d.theatre.defs.length === 1 && d.theatre.actors[0].defId === d.defId);
  assert.equal(T.makeDefOf(d.theatre, w.id).defId, d.defId, 'asking again makes no second def');
  assert.equal(T.makeDefOf(d.theatre, w.id).theatre.defs.length, 1);
});

test('ops: theatreLaneBlocks gives one lane per layer when expanded and one shared lane when compact', function () {
  var w = uiLayer();
  var t = T.addLayer(w.t, 'Back').theatre;
  var ex = T.theatreLaneBlocks(t, true), co = T.theatreLaneBlocks(t, false);
  assert.equal(ex.lanes.length, 2);
  assert.equal(ex.lanes[0].layerId, t.layers[1].id, 'the top layer is the first lane');
  assert.equal(co.lanes.length, 1);
  assert.equal(co.blocks.length, 1);
  // Round 7 follow-up: rows counts the sub-rows overlapping actors need on the lane, not the number of layers (one actor: one row).
  // The overlap rules are proven in test.workspaces.cjs.
  assert.equal(co.blocks[0].rows, 1);
  assert.equal(co.blocks[0].row, 0);
  assert.deepEqual(T.theatreLaneBlocks(null, true), { lanes: [], blocks: [] });
});

test('ops: a drawing actor carries a copy of the strokes, validated when present', function () {
  var strokes = [[{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }]];
  var spec = T.theatreActorFromStrokes(strokes);
  strokes[0][0].x = 0.9;
  assert.equal(spec.ref.strokes[0][0].x, 0.1, 'a deep copy, the overlay can keep changing');
  var t = T.addLayer(T.newTheatre()).theatre;
  var ok = T.addActor(t, spec);
  assert.ok(ok.ok);
  var bad = T.theatreActorFromStrokes([[{ x: 'a', y: 1 }]]);
  var r = T.addActor(t, bad);
  assert.equal(r.ok, false);
  assert.ok(/strokes/.test(r.error));
  var noStrokes = T.addActor(t, { name: 'p', kind: 'photo', ref: { type: 'photo', id: 'x' } });
  assert.ok(noStrokes.ok, 'strokes stay optional');
});

test('stage hit test: topmost first, hidden and locked layers skipped, loops, rotation', function () {
  var t = T.newTheatre();
  t = T.addLayer(t).theatre; t = T.addLayer(t).theatre;           // layer-1 bottom, layer-2 top
  var L = t.layers.map(function (l) { return l.id; });
  var low = T.addActor(t, { name: 'Low', kind: 'text', layerId: L[0], ref: { type: 'text', id: 'text' } }); t = low.theatre;
  var high = T.addActor(t, { name: 'High', kind: 'text', layerId: L[1], ref: { type: 'text', id: 'text' } }); t = high.theatre;
  // overlapping at the centre: the top layer wins
  assert.equal(T.actorHitTest(t, 0.5, 0.5, 1).id, high.id);
  // BEFORE (naive: pick the first actor in the list, ignoring layer order and flags) would return Low
  assert.equal(t.actors[0].id, low.id, 'counterexample: list order would pick the bottom actor');
  // hidden top layer: the actor is not hit, the one below is
  var hid = T.setLayerFlag(t, L[1], 'hidden', true).theatre;
  assert.equal(T.actorHitTest(hid, 0.5, 0.5, 1).id, low.id, 'hidden layer actor is not hit');
  // locked top layer: skipped as well
  var lk = T.setLayerFlag(t, L[1], 'locked', true).theatre;
  assert.equal(T.actorHitTest(lk, 0.5, 0.5, 1).id, low.id, 'locked layer actor is not hit');
  // outside the window and outside the box
  assert.equal(T.actorHitTest(t, 0.5, 0.5, 9), null);
  assert.equal(T.actorHitTest(t, 0.95, 0.05, 1), null);
  assert.equal(T.actorHitTest(t, NaN, 0.5, 1), null);
});

test('stage box: scale, rotation and loop inner time', function () {
  var t = T.newTheatre(); t = T.addLayer(t).theatre;
  var a = T.addActor(t, { name: 'Loop', kind: 'drawing', dur: 10, x: 0.25, y: 0.5, scale: 2, rot: 90, loop: { on: true, innerDur: 3 }, ref: { type: 'drawing', id: 'strokes' } }); t = a.theatre;
  var act = t.actors[0];
  var b = T.actorStageBox(act, 7, 16 / 9);
  assert.equal(b.inner, 1, 'looping 3 s content at its 7th second shows time 1');
  assert.ok(Math.abs(b.h - 0.6) < 1e-9 && Math.abs(b.w - 0.6 * 9 / 16) < 1e-9);
  assert.equal(T.actorStageBox(act, 10, 16 / 9), null, 'end of the window is exclusive');
  // rot 90: a tall hit area is the same square, so a point just inside on the rotated axis hits
  assert.equal(T.actorHitTest(t, 0.25, 0.5 + 0.29, 7).id, a.id);
  assert.equal(T.actorHitTest(t, 0.25, 0.5 + 0.31, 7), null);
  // after a loop restart the actor is still hit (inner time does not move the box)
  assert.equal(T.actorHitTest(t, 0.25, 0.5, 6.5).id, a.id);
});

// ---- Review 2026-12-03-230000 fixes ----

test('review: Stop sound stays reachable in Preview and Create full screen', function () {
  // BEFORE: the only Stop sound button lived in #topbar, which both views hide.
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.ok(/#app\[data-view="preview"\] #topbar[^{]*\{ display: none/.test(css), 'counterexample: preview hides the top bar');
  assert.ok(/#app\[data-view="create"\] #topbar[^{]*\{ visibility: hidden/.test(css), 'counterexample: create hides the top bar');
  // AFTER: a separate fixed button outside #app, shown in both views, wired to the same handler.
  assert.ok(/<button type="button" id="fs-stop"[^>]*>Stop sound</.test(html));
  // Round 7 (FEAT-002): the three Stop sound buttons now share one handler, soundToggle (Stop sound, then Sound on).
  assert.ok(html.indexOf('id="fs-stop"') < html.indexOf('<div id="app"'), 'outside #app so the view CSS cannot hide it');
  assert.equal(/#app\[data-view="(preview|create)"\][^{]*#fs-stop/.test(css), false, 'no view rule hides it');
  assert.ok(/fs\.hidden = \(v === 'stage'\)/.test(html), 'visible whenever the view is not the stage');
  assert.ok(/getElementById\('fs-stop'\)\.addEventListener\('click', soundToggle\)/.test(html), 'cuts all sound like the bar button (was: Seam voices only)');
  assert.ok(/id="preview-exit"/.test(html), 'Exit remains');
});

test('review: independent copy syncs the actor name (before/after)', function () {
  var s = withActor();
  var inst = ok(T.makeInstance(s.t, s.id));
  var r = ok(T.makeIndependentCopy(inst.theatre, inst.id));
  var a = r.theatre.actors.filter(function (x) { return x.id === inst.id; })[0];
  var def = r.theatre.defs.filter(function (d) { return d.id === r.defId; })[0];
  // BEFORE: a.name stayed 'Moon' while the def (and the stage) said 'Moon copy'.
  assert.equal('Moon' === def.name, false, 'counterexample: old actor name differs from the copy def name');
  assert.equal(a.name, def.name);
});

test('review: quick edit has one "independent copy" choice and honest Loop and Volume labels', function () {
  var src = html.slice(html.indexOf('function buildQuickEdit'), html.indexOf('function buildQuickEdit') + 9000);
  assert.equal((src.match(/qeAction\(box, 'Make independent copy'/g) || []).length, 1);
  assert.equal(/Edit this instance only/.test(src), false);
  // Round 7 (FEAT-002): the "(stored, not played yet)" labels are gone because the inert controls are gone. Sound actors have a
  // real Volume and Loop now (played by the engine) and no other kind offers them: see actorControlsFor in test.sound.cjs.
  assert.equal(/not played yet|stored, /.test(src), false, 'no control labelled as stored-only remains');
  assert.ok(/ctl\.loop/.test(src) && /ctl\.tone/.test(src), 'Loop and tone are gated by actorControlsFor');
});

test('review: stage taps only act in the stage view; invalid undo theatre is reported', function () {
  assert.ok(/function stageActorsActive\(\)[^\n]*theatreView === 'stage'/.test(html));
  var snap = html.slice(html.indexOf('function applySnapshot'), html.indexOf('seamStateChanged();', html.indexOf('function applySnapshot')));
  assert.ok(/showError\(/.test(snap));
});

// ---- Round 7 review fixes (static checks; the layout itself is measured in the browser harness) ----

var cssAll = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

test('review r7: Preview asks the whole document for full screen, so the fixed Exit and Stop sound stay above the stage', function () {
  // BEFORE: requestFullscreen on #stage-box put the stage in the browser top layer, which covers every z-index of its siblings.
  var src = html.slice(html.indexOf('function enterPreview'), html.indexOf('function leavePreview'));
  assert.equal(/requestFs\(document\.getElementById\('stage-box'\)\)/.test(src), false, 'counterexample: stage-box in the top layer');
  assert.ok(/requestFs\(document\.documentElement\)/.test(src));
  // the buttons are outside #app and above the fixed stage overlay (200)
  var z = function (id) { return Number((new RegExp('#' + id + ' \\{[^}]*z-index: (\\d+)')).exec(cssAll)[1]); };
  assert.ok(z('preview-exit') > 200 && z('fs-stop') > 200);
  assert.ok(html.indexOf('id="preview-exit"') < html.indexOf('<div id="app"') && html.indexOf('id="fs-stop"') < html.indexOf('<div id="app"'));
});

test('review r7: the script references no element id that the page does not have', function () {
  var ids = {};
  html.replace(/\bid="([^"]+)"/g, function (m, id) { ids[id] = 1; return m; });
  html.replace(/\.id\s*=\s*'([\w-]+)'/g, function (m, id) { ids[id] = 1; return m; });
  var missing = [];
  html.replace(/getElementById\('([^']+)'\)/g, function (m, id) { if (!ids[id]) missing.push(id); return m; });
  assert.deepEqual(missing, []);
  assert.equal(/function setPanel|applyShellDefaults/.test(html), false, 'the old shell code is gone');
});

test('review r7: portrait sizes the stage wrap to the 16:9 canvas and gives the rest to the timeline', function () {
  var m = /@media \(orientation: portrait\) \{([^]*?)\n\}/.exec(cssAll);
  assert.ok(m, 'a portrait block exists');
  // Round 8: only the 16:9 format is sized to its canvas in portrait; 9:16 and 1:1 letterbox inside the stage area
  assert.ok(/#stage-wrap\[data-format="16:9"\] \{[^}]*aspect-ratio: 16 \/ 9/.test(m[1]) && /#stage-wrap\[data-format="16:9"\] \{[^}]*height: auto/.test(m[1]));
  // Round 8 FEAT-002: the timeline fits its rows (--tl-fit, min 150, max 46dvh) and the stage box takes the rest
  assert.ok(/#timeline-panel[^{]*\{ flex: 0 1 var\(--tl-fit, 150px\)/.test(m[1]) && /#stage-box[^{]*\{ flex: 0 0 auto; justify-content: flex-start/.test(m[1]));
  // the portrait rules come before the preview rules, so Preview still fills the screen
  assert.ok(cssAll.indexOf('@media (orientation: portrait)') < cssAll.indexOf('#app[data-view="preview"] #stage-wrap'));
  assert.ok(/#stage-canvas \{[^}]*aspect-ratio: var\(--stage-ar, 16 \/ 9\)/.test(cssAll), 'the composition frame follows the format (16:9 by default)');
});

test('review r7: the long stage tool hint is not on screen, links use the accent token, workshop cards flow in columns', function () {
  assert.ok(/#stage-tool-status \{[^}]*clip: rect\(0 0 0 0\)/.test(cssAll), 'visually hidden but still a live region');
  assert.ok(/document\.getElementById\('stage-tools'\)\.title = stageToolText/.test(html), 'kept as the title');
  assert.ok(/(^|\n)a, a:visited \{ color: var\(--accent\); \}/.test(cssAll));
  assert.ok(/\.ws-grid \{[^}]*column-width: 260px/.test(cssAll) && /\.ws-wide \{ column-span: all/.test(cssAll));
  assert.equal(/#topbar \.lbl \{ display: none/.test(cssAll), false, 'Play and Pause keep their text label');
});
