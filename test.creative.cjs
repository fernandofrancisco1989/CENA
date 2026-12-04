'use strict';
/**
 * test.creative.cjs - Round 8, The Creative Instrument (FEAT-001): the family mapping of the timeline, the composition
 * format, the icon-only shell and the Stagehand. Pure logic comes from SECTION 1 of index.html; the format round trip and the
 * three-row model run in the permissive fake DOM used by test.atelier.cjs (logic only, no real rendering).
 * Required from test.cjs. Nothing here says anything about how the page looks in a browser.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var b0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b0, e0) + '\nreturn { familyOfKind: familyOfKind, familyLaneId: familyLaneId, theatreFamilyBlocks: theatreFamilyBlocks, FAMILIES: FAMILIES,' +
  ' STAGE_FORMATS: STAGE_FORMATS, isStageFormat: isStageFormat, stageFormatSize: stageFormatSize, validateFormat: validateFormat, validateProject: validateProject,' +
  ' RAIL_TOOLS: RAIL_TOOLS, projectFamilyCounts: projectFamilyCounts, newTheatre: newTheatre, addLayer: addLayer, addActor: addActor, setLayerFlag: setLayerFlag, THEATRE_KINDS: THEATRE_KINDS,' +
  ' avContainerInfo: avContainerInfo, avExportSupport: avExportSupport, avExportButtonText: avExportButtonText, createAvExporter: createAvExporter, theatreOverlaps: theatreOverlaps,' +
  ' theatreTidyPlan: theatreTidyPlan, theatreTidyApply: theatreTidyApply, theatreExplainActor: theatreExplainActor, soundActorEvents: soundActorEvents, soundFades: soundFades,' +
  ' soundWith: soundWith, theatreApply: theatreApply, reorderLayer: reorderLayer };')();
var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));

function ok(r) { assert.equal(r.ok, true, r.error); return r; }

/* ───────── family mapping (pure) ───────── */

test('families: every actor kind and legacy lane maps to one of Image and video, Sound, Objects', function () {
  assert.deepEqual(P.FAMILIES.map(function (f) { return f.name; }), ['Image and video', 'Sound', 'Objects']);
  ['photo', 'video', 'shot', 'take', 'key', 'v1', 'v2', 'media'].forEach(function (k) { assert.equal(P.familyOfKind(k), 'media', k); });
  ['sound', 'instrument', 'seam', 'rhythm', 'seq', 'note', 'notes'].forEach(function (k) { assert.equal(P.familyOfKind(k), 'sound', k); });
  ['drawing', 'text', 'composition', 'whatever'].forEach(function (k) { assert.equal(P.familyOfKind(k), 'objects', k); });
  P.THEATRE_KINDS.forEach(function (k) { assert.ok(['media', 'sound', 'objects'].indexOf(P.familyOfKind(k)) !== -1, 'every theatre kind has a family: ' + k); });
  assert.equal(P.familyLaneId('sound'), 'fam-sound');
  assert.equal(P.familyLaneId('nonsense'), 'fam-objects');
});

function theatreWithAllKinds() {
  var t = ok(P.addLayer(P.newTheatre(), 'Back')).theatre;
  t = ok(P.addLayer(t, 'Front')).theatre;
  var ids = {};
  P.THEATRE_KINDS.forEach(function (k, i) {
    var r = ok(P.addActor(t, { name: k + ' actor', kind: k, ref: { type: k, id: k }, layerId: t.layers[i % 2].id, t0: i, dur: 3 }));
    t = r.theatre; ids[k] = r.id;
  });
  return { t: t, ids: ids };
}

test('families: no actor, layer or legacy block is dropped; each lands in exactly one family row', function () {
  var w = theatreWithAllKinds();
  var snapshot = JSON.stringify(w.t);
  var legacy = [
    { kind: 'shot', id: 0, t0: 0, t1: 5 }, { kind: 'take', id: 'take-1', t0: 2, t1: 6 }, { kind: 'key', id: 'v1@1', t0: 1, t1: 1, track: 'v1', t: 1 },
    { kind: 'drawing', id: 'strokes', t0: 0, t1: 10 }, { kind: 'media', id: 'clipV1', t0: 0, t1: 10 }, { kind: 'seq', id: 'rhythm', t0: 0, t1: 10 },
    { kind: 'note', id: 0, t0: 3, t1: 4, band: 0 }, { kind: 'seam', id: 'perf-1', t0: 4, t1: 8 }
  ];
  var out = P.theatreFamilyBlocks(w.t, legacy);
  assert.equal(JSON.stringify(w.t), snapshot, 'the theatre is not mutated');
  assert.deepEqual(out.lanes.map(function (l) { return l.id; }), ['fam-media', 'fam-sound', 'fam-objects']);
  assert.equal(out.blocks.length, w.t.actors.length + legacy.length, 'every actor and every legacy block has exactly one block');
  w.t.actors.forEach(function (a) { assert.equal(out.blocks.filter(function (x) { return x.kind === 'actor' && x.id === a.id; }).length, 1, a.id); });
  var laneOf = function (k, id) { return out.blocks.filter(function (x) { return x.kind === k && x.id === id; })[0].lane; };
  assert.equal(laneOf('actor', w.ids.photo), 'fam-media');
  assert.equal(laneOf('actor', w.ids.video), 'fam-media');
  assert.equal(laneOf('actor', w.ids.sound), 'fam-sound');
  assert.equal(laneOf('actor', w.ids.instrument), 'fam-sound');
  assert.equal(laneOf('actor', w.ids.seam), 'fam-sound');
  assert.equal(laneOf('actor', w.ids.drawing), 'fam-objects');
  assert.equal(laneOf('actor', w.ids.text), 'fam-objects');
  assert.equal(laneOf('actor', w.ids.composition), 'fam-objects');
  assert.equal(laneOf('shot', 0), 'fam-media'); assert.equal(laneOf('take', 'take-1'), 'fam-media'); assert.equal(laneOf('key', 'v1@1'), 'fam-media');
  assert.equal(laneOf('media', 'clipV1'), 'fam-media');
  assert.equal(laneOf('seq', 'rhythm'), 'fam-sound'); assert.equal(laneOf('note', 0), 'fam-sound'); assert.equal(laneOf('seam', 'perf-1'), 'fam-sound');
  assert.equal(laneOf('drawing', 'strokes'), 'fam-objects');
  // the layer an actor belongs to stays on its block (layers are data, not rows)
  out.blocks.filter(function (x) { return x.kind === 'actor'; }).forEach(function (x) { assert.ok(w.t.layers.some(function (L) { return L.id === x.layerId; })); });
});

