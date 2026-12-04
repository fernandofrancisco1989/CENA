'use strict';
/**
 * test.atelier.cjs - drives the timeline gestures of index.html against a permissive fake DOM (Proxy stubs).
 * This is a logic smoke test only: it proves the gesture state machine, selection, edits and one-undo-entry rules
 * run without errors. It says nothing about real rendering, touch hardware, audio or Safari.
 */
var path = require('node:path');
var test = require('node:test');
var textio = require('./examples/textio.cjs');
var html = textio.readText(path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];

var store = {};
var listeners = {};
function mk(name) {
  var own = { _name: name, style: {}, dataset: {}, children: [], childNodes: [], classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } } };
  var fn = function () {};
  var p = new Proxy(fn, {
    get: function (t, k) {
      if (k === Symbol.toPrimitive) return function () { return ''; };
      if (k in own) return own[k];
      if (k === 'addEventListener') return function (type, cb) { (own._l = own._l || {})[type] = cb; (listeners[name] = listeners[name] || {})[type] = cb; };
      if (k === 'getContext') return function () { return mk(name + '.ctx'); };
      if (k === 'getBoundingClientRect') return function () { return { left: 0, top: 0, width: 800, height: 260 }; };
      if (k === 'querySelectorAll') return function () { return []; };
      if (k === 'closest') return function () { return null; };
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
var els = {};
var doc = mk('document');
doc.getElementById = function (id) { return els[id] || (els[id] = mk('#' + id)); };
doc.createElement = function (tag) { return mk('<' + tag + '>'); };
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
// Expose internals for driving the timeline: append hooks before the IIFE closes.
var hooked = script.replace(/\}\)\(\); \/\/ end IIFE\s*$/, 'window.__t = { State: State, TL: TL, tlCanvas: tlCanvas, renderTimeline: renderTimeline, renderInspector: renderInspector, setSel: setSel, Hist: function () { return Hist; }, tlHit: tlHit, undo: undo, redo: redo, Clock: Clock, snapshotState: snapshotState, recordHistory: recordHistory, refreshEffective: refreshEffective,' +
  ' QE: QE, TB: TB, theatreStack: theatreStack, theatreDo: theatreDo, openQuickEdit: openQuickEdit, closeQuickEdit: closeQuickEdit, setContext: setContext,' +
  ' enterPreview: enterPreview, leavePreview: leavePreview, enterCreateFull: enterCreateFull, leaveCreateFull: leaveCreateFull, openInside: openInside, leaveInside: leaveInside,' +
  ' theatreAddLayer: theatreAddLayer, theatreAddTextActor: theatreAddTextActor, theatreMakeActorFromDrawing: theatreMakeActorFromDrawing,' +
  ' putInsideComposition: putInsideComposition, deleteSelectedActor: deleteSelectedActor, renderLayersPanel: renderLayersPanel, setStageTool: setStageTool, deepEdit: deepEdit, backToStage: backToStage, openMore: openMore, closeMore: closeMore, openInspector: openInspector, closeInspector: closeInspector, closeSurfaces: closeSurfaces, anyFloatOpen: anyFloatOpen, tlSeekTo: tlSeekTo, addActor: addActor, duplicateActor: duplicateActor, setLayerFlag: setLayerFlag, editInstance: editInstance, makeInstance: makeInstance, editDef: editDef, splitActorAt: splitActorAt, reorderLayer: reorderLayer, newSoundPayload: newSoundPayload, theatreAddToneActor: theatreAddToneActor};\n})(); // end IIFE\n');
if (hooked === script) throw new Error('hook failed');
var fnc = new Function(keys.join(','), hooked);
fnc.apply(null, keys.map(function (k) { return ctx[k]; }));
var T = win.__t;
var assert = require('node:assert/strict');


test('timeline gestures: seek, select, move, resize, pan, one undo entry each (fake DOM)', function () {
// make the timeline measurable
T.tlCanvas.getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 260 }; };
els['timeline-wrap'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 260 }; };
T.renderTimeline(0);
assert.ok(T.TL.model, 'model built');
var m = T.TL.model;