test('families: hidden and locked layers keep their actors on the rows; an actor that instances a def follows the def kind', function () {
  var w = theatreWithAllKinds();
  var t = ok(P.setLayerFlag(w.t, w.t.layers[0].id, 'hidden', true)).theatre;
  t = ok(P.setLayerFlag(t, w.t.layers[1].id, 'locked', true)).theatre;
  assert.equal(P.theatreFamilyBlocks(t, []).blocks.length, t.actors.length);
  var withDef = JSON.parse(JSON.stringify(w.t));
  withDef.defs = [{ id: 'def-1', name: 'Tone', kind: 'sound', dur: 2, ref: { type: 'sound', id: 'tone' } }];
  withDef.actors.push({ id: 'actor-inst', defId: 'def-1', layerId: withDef.layers[0].id, t0: 0, dur: 2 });
  var o = P.theatreFamilyBlocks(withDef, []);
  assert.equal(o.blocks.filter(function (x) { return x.id === 'actor-inst'; })[0].lane, 'fam-sound');
  assert.deepEqual(P.theatreFamilyBlocks(null, []).blocks, [], 'no theatre and no legacy blocks gives three empty rows');
  assert.equal(P.theatreFamilyBlocks(null, []).lanes.length, 3);
});

test('families: overlapping blocks get sub-rows so none hides another; a block that starts where another ends shares its row', function () {
  var t = ok(P.addLayer(P.newTheatre(), 'L')).theatre, ids = [];
  [[0, 4], [1, 2], [2, 2], [4, 1]].forEach(function (p) {
    var r = ok(P.addActor(t, { name: 'x', kind: 'photo', ref: { type: 'media', id: 'm' }, t0: p[0], dur: p[1] })); t = r.theatre; ids.push(r.id);
  });
  var out = P.theatreFamilyBlocks(t, []);
  var rowOf = function (id) { return out.blocks.filter(function (x) { return x.id === id; })[0]; };
  assert.equal(rowOf(ids[0]).row, 0);
  assert.equal(rowOf(ids[1]).row, 1, 'overlaps the first: its own sub-row');
  assert.equal(rowOf(ids[2]).row, 2, 'starts at 2 while the second runs to 3 and the first to 4');
  assert.equal(rowOf(ids[3]).row, 0, 'starts when the first ends: shares row 0');
  out.blocks.forEach(function (x) { assert.equal(x.rows, 3, 'every block of the family carries the family row count'); });
  // overlapping blocks never share a row
  out.blocks.forEach(function (p) { out.blocks.forEach(function (q) { if (p !== q && p.row === q.row) assert.ok(p.t1 <= q.t0 + 1e-9 || q.t1 <= p.t0 + 1e-9, 'rows hold no overlap'); }); });
  // a dense phrase of notes shares one row per pitch band instead of needing a sub-row each
  var notes = [];
  for (var i = 0; i < 200; i++) notes.push({ kind: 'note', id: i, t0: i * 0.01, t1: i * 0.01 + 2, band: i % 3 });
  var dense = P.theatreFamilyBlocks(null, notes);
  assert.equal(dense.blocks[0].rows, 3, 'two hundred overlapping notes need three rows, not two hundred');
});

/* ───────── format ───────── */

test('format: three formats, a missing field is 16:9, an invalid one is refused only when present', function () {
  assert.deepEqual(Object.keys(P.STAGE_FORMATS), ['16:9', '9:16', '1:1']);
  assert.deepEqual(P.stageFormatSize('16:9'), { w: 640, h: 360 });
  assert.deepEqual(P.stageFormatSize('9:16'), { w: 360, h: 640 });
  assert.deepEqual(P.stageFormatSize('1:1'), { w: 480, h: 480 });
  assert.deepEqual(P.stageFormatSize(undefined), { w: 640, h: 360 }, 'missing format is 16:9');
  assert.deepEqual(P.stageFormatSize('4:3'), { w: 640, h: 360 }, 'an unknown format falls back to 16:9');
  assert.equal(P.validateProject(dog).ok, true, 'the Dog piece has no format and opens');
  assert.equal('format' in dog, false);
  ['9:16', '1:1', '16:9'].forEach(function (f) { var d = JSON.parse(JSON.stringify(dog)); d.format = f; assert.equal(P.validateProject(d).ok, true, f); });
  ['4:3', '', 169, null, {}, '16:9 '].forEach(function (f) {
    var d = JSON.parse(JSON.stringify(dog)); d.format = f;
    var v = P.validateProject(d);
    assert.equal(v.ok, false, JSON.stringify(f));
    assert.ok(v.errors.some(function (m) { return /"format"/.test(m); }));
  });
  assert.deepEqual(P.projectFamilyCounts(dog).format, '16:9');
  var d2 = JSON.parse(JSON.stringify(dog)); d2.format = '9:16';
  assert.equal(P.projectFamilyCounts(d2).format, '9:16');
});

test('format: the selector sits below the stage with the Composition label, the renderer and the exported player follow the format', function () {
  var foot = html.slice(html.indexOf('<div id="stage-foot">'), html.indexOf('<section id="seam-panel"'));
  assert.ok(html.indexOf('id="stage-wrap"') < html.indexOf('id="stage-foot"'), 'the line under the stage comes after the stage');
  assert.ok(/<span id="comp-label">Composition<\/span>/.test(foot));
  assert.ok(/<select id="format-select"[^>]*aria-label="Format of the composition"[\s\S]*?<option value="16:9">16:9<\/option><option value="9:16">9:16<\/option><option value="1:1">1:1<\/option>/.test(foot));
  assert.ok(foot.indexOf('comp-label') < foot.indexOf('format-select'), 'label at the left, selector at the right');
  assert.ok(/#comp-label \{[^}]*text-transform: uppercase/.test(html), 'a small uppercase muted label');
  var set = script.slice(script.indexOf('function setStageFormat'), script.indexOf('var currentStroke'));
  assert.ok(/W = sz\.w; H = sz\.h/.test(set) && /stageCanvas\.width = W/.test(set) && /stageCanvas\.height = H/.test(set), 'the canvas internal size follows the format');
  assert.ok(/--stage-ar/.test(set), 'the canvas is letterboxed by CSS aspect ratio');
  assert.ok(/doc\.format = State\.format/.test(script) && /State\.format !== '16:9'/.test(script), 'saved only when it is not the default');
  assert.ok(/setStageFormat\(isStageFormat\(obj\.format\) \? obj\.format : '16:9'\)/.test(script), 'open sets the format, a project without one is 16:9');
  assert.ok(/format: State\.format,/.test(script.slice(script.indexOf('function snapshotState'), script.indexOf('function syncHistoryButtons'))), 'the format is part of the undo snapshot');
  assert.ok(/setStageFormat\(isStageFormat\(o\.format\) \? o\.format : '16:9'\)/.test(script.slice(script.indexOf('function applySnapshot'), script.indexOf('function restoreShotsFromSnapshot'))), 'undo and redo restore it');
  assert.ok(/fsz\.w/.test(script) && /stageFormatSize\(exported\.format\)/.test(script), 'the exported player canvas follows the format');
});

/* ───────── fake DOM: the model, the format round trip, the rail ───────── */

var store = {}, listeners = {}, els = {};
function mk(name) {
  var own = { _name: name, style: { setProperty: function () {} }, dataset: {}, children: [], childNodes: [], classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } } };
  var p = new Proxy(function () {}, {
    get: function (t, k) {
      if (k === Symbol.toPrimitive) return function () { return ''; };
      if (k in own) return own[k];
      if (k === 'addEventListener') return function (type, cb) { (listeners[name] = listeners[name] || {})[type] = cb; };
      if (k === 'getContext') return function () { return mk(name + '.ctx'); };
      if (k === 'getBoundingClientRect') return function () { return { left: 0, top: 0, width: 800, height: 300 }; };
      if (k === 'querySelectorAll') return function () { return []; };
      if (k === 'querySelector') return function () { return null; };
      if (k === 'closest') return function () { return null; };
      if (k === 'getAttribute') return function (a) { return own['attr:' + a] === undefined ? null : own['attr:' + a]; };
      if (k === 'setAttribute') return function (a, v) { own['attr:' + a] = v; };
      if (k === 'length') return 0;
      if (k === 'value' || k === 'textContent' || k === 'innerHTML' || k === 'checked' || k === 'hidden' || k === 'disabled' || k === 'open') return own[k] === undefined ? (k === 'value' || k === 'textContent' || k === 'innerHTML' ? '' : false) : own[k];
      if (k === 'then') return undefined;
      return mk(name + '.' + String(k));
    },
    set: function (t, k, v) { own[k] = v; return true; },
    apply: function () { return mk(name + '()'); }
  });
  return p;
}
var doc = mk('document');
doc.getElementById = function (id) { return els[id] || (els[id] = mk('#' + id)); };
doc.createElement = function () { return mk('el'); };
doc.createTextNode = function () { return mk('text'); };
doc.querySelectorAll = function () { return []; };
doc.body = mk('body');
var win = mk('window');
win.devicePixelRatio = 2;
win.matchMedia = function () { return { matches: false, addEventListener: function () {} }; };
win.AudioContext = function () {};
win.addEventListener = function () {};
win.URL = { createObjectURL: function () { return ''; }, revokeObjectURL: function () {} };
var ctx = { document: doc, window: win, navigator: {}, performance: { now: function () { return 0; } }, console: console,
  requestAnimationFrame: function () { return 1; }, cancelAnimationFrame: function () {}, setTimeout: function () { return 1; }, clearTimeout: function () {},
  setInterval: function () { return 1; }, clearInterval: function () {}, URL: win.URL, Blob: function () {}, FileReader: function () {},
  matchMedia: win.matchMedia, ResizeObserver: undefined };
ctx.globalThis = ctx;
var keys = Object.keys(ctx);
var hooked = script.replace(/\}\)\(\); \/\/ end IIFE\s*$/, 'window.__c = { State: State, TL: TL, stageCanvas: stageCanvas, renderTimeline: renderTimeline, Hist: function () { return Hist; }, undo: undo, redo: redo,' +
  ' changeStageFormat: changeStageFormat, setStageFormat: setStageFormat, buildProject: buildProject, applyProject: applyProject, validateProject: validateProject,' +
  ' tlFamilyLayout: tlFamilyLayout, tlHit: tlHit, railAction: railAction, stagehandLines: stagehandLines, openPop: openPop, closePop: closePop, popIsOpen: popIsOpen, anyFloatOpen: anyFloatOpen,' +
  ' closeSurfaces: closeSurfaces, theatreAddTextActor: theatreAddTextActor, formatTimecode: formatTimecode, getW: function () { return W; }, getH: function () { return H; }, getCtx: function () { return theatreCtx; }, syncSoundButtons: syncSoundButtons, stagehandPreviewTidy: stagehandPreviewTidy, stagehandConfirmTidy: stagehandConfirmTidy, stagehandOverlapLines: stagehandOverlapLines,' +
  ' stagehandExplain: stagehandExplain, stopAllSound: stopAllSound, avExporter: avExporter, avSupport: avSupport, setAudioCtx: function (c) { audioCtx = c; }};\n})(); // end IIFE\n');
if (hooked === script) throw new Error('hook failed');
new Function(keys.join(','), hooked).apply(null, keys.map(function (k) { return ctx[k]; }));
var C = win.__c;
function sizeTimeline(h) {
  els['timeline-wrap'] = doc.getElementById('timeline-wrap');
  els['timeline-wrap'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 1100, height: h }; };
  C.TL.fit = true; C.TL.scrollY = 0; C.renderTimeline(0);
}