function down(x, y, id) { listeners['#timeline-canvas'].pointerdown({ pointerId: id || 1, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
function move(x, y, id) { listeners['#timeline-canvas'].pointermove({ pointerId: id || 1, pointerType: 'touch', clientX: x, clientY: y }); }
function up(x, y, id) { listeners['#timeline-canvas'].pointerup({ pointerId: id || 1, pointerType: 'touch', clientX: x, clientY: y }); }
function laneMid(id) { var l = T.TL.model.laneById[id]; return l.y + l.h / 2; }
// Round 8: the main timeline has three family rows with sub-rows, so a block is found by its own row, not by a lane
function bmid(kind, id) { var b = T.TL.model.blocks.filter(function (x) { return x.kind === kind && (id === undefined || x.id === id); })[0]; return b.y + b.h / 2; }
function xOf(t) { return T.TL.labelW + (t - T.TL.view.scrollSec) * T.TL.view.pxPerSec; }

// ruler seek
down(xOf(5), 10); up(xOf(5), 10);
assert.ok(Math.abs(T.Clock.now() - 5) < 0.2);

// add a take and a note via State, then select, move, undo
var S = T.State;
S.takes.push({ id: 'take-1', label: 'Take 1', track: 'v1', t0: 2, t1: 6, enabled: true, channels: { x: [{ t: 2, v: 0.1 }, { t: 6, v: 0.9 }] } });
S.notes.push({ t: 3, hz: 440, vel: 0.8, bright: 0.5, src: 'keys', dur: 1 });
T.refreshEffective(); T.recordHistory('setup'); T.renderTimeline(0);
// tap take
down(xOf(4), bmid('take')); up(xOf(4), bmid('take'));
assert.ok(T.TL.sel && T.TL.sel.kind === 'take', 'take selected ' + JSON.stringify(T.TL.sel));
T.renderTimeline(0);
// drag the end handle
var x1 = xOf(6);
var undoBefore = T.Hist().canUndo();
var ty = bmid('take');
down(x1 + 4, ty); move(x1 + 4 + 30, ty); move(x1 + 4 + 60, ty); up(x1 + 64, ty);
assert.ok(S.takes[0].t1 > 6);
assert.ok(T.Hist().canUndo());
T.undo();
assert.strictEqual(S.takes[0] ? S.takes[0].t1 : null, 6, 'undo restores take end');
// move via grip
T.renderTimeline(0);
var mid = xOf(4);
var ty2 = bmid('take');
down(mid, ty2); move(mid + 40, ty2); up(mid + 40, ty2);
assert.ok(S.takes[0].t0 > 2);
T.undo();
assert.strictEqual(S.takes[0].t0, 2);
// note select and move
T.renderTimeline(0);
var ny = T.TL.model.blocks.filter(function (b) { return b.kind === 'note'; })[0];
down(xOf(3.2), ny.y + 3); up(xOf(3.2), ny.y + 3);
assert.ok(T.TL.sel && T.TL.sel.kind === 'note', 'note selected');
T.renderTimeline(0); T.renderInspector();
// pan on empty lane space with zoom
T.TL.fit = false; T.TL.view = { pxPerSec: 80, scrollSec: 0 }; T.renderTimeline(0);
var sc0 = T.TL.view.scrollSec;
down(400, laneMid('fam-objects')); move(300, laneMid('fam-objects')); up(300, laneMid('fam-objects'));
assert.ok(T.TL.view.scrollSec > sc0);
// shot select
T.TL.fit = true; T.renderTimeline(0);
down(xOf(2), bmid('shot', 0)); up(xOf(2), bmid('shot', 0));
assert.ok(T.TL.sel && T.TL.sel.kind === 'shot');
T.renderInspector();
// note move + one undo
T.TL.fit = true; T.renderTimeline(0);
var nb = T.TL.model.blocks.filter(function (b) { return b.kind === 'note'; })[0];
T.setSel({ kind: 'note', id: 0 }); T.renderTimeline(0);
nb = T.TL.model.blocks.filter(function (b) { return b.kind === 'note'; })[0];
var gx = xOf(3.5), gy = nb.y + 3;
var r = assert;
var hit = T.tlHit(T.TL.model, gx, gy); down(gx, gy); move(gx + 30, gy); up(gx + 30, gy);
r.ok(S.notes[0].t > 3);
T.undo(); assert.equal(S.notes[0].t, 3, 'one undo restores note');
// shot resize + undo
T.setSel({ kind: 'shot', id: 0 }); T.renderTimeline(0);
var before = S.shots[0].duration, total0 = T.Clock.getTotalDuration();
var sx = xOf(S.shots[0].start + S.shots[0].duration), sy = bmid('shot', 0);
els['scene-editor'].value = S.sceneText;
down(sx + 3, sy); move(sx + 3 - 40, sy); up(sx - 37, sy);
r.ok(S.shots[0].duration < before);
T.undo(); assert.equal(S.shots[0].duration, before, 'one undo restores shot');
});


test('theatre UI: Backstage, layers, actor blocks, quick edit, open inside, full screen (fake DOM logic only)', function () {
  var S = T.State;
  var views = [], attrs = {};
  els['app'].setAttribute = function (k, v) { attrs[k] = v; if (k === 'data-view') views.push(v); };
  var H = T.Hist(), pushes = 0, origPush = H.push;
  H.push = function () { pushes++; return origPush.apply(H, arguments); };
  var labels = function () { return { length: pushes }; };   // counts history pushes, immune to undo truncation
  var n0 = labels().length;
  function entriesSince(n) { return pushes - n; }
  T.TL.fit = true; T.renderTimeline(0);

  // layers: one history entry each
  var r1 = T.theatreAddLayer();
  assert.ok(r1.ok && S.theatre.layers.length === 1);
  assert.equal(entriesSince(n0), 1, 'add layer is one history entry');
  T.theatreAddLayer();
  assert.equal(S.theatre.layers.length, 2);
  var layerA = S.theatre.layers[0].id, layerB = S.theatre.layers[1].id;
  var n1 = labels().length;
  T.theatreAddTextActor();
  assert.equal(entriesSince(n1), 1);
  assert.equal(S.theatre.actors.length, 1);
  assert.ok(T.TL.sel && T.TL.sel.kind === 'actor');
  var aid = T.TL.sel.id;

  // actor block exists on the timeline and a tap opens exactly one quick edit
  T.renderTimeline(0);
  var blk = T.TL.model.blocks.filter(function (b) { return b.kind === 'actor'; });
  assert.equal(blk.length, 1, 'actor block on the timeline');
  assert.ok(T.TL.model.laneById[blk[0].lane], 'actor block sits on a real lane');

  // popup opens for each actor kind and shows only the fields that fit it
  // Round 7 (FEAT-002): the table follows actorControlsFor. Loop and Volume were stored but inert for video, instrument and
  // composition, so they are no longer offered there (a control must change the output). Sound actors keep volume and loop and
  // gain a tone. The numeric fields still exist for each visual kind, now inside the closed Numbers section of the same surface.
  var kinds = { photo: ['x', 'scale', 'opacity'], video: ['x', 'scale'], drawing: ['rot', 'opacity'], text: ['y', 'opacity'],
    sound: ['tone-none'], instrument: [], composition: ['open-inside', 'x'], seam: ['x', 'scale'] };
  var ids = {};
  Object.keys(kinds).forEach(function (k) {
    var rr = T.theatreDo('Add ' + k, function (t) { return T.addActor(t, { name: k + ' actor', kind: k, ref: { type: k, id: k }, layerId: layerA, t0: 1, dur: 4 }); });
    assert.ok(rr.ok, k);
    ids[k] = rr.id;
    T.setSel({ kind: 'actor', id: rr.id });
    assert.ok(T.openQuickEdit(), 'popup opens for ' + k);
    assert.equal(els['quick-edit'].hidden, false);
    kinds[k].forEach(function (f) { assert.ok(T.QE.fields.indexOf(f) !== -1, k + ' shows ' + f + ' (got ' + T.QE.fields.join(',') + ')'); });
    assert.ok(T.QE.fields.indexOf('in') !== -1 && T.QE.fields.indexOf('out') !== -1 && T.QE.fields.indexOf('dur') !== -1 && T.QE.fields.indexOf('split') !== -1 && T.QE.fields.indexOf('delete') !== -1);
  });
  T.setSel({ kind: 'actor', id: ids.sound }); T.openQuickEdit();
  assert.equal(T.QE.fields.indexOf('x'), -1, 'a sound actor has no position field');
  ['volume', 'loop'].forEach(function (f) { assert.equal(T.QE.fields.indexOf(f), -1, 'a sound actor without a tone is silent, so Volume and Loop are not offered'); });
  var toned = T.theatreDo('Add toned', function (t) { return T.addActor(t, { name: 'Tone', kind: 'sound', ref: { type: 'sound', id: 'tone', sound: T.newSoundPayload() }, layerId: layerA, t0: 1, dur: 2 }); });
  assert.ok(toned.ok); T.setSel({ kind: 'actor', id: toned.id }); T.openQuickEdit();
  ['tone', 'note', 'volume', 'loop'].forEach(function (f) { assert.ok(T.QE.fields.indexOf(f) !== -1, 'a sound actor with a tone offers ' + f); });
  T.setSel({ kind: 'actor', id: ids.instrument }); T.openQuickEdit();
  ['volume', 'loop', 'innerDur', 'tone', 'x'].forEach(function (f) { assert.equal(T.QE.fields.indexOf(f), -1, 'an instrument actor has no inert ' + f); });
  T.setSel({ kind: 'actor', id: ids.video }); T.openQuickEdit();
  ['volume', 'loop'].forEach(function (f) { assert.equal(T.QE.fields.indexOf(f), -1, 'a video actor has no inert ' + f); });
  T.setSel({ kind: 'actor', id: ids.sound }); T.openQuickEdit();
  assert.equal(T.QE.fields.indexOf('open-inside'), -1, 'only a composition opens inside');
  T.closeQuickEdit();
  assert.equal(els['quick-edit'].hidden, true);

  // one history entry per edit; locked layer refuses; hidden flag
  var n2 = labels().length;
  var r2 = T.theatreDo('Edit', function (t) { return T.editInstance(t, ids.photo, { x: 0.3 }); });
  assert.ok(r2.ok);
  assert.equal(entriesSince(n2), 1);
  T.theatreDo('Lock', function (t) { return T.setLayerFlag(t, layerA, 'locked', true); });
  var nLock = labels().length;
  var refused = T.theatreDo('Move locked', function (t) { return T.editInstance(t, ids.photo, { x: 0.1 }); });
  assert.equal(refused.ok, false);
  assert.equal(labels().length, nLock, 'a refused edit records nothing');
  T.theatreDo('Unlock', function (t) { return T.setLayerFlag(t, layerA, 'locked', false); });

  // instance: renaming asks which (QE.choice), original edit changes both
  var inst = T.theatreDo('Make instance', function (t) { return T.makeInstance(t, ids.photo); });
  assert.ok(inst.ok);
  var origName = S.theatre.actors.filter(function (a) { return a.id === ids.photo; })[0].name;
  T.setSel({ kind: 'actor', id: inst.id }); T.openQuickEdit();
  assert.ok(T.QE.fields.indexOf('copy') !== -1, 'an instance offers Make independent copy');
  var defId = S.theatre.actors.filter(function (a) { return a.id === inst.id; })[0].defId;
  var nEd = labels().length;
  T.theatreDo('Rename original', function (t) { return T.editDef(t, defId, { name: 'Shared' }); });
  assert.equal(entriesSince(nEd), 1);
  assert.equal(S.theatre.actors.filter(function (a) { return a.id === ids.photo; })[0].name, 'Shared');
  assert.equal(S.theatre.actors.filter(function (a) { return a.id === inst.id; })[0].name, 'Shared');
  T.undo();
  assert.equal(S.theatre.actors.filter(function (a) { return a.id === ids.photo; })[0].name, origName, 'undo restores the shared name');

  // drag an actor block: move, one undo entry
  T.deleteSelectedActor();
  T.TL.fit = true; T.renderTimeline(0);
  var ab = T.TL.model.blocks.filter(function (b) { return b.kind === 'actor' && b.id === ids.text; })[0];
  assert.ok(ab);
  T.setSel({ kind: 'actor', id: ids.text }); T.closeQuickEdit(); T.renderTimeline(0);
  ab = T.TL.model.blocks.filter(function (b) { return b.kind === 'actor' && b.id === ids.text; })[0];
  var t0Before = S.theatre.actors.filter(function (a) { return a.id === ids.text; })[0].t0;
  var gx = T.TL.labelW + (ab.t0 + 1 - T.TL.view.scrollSec) * T.TL.view.pxPerSec, gy = (typeof ab.y === 'number' ? ab.y + ab.h / 2 : T.TL.model.laneById[ab.lane].y + 8);
  var nMv = labels().length;
  var L = listeners['#timeline-canvas'];
  L.pointerdown({ pointerId: 7, pointerType: 'touch', button: 0, clientX: gx, clientY: gy, cancelable: false, preventDefault: function () {} });
  L.pointermove({ pointerId: 7, pointerType: 'touch', clientX: gx + 40, clientY: gy });
  L.pointerup({ pointerId: 7, pointerType: 'touch', clientX: gx + 40, clientY: gy });
  var t0After = S.theatre.actors.filter(function (a) { return a.id === ids.text; })[0].t0;
  assert.ok(t0After > t0Before, 'the actor block moved (' + t0Before + ' to ' + t0After + ')');
  assert.equal(entriesSince(nMv), 1, 'one history entry for the drag');
  T.undo();
  assert.equal(S.theatre.actors.filter(function (a) { return a.id === ids.text; })[0].t0, t0Before);

  // split at the playhead
  T.tlSeekTo(3);
  var nSp = labels().length;
  var sp = T.theatreDo('Split', function (t) { return T.splitActorAt(t, ids.text, 3); });
  assert.ok(sp.ok && entriesSince(nSp) === 1);

  // open inside, Back restores selection and playhead; cycle is refused with a message
  T.setSel({ kind: 'actor', id: ids.composition });
  T.tlSeekTo(2.5);
  var okIn = T.openInside(ids.composition);
  assert.ok(okIn && T.theatreStack.length === 1);
  assert.equal(T.TL.sel, null, 'selection cleared inside');
  T.tlSeekTo(0.5);
  T.renderTimeline(0);
  assert.equal(T.TL.model.lanes.length, 3, 'inside a composition the main view still shows only the three family rows');
  T.leaveInside();
  assert.equal(T.theatreStack.length, 0);
  assert.deepEqual(T.TL.sel, { kind: 'actor', id: ids.composition }, 'Back restores the selection');
  assert.ok(Math.abs(T.Clock.now() - 2.5) < 0.05, 'Back restores the playhead (' + T.Clock.now() + ')');
  var compDef = S.theatre.actors.filter(function (a) { return a.id === ids.composition; })[0].defId;
  assert.ok(compDef, 'the composition got a def when opened');
  var nCy = labels().length;
  var cyc = T.putInsideComposition(ids.composition, compDef);
  assert.equal(cyc.ok, false, 'a composition can not be put inside itself');
  assert.equal(labels().length, nCy, 'the refused cycle records nothing');

  // Backstage contexts
  assert.equal(T.setContext('NOPE'), false);
  ['PALCO', 'FOTO', 'VIDEO', 'SOM', 'OBJECTOS', 'LIVRE', 'PALCO'].forEach(function (c) { assert.ok(T.setContext(c), c); assert.equal(attrs['data-ctx'], c); });

  // make actor from drawing leaves the strokes alone and is one undoable entry
  S.overlayStrokes.push([{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.3 }]);
  var strokes0 = JSON.stringify(S.overlayStrokes);
  var nDr = labels().length, actors0 = S.theatre.actors.length;
  var dr = T.theatreMakeActorFromDrawing();
  assert.ok(dr.ok);
  assert.equal(S.theatre.actors.length, actors0 + 1);
  assert.equal(JSON.stringify(S.overlayStrokes), strokes0, 'original strokes untouched');
  assert.equal(entriesSince(nDr), 1);
  T.undo();
  assert.equal(S.theatre.actors.length, actors0);

  // full screen preview and create, no audio started
  views.length = 0;
  T.enterPreview();
  assert.equal(views[views.length - 1], 'preview');
  assert.equal(els['preview-exit'].hidden, false, 'Exit is visible');
  assert.equal(T.leavePreview(), true);
  assert.equal(views[views.length - 1], 'stage');
  assert.equal(els['preview-exit'].hidden, true);
  var selKeep = JSON.stringify(T.TL.sel), stackKeep = T.theatreStack.length;
  T.enterCreateFull();
  assert.equal(views[views.length - 1], 'create');
  assert.equal(T.leaveCreateFull(), true);
  assert.equal(JSON.stringify(T.TL.sel), selKeep, 'Return to the stage keeps the selection');
  assert.equal(T.theatreStack.length, stackKeep);

  // Round 7: the layers list lives in the Objects workshop and is always rendered (there is no hidden state to open)
  T.renderLayersPanel();
  T.theatreDo('Reorder', function (t) { return T.reorderLayer(t, layerB, 0); });
  T.TL.fit = true; T.renderTimeline(0);
  // Round 8: layers are data, not rows. Every actor still sits on one of the three family rows.
  assert.deepEqual(T.TL.model.lanes.map(function (l) { return l.id; }), ['fam-media', 'fam-sound', 'fam-objects'], 'three family rows, whatever the layers');
  assert.equal(T.TL.model.blocks.filter(function (b) { return b.kind === 'actor'; }).length, T.State.theatre.actors.length, 'no actor is dropped from the timeline');
});

test('stage canvas: tap selects an actor and opens quick edit, drag moves it with one undo entry, locked layer refuses (fake DOM)', function () {
  var S = T.State;
  var Hh = T.Hist(), pushes = 0, orig = Hh.push;
  Hh.push = function () { pushes++; return orig.apply(Hh, arguments); };
  els['stage-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 640, height: 360 }; };
  var SL = listeners['#stage-canvas'];
  function ptr(type, x, y) { SL[type]({ pointerId: 3, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
  // fresh theatre with one drawing actor at the centre on an unlocked layer
  S.theatre = null;
  var lay = T.theatreAddLayer(); assert.ok(lay.ok);
  var layerId = S.theatre.layers[S.theatre.layers.length - 1].id;
  var add = T.theatreDo('Add stage actor', function (t) { return T.addActor(t, { name: 'Star', kind: 'text', layerId: layerId, t0: 0, dur: 5, x: 0.5, y: 0.5, ref: { type: 'text', id: 'text' } }); });
  assert.ok(add.ok);
  T.setSel(null); T.closeQuickEdit(); T.tlSeekTo(1);

  // miss: nothing selected
  ptr('pointerdown', 10, 10); ptr('pointerup', 10, 10);
  assert.equal(T.TL.sel, null, 'a tap on empty stage selects nothing');

  // tap: selects and opens quick edit, no history entry
  var n = pushes;
  ptr('pointerdown', 320, 180); ptr('pointerup', 320, 180);
  assert.ok(T.TL.sel && T.TL.sel.kind === 'actor' && T.TL.sel.id === add.id, 'tap selected the actor');
  assert.equal(T.TB.open, true, 'tap opened the contextual toolbar (its Full workshop door opens the long form)');
  assert.equal(T.QE.open, false, 'and not the long quick edit window');
  assert.equal(pushes - n, 0, 'a tap makes no history entry');

  // drag: many moves, one history entry, position changed; undo restores
  var before = S.theatre.actors[0].x;
  n = pushes;
  ptr('pointerdown', 320, 180); ptr('pointermove', 340, 190); ptr('pointermove', 380, 200); ptr('pointerup', 384, 198);
  assert.ok(S.theatre.actors[0].x > before, 'actor moved right');
  assert.equal(pushes - n, 1, 'one history entry for the whole drag');
  T.undo();
  assert.equal(S.theatre.actors[0].x, before, 'undo restores the position');

  // locked layer: tap and drag leave it alone (BEFORE: a locked actor could still be dragged)
  T.theatreDo('Lock', function (t) { return T.setLayerFlag(t, layerId, 'locked', true); });
  T.setSel(null); T.closeQuickEdit();
  n = pushes;
  ptr('pointerdown', 320, 180); ptr('pointermove', 400, 200); ptr('pointerup', 400, 200);
  assert.equal(S.theatre.actors[0].x, before, 'a locked actor does not move');
  assert.equal(pushes - n, 0);
  assert.equal(T.TL.sel, null);
  Hh.push = orig;
});

/* ── Round 7 FEAT-001: one workspace at a time, floating windows, three levels (fake DOM logic and static source checks only;
   nothing here ran in a browser, geometry is measured by the architect review) ── */
test('workspaces: each workshop is a real region, one at a time, no empty pane, no old chrome', function () {
  var body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  var region = function (id, next) { return body.slice(body.indexOf('id="' + id + '"'), body.indexOf('id="' + next + '"')); };
  var media = region('ws-media', 'ws-sound'), sound = region('ws-sound', 'ws-objects'), objects = body.slice(body.indexOf('id="ws-objects"'), body.indexOf('<aside id="inspector"'));
  ['btn-clip-v1', 'btn-clip-v2', 'clip-workbench', 'clip-import-input', 'clip-list'].forEach(function (id) { assert.ok(media.indexOf('id="' + id + '"') !== -1, 'media workshop has ' + id); });
  // Human design correction 04.12: global effects belong to the composition editor, not a clip.
  var global=region('stage-effects-details','btn-play-piece');
  ['fx-palette', 'fx-trails', 'look-mask', 'look-spin'].forEach(function(id){assert.ok(global.indexOf('id="'+id+'"')!==-1,'composition editor has '+id);assert.equal(media.indexOf('id="'+id+'"'),-1,'global control not in clip editor');});
  ['pads', 'btn-pad-rec', 'music-scale', 'music-root', 'btn-theremin', 'euclid-k', 'music-swing', 'btn-mute-a1', 'sequencer', 'seq-row-kick', 'seam-open'].forEach(function (id) { assert.ok(sound.indexOf('id="' + id + '"') !== -1, 'sound workshop has ' + id); });
  ['btn-actor-from-drawing', 'layers-list', 'layer-add', 'layer-add-actor'].forEach(function (id) { assert.ok(objects.indexOf('id="' + id + '"') !== -1, 'objects workshop has ' + id); });
  assert.ok(/id="pads-panel"/.test(sound) && /id="pads"/.test(sound), 'the pads pane is real (the Round 6 id mismatch left it empty)');
  // removed chrome
  ['lib-rail', 'lib-panes', 'library', 'btn-toggle-library', 'btn-toggle-inspector', 'backstage-menu', 'backstage-items', 'pane-livre', 'drawer-seq', 'tl-layers-btn', 'draw-mode-btn'].forEach(function (id) {
    assert.equal(body.indexOf('id="' + id + '"'), -1, id + ' is removed');
  });
  assert.equal(/class="lib-pane"|data-pane=|data-lib=|data-insp=/.test(body), false, 'no library pane vocabulary left in the markup');
  assert.equal(/id="drawer-(?:scene|keyframes|takes)"/.test(body.slice(body.indexOf('<aside id="inspector"'))), true, 'scene, keyframe and takes drawers remain, inside the closed inspector');
  // Round 8: the PALCO/FOTO/SOM/OBJECTOS text switcher is replaced by the icon-only tool rail
  assert.equal(body.indexOf('id="ws-switch"'), -1, 'the text switcher is gone');
  var sw = body.slice(body.indexOf('id="rail"'), body.indexOf('</nav>', body.indexOf('id="rail"')));
  assert.deepEqual(sw.match(/data-rail="[a-z]+"/g), ['add', 'select', 'image', 'video', 'sound', 'draw', 'text', 'lab'].map(function (k) { return 'data-rail="' + k + '"'; }), 'the rail: + add, select, image, video, sound, draw, text, lab');
  assert.deepEqual(sw.match(/data-ctx="[A-Z]+"/g), ['data-ctx="FOTO"', 'data-ctx="VIDEO"', 'data-ctx="SOM"', 'data-ctx="OBJECTOS"'], 'the rail opens only workshops with real capabilities');
  assert.equal(/LIVRE/.test(sw), false);
  assert.equal(/>[A-Za-z]/.test(sw.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, function (m) { return m; }).replace(/<[^>]+>/g, '')), false, 'no visible text in the rail');
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.equal(/#lib-rail|#lib-panes|#backstage|\.lib-pane/.test(css), false, 'the CSS of the old structure is gone');
  assert.equal(/width: 280px|width: 244px|width: 68px/.test(css), false, 'no fixed 68 + 244 + 280 column structure');
  ['media', 'sound', 'objects'].forEach(function (w) { assert.ok(css.indexOf('#app[data-ws="' + w + '"]') !== -1, 'CSS shows the ' + w + ' workshop by data-ws'); });
  // the workspace is fixed to the window: no page scroll structure
  assert.equal(/#app \{ height: auto/.test(css), false, 'the app no longer grows past the window in portrait');
  // stage tools only reach actors through Select
  assert.ok(/function stageActorsActive\(\) \{ return !State\.drawMode && !captureArmed && !thereminOn/.test(script));
});

test('workspaces: switching keeps project, selection and playhead; Deep edit and Back to stage return to the same actor and playhead', function () {
  var S = T.State, attrs = {};
  els['app'].setAttribute = function (k, v) { attrs[k] = v; };
  S.theatre = null;
  T.theatreAddLayer();
  var layerId = S.theatre.layers[S.theatre.layers.length - 1].id;
  var add = T.theatreDo('Add photo', function (t) { return T.addActor(t, { name: 'Moon', kind: 'photo', ref: { type: 'photo', id: 'm' }, layerId: layerId, t0: 0, dur: 5 }); });
  var txt = T.theatreDo('Add text', function (t) { return T.addActor(t, { name: 'Words', kind: 'text', ref: { type: 'text', id: 't' }, layerId: layerId, t0: 0, dur: 5 }); });
  var snapshot = JSON.stringify(S.theatre);
  T.setContext('PALCO');
  T.setSel({ kind: 'actor', id: add.id });
  T.tlSeekTo(2.25);
  [['SOM', 'sound'], ['FOTO', 'media'], ['VIDEO', 'media'], ['OBJECTOS', 'objects'], ['LIVRE', 'stage'], ['PALCO', 'stage']].forEach(function (c) {
    assert.ok(T.setContext(c[0]));
    assert.equal(attrs['data-ws'], c[1], c[0] + ' fills the work area with ' + c[1]);
    assert.equal(attrs['data-ctx'], c[0]);
  });
  assert.equal(JSON.stringify(S.theatre), snapshot, 'workshops share the project: switching changes nothing in it');
  assert.deepEqual(T.TL.sel, { kind: 'actor', id: add.id }, 'selection survives the round trip');
  // level 3: deep edit enters the workshop for the kind, Back to stage returns to the same actor and playhead
  T.setSel({ kind: 'actor', id: add.id }); T.tlSeekTo(2.25); T.openQuickEdit();
  assert.ok(T.QE.fields.indexOf('workshop') !== -1, 'a photo actor offers Deep edit');
  assert.equal(T.deepEdit(add.id), true);
  assert.equal(attrs['data-ws'], 'media');
  assert.equal(T.QE.open, false, 'the quick edit closes when the workshop opens');
  T.setSel(null);
  T.backToStage();
  assert.equal(attrs['data-ws'], 'stage');
  assert.deepEqual(T.TL.sel, { kind: 'actor', id: add.id }, 'Back to stage reselects the same actor');
  assert.ok(Math.abs(T.Clock.now() - 2.25) < 0.05, 'and the same playhead (' + T.Clock.now() + ')');
  // text has no workshop with real tools: no Deep edit button, no empty screen
  T.setSel({ kind: 'actor', id: txt.id }); T.openQuickEdit();
  assert.equal(T.QE.fields.indexOf('workshop'), -1, 'a text actor offers no Deep edit');
  assert.equal(T.deepEdit(txt.id), false);
  T.closeQuickEdit();
  // OBJECTOS selects Draw on entry and releases it on the way out, never touching a tool the artist chose
  T.setStageTool('select'); T.setContext('OBJECTOS');
  assert.equal(S.drawMode, true, 'OBJECTOS starts with the Draw tool');
  T.setContext('PALCO');
  assert.equal(S.drawMode, false, 'leaving restores Select');
  T.setStageTool('capture'); T.setContext('OBJECTOS'); T.setContext('PALCO');
  assert.equal(S.drawMode, false);
  T.setStageTool('select');
});

test('floating windows: one open at a time, each closes, Escape and outside touch handled, placed with placeFloating', function () {
  T.setSel(null);
  T.closeSurfaces('');
  assert.equal(T.anyFloatOpen(), false);
  T.openMore();
  assert.equal(els['project-items'].hidden, false);
  assert.equal(T.anyFloatOpen(), true);
  T.openInspector();
  assert.equal(els['project-items'].hidden, true, 'opening the inspector closes More');
  assert.equal(els['inspector'].hidden, false);
  var S = T.State;
  var a = S.theatre.actors[0];
  T.setSel({ kind: 'actor', id: a.id });
  T.openQuickEdit();
  assert.equal(els['inspector'].hidden, true, 'opening the quick edit closes the inspector');
  assert.equal(T.QE.open, true);
  T.openMore();
  assert.equal(T.QE.open, false, 'opening More closes the quick edit');
  T.closeMore();
  assert.equal(T.anyFloatOpen(), false);
  T.openInspector(); T.setContext('SOM');
  assert.equal(els['inspector'].hidden, true, 'entering a workshop closes every floating window');
  T.setContext('PALCO');
  // source checks: every window has a Close button, Escape closes the window before leaving Preview or Create, placement is by placeFloating
  assert.ok(/data-close="more"[^>]*>Close</.test(html) && /data-close="insp"[^>]*>Close</.test(html), 'Close buttons');
  assert.ok(/inspButton\('Close', 'fl-close', closeQuickEdit\)/.test(script), 'the quick edit has a Close button in its header');
  var escAt = script.indexOf('// Escape closes the open floating window first');
  var esc = script.slice(escAt, script.indexOf("document.addEventListener('fullscreenchange'", escAt));
  assert.ok(esc.indexOf('anyFloatOpen()') !== -1 && esc.indexOf('anyFloatOpen()') < esc.indexOf('leavePreview()'), 'Escape closes a floating window first');
  var place = script.slice(script.indexOf('function floatPlace'), script.indexOf('var moreEl'));
  assert.ok(/placeFloating\(/.test(place) && /maxHeight/.test(place), 'floatPlace uses placeFloating and caps the height');
  assert.ok(/addEventListener\('resize', replaceFloats\)/.test(script) && /addEventListener\('orientationchange', replaceFloats\)/.test(script), 'windows are placed again on resize and rotation');
  assert.ok(/\.floating \{[^}]*overflow-y: auto/.test(html), 'content scrolls inside a floating window');
});

test('stage pointer: Draw, Capture and Theremin never select an actor; only Select does', function () {
  var S = T.State;
  var Hh = T.Hist();
  els['stage-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 640, height: 360 }; };
  var SL = listeners['#stage-canvas'];
  function ptr(type, x, y) { SL[type]({ pointerId: 5, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
  S.theatre = null;
  T.theatreAddLayer();
  var layerId = S.theatre.layers[S.theatre.layers.length - 1].id;
  var add = T.theatreDo('Add stage actor', function (t) { return T.addActor(t, { name: 'Star', kind: 'text', layerId: layerId, t0: 0, dur: 5, x: 0.5, y: 0.5, ref: { type: 'text', id: 'text' } }); });
  T.tlSeekTo(1);
  ['draw', 'capture', 'theremin'].forEach(function (tool) {
    T.setStageTool(tool); T.setSel(null); T.closeQuickEdit();
    var x0 = S.theatre.actors[0].x;
    ptr('pointerdown', 320, 180); ptr('pointermove', 360, 190); ptr('pointerup', 360, 190);
    assert.equal(T.TL.sel, null, tool + ' tool does not select the actor under the pointer');
    assert.equal(T.QE.open, false, tool + ' tool does not open the quick edit');
    assert.equal(S.theatre.actors[0].x, x0, tool + ' tool does not move the actor');
  });
  T.setStageTool('select');
  ptr('pointerdown', 320, 180); ptr('pointerup', 320, 180);
  assert.ok(T.TL.sel && T.TL.sel.id === add.id, 'Select does');
  T.closeQuickEdit(); T.setSel(null);
});