test('format round trip: selector, canvas size, save, open (also without a format) and undo', function () {
  assert.equal(C.State.format, '16:9');
  assert.equal(C.getW() / C.getH(), 640 / 360);
  assert.equal(C.changeStageFormat('9:16'), true);
  assert.equal(C.State.format, '9:16');
  assert.equal(C.stageCanvas.width, 360); assert.equal(C.stageCanvas.height, 640);
  assert.equal(C.getW(), 360); assert.equal(C.getH(), 640);
  assert.equal(C.Hist().canUndo(), true, 'a format change is one history entry');
  var saved = C.buildProject(null);
  assert.equal(saved.format, '9:16', 'saved');
  assert.equal(C.validateProject(saved).ok, true);
  C.undo();
  assert.equal(C.State.format, '16:9', 'undo');
  assert.equal(C.stageCanvas.width, 640); assert.equal(C.stageCanvas.height, 360);
  assert.equal('format' in C.buildProject(null), false, 'the default is not written');
  C.redo();
  assert.equal(C.State.format, '9:16', 'redo');
  C.changeStageFormat('1:1');
  assert.equal(C.stageCanvas.width, 480); assert.equal(C.stageCanvas.height, 480);
  assert.equal(C.changeStageFormat('4:3'), false, 'an unknown format is refused');
  assert.equal(C.State.format, '1:1', 'and changes nothing');
  // open: a document with a format restores it, a document without one (the Dog piece) is 16:9
  C.applyProject(JSON.parse(JSON.stringify(Object.assign({}, dog, { format: '9:16' }))));
  assert.equal(C.State.format, '9:16', 'open restores the saved format');
  C.applyProject(JSON.parse(JSON.stringify(dog)));
  assert.equal(C.State.format, '16:9', 'a project without a format opens as 16:9');
  assert.equal(C.stageCanvas.width, 640);
  assert.equal(C.Hist().canUndo(), false, 'open resets the history baseline');
});

test('timeline model: only the three family rows, a ruler in seconds and no old lane names in the default view', function () {
  C.applyProject(JSON.parse(JSON.stringify(dog)));
  sizeTimeline(250);
  var m = C.TL.model;
  assert.deepEqual(m.lanes.map(function (l) { return l.id; }), ['fam-media', 'fam-sound', 'fam-objects']);
  var known = { 'fam-media': 1, 'fam-sound': 1, 'fam-objects': 1 };
  m.blocks.forEach(function (b) { assert.ok(known[b.lane], 'every block is on a family row: ' + b.kind + ' ' + b.id); assert.ok(b.row < b.rows); });
  ['shot', 'take', 'key'].forEach(function (k) { assert.ok(m.blocks.some(function (b) { return b.kind === k; }), 'the Dog piece still shows its ' + k + ' blocks (legacy data is kept)'); });
  assert.ok(m.blocks.some(function (b) { return b.kind === 'seq'; }), 'the rhythm is a block on Som');
  assert.ok(m.blocks.some(function (b) { return b.kind === 'drawing'; }), 'the drawing is a block on Objects');
  var names = script.slice(script.indexOf('var TL_LANE_NAMES'), script.indexOf('\n', script.indexOf('var TL_LANE_NAMES')));
  assert.ok(/'Image and video'/.test(names) && /'Sound'/.test(names) && /'Objects'/.test(names));
  ['V1 star', 'V2 ribbon', 'Drawing', 'Rhythm', 'Notes', 'Seam', 'Actors', 'Shots'].forEach(function (old) { assert.equal(names.indexOf("'" + old + "'"), -1, old + ' is not a lane label'); });
  // one ruler in seconds ("0s 5s 10s") and one white playhead with a triangle head; no second timeline control on screen
  var draw = script.slice(script.indexOf('function renderTimeline'), script.indexOf('function tlBlockColor'));
  assert.ok(/\+ 's',/.test(draw), 'ruler labels end in s');
  assert.ok(/TL_COL\.playhead/.test(draw) && /closePath\(\); c\.fill\(\)/.test(draw));
  assert.ok(/playhead: '#FFFFFF'/.test(script));
  assert.ok(/id="seek-range" class="tl-seek sr"/.test(html), 'the seek slider stays for keyboards and screen readers, not on screen');
  assert.equal(/id="tl-expand"|>Lanes</.test(html), false, 'no Lanes text button');
  assert.equal(/>Fit<|>▾ Timeline<|>Nothing selected</.test(html), false, 'no text buttons in the timeline controls');
  // blocks carry no text: flat rounded rectangles
  var blk = script.slice(script.indexOf('function tlDrawBlock'), script.indexOf('function tlDrawSelection'));
  assert.equal(/fillText/.test(blk), false, 'blocks draw no text');
});

test('timeline model: a tap on a block selects it and an overlapping pair stays reachable on its own sub-row', function () {
  C.applyProject(JSON.parse(JSON.stringify(dog)));
  sizeTimeline(260);
  var takes = C.TL.model.blocks.filter(function (b) { return b.kind === 'take'; });
  assert.ok(takes.length >= 2);
  takes.forEach(function (tk) {
    var x = C.TL.labelW + (((tk.t0 + tk.t1) / 2) - C.TL.view.scrollSec) * C.TL.view.pxPerSec;
    var hit = C.tlHit(C.TL.model, x, tk.y + tk.h / 2);
    assert.equal(hit.zone, 'block');
    assert.equal(hit.block.kind === 'take' && hit.block.id, tk.id, 'the block under the pointer is the block drawn there');
  });
});

/* ───────── shell: rail, top bar, Stagehand ───────── */

test('rail: eight icon-only tools, each mapped to a workshop or a tool, the old text switcher and toolbar are gone', function () {
  assert.deepEqual(P.RAIL_TOOLS.map(function (t) { return t.id; }), ['add', 'select', 'image', 'video', 'sound', 'draw', 'text', 'lab']);
  var rail = html.slice(html.indexOf('<nav id="rail"'), html.indexOf('</nav>', html.indexOf('<nav id="rail"')));
  assert.equal((rail.match(/<button /g) || []).length, 8);
  assert.equal(/>[^<\s][^<]*</.test(rail.replace(/<svg[\s\S]*?<\/svg>/g, '')), false, 'no visible text in the rail');
  (rail.match(/<button [^>]*>/g) || []).forEach(function (bt) { assert.ok(/aria-label="[^"]+"/.test(bt) && /title="[^"]+"/.test(bt), 'labelled for assistive technology: ' + bt.slice(0, 40)); });
  var bar = html.slice(html.indexOf('<header id="topbar"'), html.indexOf('<div id="shell">'));
  var barText = bar.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<span class="sr"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<span id="start-state"[\s\S]*?<\/span>/, '').replace(/<div id="project-items"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/, '').replace(/<button type="button" id="btn-pause"[^>]*>Pause<\/button>/, '');
  assert.equal(/>\s*[A-Za-z][^<]*</.test(barText.replace(/<h1 id="wordmark">cena\.<\/h1>/, '').replace(/<span id="time-readout"[^>]*>[^<]*<\/span>/, '').replace(/<span id="breadcrumb-text"><\/span>/, '')), false, 'the top bar shows only the wordmark, the timecode and icons');
  assert.ok(/<h1 id="wordmark">cena\.<\/h1>/.test(bar), 'lowercase bold wordmark');
  assert.ok(/#wordmark \{[^}]*font-weight: 800/.test(html));
  assert.equal(/id="stage-toolbar"|id="ws-switch"/.test(html), false);
  assert.ok(/id="btn-play" class="play-btn"/.test(bar) && /\.play-btn \{[^}]*border-radius: 50%/.test(html), 'a circular play button');
  ['btn-undo', 'btn-redo', 'btn-seam-stop', 'btn-save-quick', 'btn-more', 'btn-fullscreen'].forEach(function (id) { assert.ok(new RegExp('id="' + id + '"[^>]*class="icon-btn').test(bar), id + ' is an icon button'); });
  assert.ok(/id="fs-stop"/.test(html) && html.indexOf('id="fs-stop"') < html.indexOf('id="app"'), 'the full screen Stop sound button is still outside #app');
  assert.ok(/id="btn-seam-stop"[\s\S]*?<span class="sr">Stop sound<\/span>/.test(bar), 'Stop sound stays reachable in the bar');
});

test('palette: graphite and neutrals, no green or gold identity, a sans-serif system stack', function () {
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.equal(/--gold|--sage|--ivory|--on-gold|#E6B85C|#06130E|#0B1F17|#285845|#4CD68A/i.test(css), false);
  assert.equal(/--gold|--sage|--ivory|goldBright|onGold|sageSubtle/.test(script), false, 'the timeline palette is renamed too');
  assert.ok(/--fam-media: #D9846C/.test(css) && /--fam-sound: #CFA03F/.test(css) && /--fam-objects: #8097DA/.test(css));
  assert.ok(/--font-ui: [^;]*system-ui[^;]*sans-serif/.test(css));
  assert.equal(/Georgia|serif;/.test(css.replace(/sans-serif/g, '')), false);
});

test('shell: the rail drives the workshops, the Add and Lab windows and the Stagehand follow the floating window rules', function () {
  C.applyProject(JSON.parse(JSON.stringify(dog)));
  assert.equal(C.railAction('sound'), true);
  assert.equal(C.getCtx(), 'SOM');
  assert.equal(C.railAction('image'), true); assert.equal(C.getCtx(), 'FOTO');
  assert.equal(C.railAction('video'), true); assert.equal(C.getCtx(), 'VIDEO');
  assert.equal(C.railAction('draw'), true); assert.equal(C.getCtx(), 'OBJECTOS');
  assert.equal(C.railAction('select'), true); assert.equal(C.getCtx(), 'PALCO');
  var nActors = C.State.theatre ? C.State.theatre.actors.length : 0;
  assert.equal(C.railAction('text'), true);
  assert.equal(C.State.theatre.actors.length, nActors + 1, 'the text tool adds a text actor at the playhead (one history entry)');
  assert.equal(C.railAction('nonsense'), false);
  C.railAction('add'); assert.equal(C.popIsOpen('add'), true);
  C.railAction('lab'); assert.equal(C.popIsOpen('lab'), true); assert.equal(C.popIsOpen('add'), false, 'one window at a time');
  C.openPop('stagehand'); assert.equal(C.popIsOpen('lab'), false);
  assert.equal(C.anyFloatOpen(), true);
  C.closeSurfaces(''); assert.equal(C.anyFloatOpen(), false);
  // the windows are floating, closed at start, with a Close button
  ['add-items', 'lab-items', 'stagehand-panel'].forEach(function (id) { assert.ok(new RegExp('id="' + id + '" class="floating pop"[^>]*hidden').test(html), id); });
  ['data-close="add"', 'data-close="lab"', 'data-close="stagehand"'].forEach(function (x) { assert.ok(html.indexOf(x) !== -1, x); });
});

test('stagehand: a small round face at the bottom right of the stage, honestly labelled, never changes the composition', function () {
  var sh = html.match(/<button type="button" id="stagehand"[^>]*>/)[0];
  assert.ok(/aria-label="Stagehand: help from the Stage Inspector, not an AI"/.test(sh));
  assert.ok(html.indexOf('id="stagehand"') > html.indexOf('id="stage-wrap"') && html.indexOf('id="stagehand"') < html.indexOf('id="stage-foot"'), 'inside the stage area');
  assert.ok(/#stagehand \{[^}]*position: absolute; right: 12px; bottom: 12px; width: 30px; height: 30px[^}]*border-radius: 50%/.test(html), 'small, round, bottom right');
  assert.ok(/Stagehand: help from the Stage Inspector, not an AI\. It counts and describes/.test(html));
  C.applyProject(JSON.parse(JSON.stringify(dog)));
  var before = JSON.stringify(C.buildProject(null));
  var lines = C.stagehandLines();
  assert.equal(JSON.stringify(C.buildProject(null)), before, 'reading the summary changes nothing');
  assert.ok(/^Format 16:9, length 00:36$/.test(lines[0]), lines[0]);
  assert.ok(/^Image and video: \d+ items?$/.test(lines[1]) && /^Sound: \d+ items?$/.test(lines[2]) && /^Objects: \d+ items?$/.test(lines[3]));
  var c = P.projectFamilyCounts(dog);
  assert.equal(lines[1], 'Image and video: ' + c.media + (c.media === 1 ? ' item' : ' items'), 'the same counts the Stage Inspector tool prints');
  var insp = require('./tools/stage-inspector.cjs').inspect(dog);
  assert.deepEqual(insp.summary.families, { media: c.media, sound: c.sound, objects: c.objects });
  assert.equal(insp.summary.format, '16:9');
});

test('top bar: the timecode is mm:ss and the one round button plays and pauses', function () {
  assert.equal(C.formatTimecode(8.4), '00:08');
  assert.equal(C.formatTimecode(75), '01:15');
  assert.equal(C.formatTimecode(-3), '00:00');
  assert.equal(C.formatTimecode(NaN), '00:00');
  var play = script.slice(script.indexOf("document.getElementById('btn-play').addEventListener"), script.indexOf("document.getElementById('btn-pause').addEventListener"));
  assert.ok(/audioPlayDecision\(Clock\.isPlaying\(\), audioCtx\.state\)/.test(play) && /d === 'pause'\) \{ document\.getElementById\('btn-pause'\)\.click\(\); return; \}/.test(play), 'pressing it while playing and the audio running pauses (R9.1: a suspended context recovers instead)');
});


/* ───────── Round 8 FEAT-003: audiovisual export (fake MediaRecorder), Stagehand operations, tone fades ───────── */

function fakeRig(opts) {
  opts = opts || {};
  var rig = { connected: [], disconnected: [], stopped: [], timers: [], recs: [], status: [], states: [], files: [], playing: false, now: 0, cut: false };
  rig.track = function (kind) { return { kind: kind, stop: function () { rig.stopped.push(kind); } }; };
  rig.master = { connect: function (d) { rig.connected.push(d); }, disconnect: function (d) { rig.disconnected.push(d); } };
  rig.ctx = { createMediaStreamDestination: function () { var d = { stream: { getAudioTracks: function () { return opts.noAudioTrack ? [] : [rig.track('audio')]; } } }; rig.dest = d; return d; } };
  rig.canvas = { captureStream: function (fps) { rig.fps = fps; return { getVideoTracks: function () { return [rig.track('video')]; } }; } };
  rig.Recorder = function (stream, o) {
    var r = this; rig.recs.push(r); r.opts = o; r.stream = stream; r.state = 'inactive';
    r.mimeType = opts.realMime || o.mimeType;
    r.start = function (ms) { r.state = 'recording'; r.slice = ms; };
    r.stop = function () { r.state = 'inactive'; if (r.ondataavailable && !opts.empty) r.ondataavailable({ data: { size: 10 } }); if (r.onstop) r.onstop(); };
  };
  rig.Recorder.isTypeSupported = function (m) { return (opts.supported || ['video/webm;codecs=vp8,opus']).indexOf(m) !== -1; };
  rig.deps = {
    Recorder: opts.noRecorder ? undefined : rig.Recorder, canvas: rig.canvas, makeStream: function (t) { return { tracks: t }; },
    getAudioCtx: function () { return opts.noCtx ? null : rig.ctx; }, getMaster: function () { return rig.master; }, isCut: function () { return rig.cut; },
    total: function () { return 12; }, startPlayback: function () { rig.playing = true; rig.now = 0; },
    isPlaying: function () { return rig.playing; }, now: function () { return rig.now; },
    setTimer: function (fn) { rig.timers.push(fn); return rig.timers.length; }, clearTimer: function () {},
    makeBlob: function (chunks, type) { return { size: chunks.length, type: type }; },
    onFile: function (b, info) { rig.files.push({ blob: b, info: info }); }, onStatus: function (t) { rig.status.push(t); }, onState: function (on) { rig.states.push(on); }
  };
  return rig;
}

test('av export: the container label comes from what the browser can really record, and an unsupported browser is honest', function () {
  assert.equal(P.avContainerInfo('video/webm;codecs=vp9,opus').label, 'WebM (vp9, opus)');
  assert.equal(P.avContainerInfo('video/webm;codecs=vp9,opus').ext, 'webm');
  assert.equal(P.avContainerInfo('video/mp4;codecs=avc1.42E01E,mp4a.40.2').ext, 'mp4');
  assert.equal(P.avContainerInfo('video/x-matroska').ext, 'bin', 'an unknown container is never named webm or mp4');
  var rig = fakeRig({ supported: ['video/mp4'] });
  var sup = P.avExportSupport({ Recorder: rig.Recorder, canvas: rig.canvas });
  assert.equal(sup.ok, true); assert.equal(sup.mime, 'video/mp4');
  assert.equal(P.avExportButtonText(sup), 'Export video + sound (MP4)');
  var w = P.avExportSupport({ Recorder: fakeRig({ supported: ['video/webm;codecs=vp9,opus'] }).Recorder, canvas: rig.canvas });
  assert.equal(P.avExportButtonText(w), 'Export video + sound (WebM)');
  [{ Recorder: undefined, canvas: rig.canvas }, { Recorder: rig.Recorder, canvas: {} }, { Recorder: function () {}, canvas: rig.canvas },
    { Recorder: fakeRig({ supported: [] }).Recorder, canvas: rig.canvas }].forEach(function (env) {
    var s = P.avExportSupport(env);
    assert.equal(s.ok, false); assert.ok(s.reason.length > 10);
    assert.equal(P.avExportButtonText(s), 'Export video + sound (not available here)');
  });
  assert.ok(/id="btn-export-av"/.test(html), 'the button exists next to Export experience');
  assert.ok(/avBtn\.disabled = !avSupport\.ok/.test(script), 'unsupported means disabled');
  assert.ok(/id="btn-export-experience"/.test(html) && /id="btn-save"/.test(html), 'interactive HTML export and the project export stay');
});

test('av export: records for the composition length, routes the master only while recording, labels from recorder.mimeType', function () {
  var rig = fakeRig({ realMime: 'video/webm;codecs=vp8,opus' });
  var ex = P.createAvExporter(rig.deps);
  var r = ex.start();
  assert.equal(r.ok, true);
  assert.equal(rig.fps, 30);
  assert.equal(rig.connected.length, 1, 'master joins the destination of the existing context');
  assert.equal(rig.recs[0].stream.tracks.length, 2, 'one audio and one video track');
  assert.deepEqual(rig.recs[0].stream.tracks.map(function (t) { return t.kind; }).sort(), ['audio', 'video']);
  assert.equal(ex.isActive(), true);
  rig.now = 5; rig.timers.shift()();
  assert.equal(ex.isActive(), true, 'still recording before the end');
  rig.now = 12; rig.timers.shift()();
  assert.equal(ex.isActive(), false);
  assert.equal(rig.disconnected.length, 1); assert.equal(rig.disconnected[0], rig.dest, 'master disconnected afterwards');
  assert.deepEqual(rig.stopped.sort(), ['audio', 'video']);
  assert.equal(rig.files.length, 1);
  assert.equal(rig.files[0].info.label, 'WebM (vp8, opus)'); assert.equal(rig.files[0].info.seconds, 12); assert.equal(rig.files[0].info.ext, 'webm');
  assert.deepEqual(rig.states, [true, false]);
});

test('av export: the label follows the recorder, not the request', function () {
  var rig = fakeRig({ realMime: 'video/mp4;codecs=avc1.64001f,mp4a.40.2', supported: ['video/webm'] });
  var ex = P.createAvExporter(rig.deps);
  ex.start(); rig.now = 12; rig.timers.shift()();
  assert.equal(rig.files[0].info.ext, 'mp4'); assert.ok(/^MP4/.test(rig.files[0].info.label));
});

test('av export: never a silent video: refuses without audio, with sound cut, without an audio track, or without a recorder', function () {
  var cases = [
    [{ noCtx: true }, null, /Audio is not started/],
    [{}, function (rig) { rig.cut = true; }, /Sound is cut/],
    [{ noAudioTrack: true }, null, /no audio track/],
    [{ noRecorder: true }, null, /not available/]
  ];
  cases.forEach(function (c) {
    var rig = fakeRig(c[0]); if (c[1]) c[1](rig);
    var ex = P.createAvExporter(rig.deps);
    var r = ex.start();
    assert.equal(r.ok, false);
    assert.ok(c[2].test(rig.status[rig.status.length - 1]), rig.status.join('|'));
    assert.equal(!!(rig.recs.length && rig.recs[0].state === 'recording'), false, 'no recording started');
    assert.equal(rig.connected.length, 0, 'the master is not routed');
    assert.equal(rig.files.length, 0);
    assert.equal(ex.isActive(), false);
  });
});

test('av export: abort (Stop Sound, cancel, playback stopped) saves nothing and disconnects the master', function () {
  var rig = fakeRig();
  var ex = P.createAvExporter(rig.deps);
  ex.start();
  assert.equal(ex.abort('Stopped.'), true);
  assert.equal(rig.files.length, 0); assert.equal(rig.disconnected.length, 1); assert.equal(rig.recs[0].state, 'inactive');
  assert.equal(rig.status[rig.status.length - 1], 'Stopped.');
  assert.equal(ex.abort('again'), false, 'nothing to abort');
  // playback paused before the end
  var rig2 = fakeRig(); var ex2 = P.createAvExporter(rig2.deps);
  ex2.start(); rig2.now = 3; rig2.playing = false; rig2.timers.shift()();
  assert.equal(ex2.isActive(), false); assert.equal(rig2.files.length, 0); assert.equal(rig2.disconnected.length, 1);
  assert.ok(/playback stopped/.test(rig2.status[rig2.status.length - 1]));
  // empty recording is not saved
  var rig3 = fakeRig({ empty: true }); var ex3 = P.createAvExporter(rig3.deps);
  ex3.start(); rig3.now = 12; rig3.timers.shift()();
  assert.equal(rig3.files.length, 0); assert.ok(/no data/.test(rig3.status[rig3.status.length - 1]));
  assert.equal(rig3.disconnected.length, 1);
});

test('av export: Stop Sound aborts a running export; one AudioContext constructor in each HTML', function () {
  assert.ok(/Sound\.registerGroup\('export', function \(\) \{ avExporter\.abort\(/.test(script), 'Stop Sound is wired to the exporter');
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
  assert.equal((textio.readText(path.join(__dirname, 'between.html')).match(/new Ctor\(/g) || []).length, 1);
  assert.equal(/new (webkit)?AudioContext\(/.test(script.slice(script.indexOf('Export video + sound (Round 8)'), script.indexOf('Guided tour: no timers'))), false, 'the export creates no context');
  assert.equal(C.avSupport.ok, false, 'the fake DOM has no MediaRecorder: the real wiring reports it as unavailable');
});

function overlapTheatre() {
  var t = ok(P.addLayer(P.newTheatre(), 'Back')).theatre;
  var layer = t.layers[t.layers.length - 1].id;
  function add(name, kind, t0, dur, ref) { t = ok(P.addActor(t, { name: name, kind: kind, t0: t0, dur: dur, layerId: layer, ref: ref || { type: kind, id: kind } })).theatre; }
  add('A', 'text', 0, 4); add('B', 'text', 2, 4); add('C', 'text', 3, 2); add('D', 'text', 6, 2);
  add('Tone', 'sound', 1, 3, { type: 'sound', id: 's', sound: { v: 1, wave: 'sine', note: 60 } });
  return t;
}

test('stagehand: lists overlaps within one family only, reads without changing', function () {
  var t = overlapTheatre(), before = JSON.stringify(t);
  var o = P.theatreOverlaps(t);
  assert.equal(o.total, 3, 'A-B, A-C, B-C; D only touches B; the tone is another family');
  o.pairs.forEach(function (p) { assert.equal(p.family, 'objects'); assert.equal(p.sameLayer, true); });
  assert.equal(JSON.stringify(t), before);
  assert.equal(P.theatreOverlaps(null).total, 0);
});

test('stagehand: the tidy plan and apply are bounded, keep times, and do not touch locked layers', function () {
  var t = overlapTheatre(), before = JSON.stringify(t);
  var plan = P.theatreTidyPlan(t);
  assert.equal(JSON.stringify(t), before, 'planning changes nothing');
  assert.equal(plan.moves.length, 2); assert.equal(plan.newLayers.length, 2);
  var r = ok(P.theatreTidyApply(t));
  assert.equal(r.moved, 2); assert.equal(r.layersAdded, 2);
  assert.equal(r.theatre.layers.length, t.layers.length + 2);
  assert.equal(P.theatreOverlaps(r.theatre).pairs.filter(function (p) { return p.sameLayer; }).length, 0, 'no overlap left on one layer');
  r.theatre.actors.forEach(function (a, i) { assert.equal(a.t0, t.actors[i].t0); assert.equal(a.dur, t.actors[i].dur); assert.equal(a.x, t.actors[i].x); });
  assert.equal(P.theatreTidyApply(r.theatre).ok, false, 'a tidy theatre has nothing to tidy');
  assert.equal(JSON.stringify(t), before, 'apply works on a copy');
  var locked = ok(P.setLayerFlag(t, t.layers[0].id, 'locked', true)).theatre;
  assert.equal(P.theatreTidyPlan(locked).moves.length, 0); assert.equal(P.theatreTidyPlan(locked).locked, 2);
  assert.equal(P.theatreTidyApply(locked).ok, false);
  // many overlapping actors: at most 8 layers are added
  var big = ok(P.addLayer(P.newTheatre(), 'L')).theatre;
  for (var i = 0; i < 14; i++) big = ok(P.addActor(big, { name: 'T' + i, kind: 'text', t0: 0, dur: 5, ref: { type: 'text', id: 't' } })).theatre;
  var bp = P.theatreTidyPlan(big);
  assert.equal(bp.newLayers.length, 8); assert.equal(bp.moves.length, 8); assert.equal(bp.left, 5);
});

test('stagehand: explain reads the actor data and says when there is no motion data', function () {
  var t = overlapTheatre();
  var a = t.actors[0];
  var r = P.theatreExplainActor(t, a.id);
  assert.equal(r.ok, true);
  assert.ok(/no keyframes, so it does not move by itself/.test(r.lines.join(' ')));
  var tone = P.theatreExplainActor(t, t.actors[4].id).lines.join(' ');
  assert.ok(/sine tone, MIDI note 60/.test(tone));
  assert.equal(P.theatreExplainActor(t, 'nope').ok, false);
  var looped = JSON.parse(JSON.stringify(t)); looped.actors[0].loop = { on: true, innerDur: 1.5 };
  assert.ok(/repeats every 1.5 s/.test(P.theatreExplainActor(looped, a.id).lines.join(' ')));
});

test('stagehand: previewing changes nothing; Confirm is one undo step and Undo restores the project', function () {
  C.applyProject(JSON.parse(JSON.stringify(Object.assign({}, dog, { theatre: overlapTheatre() }))));
  var seed = C.buildProject(null), before = JSON.stringify(seed);
  var depth0 = C.Hist().depth();
  assert.ok(/overlap/.test(C.stagehandOverlapLines().join(' ')));
  C.stagehandPreviewTidy();
  assert.equal(JSON.stringify(C.buildProject(null)), before, 'the preview changed nothing');
  assert.equal(C.Hist().depth(), depth0, 'and recorded nothing');
  C.stagehandConfirmTidy();
  var after = JSON.stringify(C.buildProject(null));
  assert.notEqual(after, before, 'confirm applies');
  assert.equal(C.Hist().depth(), depth0 + 1, 'exactly one history step');
  C.undo();
  assert.equal(JSON.stringify(C.buildProject(null)), before, 'one Undo restores everything');
  assert.ok(/#stagehand-preview|stagehand-preview/.test(html));
  var sh = script.slice(script.indexOf('function stagehandPreviewTidy'), script.indexOf('function stagehandExplain'));
  assert.equal(/State\.theatre = /.test(sh.slice(0, sh.indexOf('function stagehandConfirmTidy'))), false, 'the preview code never assigns the theatre');
  assert.ok(/not an AI/.test(html));
});

test('tone fades: optional, validated, honoured by the tone playback, kept by quick edits, old tones unchanged', function () {
  var t = ok(P.addLayer(P.newTheatre(), 'S')).theatre;
  t = ok(P.addActor(t, { name: 'T', kind: 'sound', t0: 0, dur: 4, ref: { type: 'sound', id: 's', sound: { v: 1, wave: 'sine', note: 60, fadeIn: 1, fadeOut: 0.5 } } })).theatre;
  var vr = P.validateProject(Object.assign({}, JSON.parse(JSON.stringify(dog)), { theatre: t })); assert.equal(vr.ok, true, JSON.stringify(vr.errors));
  var bad = JSON.parse(JSON.stringify(t)); bad.actors[0].ref.sound.fadeIn = -1;
  assert.ok(P.theatreApply(bad, function () {}).ok === false, 'a negative fade is refused');
  var bad2 = JSON.parse(JSON.stringify(t)); bad2.actors[0].ref.sound.fadeOut = 'x';
  assert.equal(P.theatreApply(bad2, function () {}).ok, false);
  var ev = P.soundActorEvents(t, 0, 1, false)[0];
  assert.equal(ev.fadeIn, 1); assert.equal(ev.fadeOut, 0.5);
  var late = P.soundActorEvents(t, 2, 3, true)[0];
  assert.equal(late.fadeIn, 0, 'a tone joined mid-way does not fade in again');
  var old = ok(P.addActor(P.newTheatre().layers.length ? P.newTheatre() : ok(P.addLayer(P.newTheatre(), 'x')).theatre, { name: 'o', kind: 'sound', dur: 2, ref: { type: 'sound', id: 's', sound: { v: 1, wave: 'sine', note: 60 } } }));
  assert.equal(P.soundActorEvents(old.theatre, 0, 1, false)[0].fadeIn, 0);
  var f0 = P.soundFades(2, 0, 0); assert.equal(f0.fin, 0.02); assert.equal(f0.fout, 0.02);
  var f1 = P.soundFades(2, 3, 1); assert.ok(Math.abs(f1.fin + f1.fout - 2) < 1e-9, 'fades never exceed the tone'); assert.ok(f1.fin > f1.fout);
  var w = P.soundWith({ v: 1, wave: 'sine', note: 60, fadeIn: 1 }, { note: 62 });
  assert.deepEqual(w, { v: 1, wave: 'sine', note: 62, fadeIn: 1 }, 'changing the note keeps the fade');
  assert.deepEqual(P.soundWith(w, { fadeIn: 0 }), { v: 1, wave: 'sine', note: 62 }, 'zero removes the field');
  assert.ok(/'Fade in \(s\)'/.test(script) && /'Fade out \(s\)'/.test(script), 'shown in quick edit');
  assert.ok(/e\.len, e\.fadeIn, e\.fadeOut/.test(script), 'the scheduler passes them to the tone');
});
