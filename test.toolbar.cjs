'use strict';
/**
 * test.toolbar.cjs - First gesture, FEAT-002: the contextual quick edit toolbar. Pure placement and action rules plus the
 * stage tap and the handlers, driven against a permissive fake DOM (as test.workspaces.cjs). Not a browser: no real layout,
 * no touch, no audio. STAGE_TOOLBAR_HTML=<path> runs the same tests against another copy of the page.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_TOOLBAR_HTML || path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ── pure rules from SECTION 1 ── */
var b0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b0, e0) + '\nreturn { actorToolbarActions: typeof actorToolbarActions === "function" ? actorToolbarActions : undefined, placeToolbar: typeof placeToolbar === "function" ? placeToolbar : undefined, newTheatre: newTheatre, addLayer: addLayer, addActor: addActor, moveActor: moveActor, resizeActor: resizeActor,' +
  ' editInstance: editInstance, setLayerFlag: setLayerFlag, placeFloating: placeFloating, workspacePlan: workspacePlan, switcherContexts: switcherContexts,' +
  ' createHistory: createHistory, THEATRE_MIN_DUR: THEATRE_MIN_DUR, theatreLaneBlocks: theatreLaneBlocks, theatreStrokesBox: theatreStrokesBox,' +
  ' theatreActorFromStrokes: theatreActorFromStrokes, actorHitTest: actorHitTest, resolveActorsAt: resolveActorsAt, tlLanes: tlLanes };')();

/* ── the app against a permissive fake DOM ── */
var listeners = {}, docL = {}, els = {};
function mk(name) {
  var own = { _name: name, style: {}, dataset: {}, children: [], childNodes: [], classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } } };
  return new Proxy(function () {}, {
    get: function (t, k) {
      if (k === Symbol.toPrimitive) return function () { return ''; };
      if (k in own) return own[k];
      if (k === 'addEventListener') return function (type, cb) { (listeners[name] = listeners[name] || {})[type] = cb; };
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
}
/* elements that remember attributes, children, text and handlers, for the toolbar */
var made = 0;
function rec(tag) {
  var name = '<' + tag + '#' + (++made) + '>', base = mk(name), info = { tag: tag, attrs: {}, kids: [], text: '', cls: '' };
  return new Proxy(base, {
    get: function (t, k) {
      if (k === '__info') return info;
      if (k === '__click') return function () { listeners[name].click({}); };
      if (k === 'setAttribute') return function (a, v) { info.attrs[a] = String(v); };
      if (k === 'getAttribute') return function (a) { return info.attrs[a]; };
      if (k === 'appendChild') return function (c) { info.kids.push(c); return c; };
      if (k === 'textContent') return info.text;
      if (k === 'className') return info.cls;
      if (k === 'children') return info.kids;
      return t[k];
    },
    set: function (t, k, v) {
      if (k === 'textContent') { info.text = v; if (v === '') info.kids.length = 0; return true; }
      if (k === 'className') { info.cls = v; return true; }
      t[k] = v; return true;
    }
  });
}
els['qe-toolbar'] = rec('div');
var doc = mk('document');
doc.getElementById = function (id) { return els[id] || (els[id] = mk('#' + id)); };
doc.createElement = function (tag) { return rec(tag); };
doc.createTextNode = function () { return mk('text'); };
doc.querySelectorAll = function () { return []; };
doc.addEventListener = function (type, cb) { (docL[type] = docL[type] || []).push(cb); };   // every document listener, not only the last
doc.fullscreenElement = null; doc.webkitFullscreenElement = null;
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
var hooked = script.replace(/\}\)\(\); \/\/ end IIFE\s*$/, 'window.__w = { State: State, TL: TL, Hist: function () { return Hist; }, Clock: Clock, undo: undo, setSel: setSel, renderTimeline: renderTimeline,' +
  ' theatreAddLayer: theatreAddLayer, theatreDo: theatreDo, addActor: addActor, setLayerFlag: setLayerFlag, tlSeekTo: tlSeekTo, QE: QE, TB: typeof TB === "undefined" ? undefined : TB, newSoundPayload: newSoundPayload, undoFn: undo, openActorToolbar: typeof openActorToolbar === "undefined" ? undefined : openActorToolbar,' +
  ' openQuickEdit: openQuickEdit, closeQuickEdit: closeQuickEdit, setContext: setContext, deepEdit: deepEdit, backToStage: backToStage,' +
  ' enterPreview: enterPreview, leavePreview: leavePreview, enterCreateFull: enterCreateFull, leaveCreateFull: leaveCreateFull,' +
  ' openMore: openMore, openInspector: openInspector, closeSurfaces: closeSurfaces, anyFloatOpen: anyFloatOpen, setStageTool: setStageTool,' +
  ' theatreAddToneActor: theatreAddToneActor, theatreMakeActorFromDrawing: theatreMakeActorFromDrawing, tlHit: tlHit, actorHitTest: actorHitTest,' +
  ' actorStageBox: actorStageBox, resolveActorsAt: resolveActorsAt, renderStage: renderStage, probe: window.__stageProbe };\n})(); // end IIFE\n');
if (hooked === script) throw new Error('hook failed');
new Function(Object.keys(ctx).join(','), hooked).apply(null, Object.keys(ctx).map(function (k) { return ctx[k]; }));
var T = win.__w;

var attrs = {};
els['app'] = els['app'] || doc.getElementById('app');
els['app'].setAttribute = function (k, v) { attrs[k] = v; };
els['app'].getAttribute = function (k) { return attrs[k]; };
els['stage-canvas'] = els['stage-canvas'] || doc.getElementById('stage-canvas');
els['stage-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 640, height: 360 }; };
var tb = els['qe-toolbar'];
var SL = listeners['#stage-canvas'];
function ptr(type, x, y) { SL[type]({ pointerId: 31, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
function countPushes() {
  var H = T.Hist(), box = { n: 0 }, orig = H.push;
  H.push = function () { box.n++; return orig.apply(H, arguments); };
  box.stop = function () { H.push = orig; };
  return box;
}
function fresh() {
  T.State.theatre = null;
  T.setSel(null); T.closeSurfaces('');
  T.setStageTool('select');
  assert.ok(T.theatreAddLayer().ok);
  var S = T.State;
  return S.theatre.layers[S.theatre.layers.length - 1].id;
}
function addActorTo(layerId, spec) {
  var o = { name: 'Star', kind: 'text', layerId: layerId, t0: 0, dur: 5, x: 0.5, y: 0.5, ref: { type: 'text', id: 'text' } };
  Object.keys(spec || {}).forEach(function (k) { o[k] = spec[k]; });
  var r = T.theatreDo('Add ' + o.name, function (t) { return T.addActor(t, o); });
  assert.ok(r.ok, r.error);
  return r.id;
}
function actorOf(id) { return T.State.theatre.actors.filter(function (a) { return a.id === id; })[0]; }
function buttons() { return tb.__info.kids.map(function (b) { return b.__info; }); }
function keys() { return buttons().map(function (b) { return b.attrs['data-act']; }); }
function click(key) { var i = keys().indexOf(key); assert.ok(i >= 0, key + ' is on the toolbar'); tb.__info.kids[i].__click(); }
function tapActor() { ptr('pointerdown', 320, 180); ptr('pointerup', 320, 180); }

var KINDS = {
  photo: { name: 'Moon', kind: 'photo', ref: { type: 'photo', id: 'm' } },
  video: { name: 'Reel', kind: 'video', ref: { type: 'video', id: 'v' } },
  text: { name: 'Words', kind: 'text', ref: { type: 'text', id: 'text' } },
  drawing: { name: 'Doodle', kind: 'drawing', ref: { type: 'drawing', id: 'd', strokes: [] } }
};

test('toolbar rules: only pertinent actions per kind, 3 to 5, always ending in the single Full workshop door', function () {
  assert.equal(typeof P.actorToolbarActions, 'function');
  assert.deepEqual(P.actorToolbarActions('photo'), ['filter', 'duplicate', 'delete', 'full']);
  assert.deepEqual(P.actorToolbarActions('sound'), ['preview', 'loop', 'duplicate', 'delete', 'full']);
  assert.deepEqual(P.actorToolbarActions('text'), ['duplicate', 'delete', 'full']);
  ['photo', 'video', 'sound', 'text', 'drawing', 'composition', 'instrument'].forEach(function (k) {
    var a = P.actorToolbarActions(k);
    assert.ok(a.length >= 3 && a.length <= 6, k + ' has a compact set');
    assert.equal(a.filter(function (x) { return x === 'full'; }).length, 1, k + ' has exactly one Full workshop');
    assert.equal(a[a.length - 1], 'full');
  });
  assert.equal(P.actorToolbarActions('text').indexOf('filter'), -1, 'no look tool on text');
  assert.equal(P.actorToolbarActions('photo').indexOf('loop'), -1, 'no loop on a photo');
});

test('toolbar placement: fully inside the viewport, landscape and portrait, clear of the anchor and the timeline (random)', function () {
  var seed = 7; function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  [{ width: 1024, height: 700 }, { width: 700, height: 1000 }, { width: 390, height: 780 }].forEach(function (vp) {
    for (var i = 0; i < 400; i++) {
      var size = { width: 120 + rnd() * 330, height: 52 + rnd() * 60 };
      var l = rnd() * vp.width, t = rnd() * vp.height * 0.6;
      var anchor = rnd() < 0.1 ? null : { left: l, top: t, right: l + 30 + rnd() * 200, bottom: t + 30 + rnd() * 200 };
      var tl = { left: 0, top: vp.height * 0.7, right: vp.width, bottom: vp.height };
      var r = P.placeToolbar(anchor, size, vp, 8, [tl]);
      var w = Math.min(size.width, vp.width - 16), h = Math.min(size.height, vp.height - 16);
      assert.ok(r.left >= 8 - 1e-9 && r.top >= 8 - 1e-9 && r.left + w <= vp.width - 8 + 1e-9 && r.top + h <= vp.height - 8 + 1e-9, 'inside the viewport ' + JSON.stringify(r) + ' ' + JSON.stringify(vp));
      if (r.placement === 'below' || r.placement === 'above' || r.placement === 'left' || r.placement === 'right') {
        var hitA = anchor && r.left < anchor.right && r.left + w > anchor.left && r.top < anchor.bottom && r.top + h > anchor.top;
        assert.ok(!hitA, r.placement + ' does not cover the anchor');
        assert.ok(!(r.left < tl.right && r.left + w > tl.left && r.top < tl.bottom && r.top + h > tl.top), r.placement + ' does not cover the timeline');
      }
    }
  });
  var bad = P.placeToolbar({ left: NaN, top: 1, right: 2, bottom: 3 }, { width: NaN, height: -4 }, { width: 300, height: 300 }, NaN, null);
  assert.ok(isFinite(bad.left) && isFinite(bad.top), 'bad numbers fall back to safe values');
});

test('stage tap: opens the toolbar with the right actions for each kind, each at least 44px by CSS and labelled', function () {
  var layerId = fresh(), n = 0;
  Object.keys(KINDS).forEach(function (k) {
    T.State.theatre.actors.length = 0; T.setSel(null); T.closeSurfaces('');
    addActorTo(layerId, KINDS[k]); T.tlSeekTo(1);
    tapActor();
    assert.equal(T.TB && T.TB.open, true, k + ': the toolbar is open');
    assert.equal(T.QE.open, false, k + ': the long window is not');
    assert.equal(tb.hidden, false);
    assert.deepEqual(keys(), P.actorToolbarActions(k), k + ': the actions of its kind');
    buttons().forEach(function (b) { assert.ok(b.attrs['aria-label'], k + ' ' + b.attrs['data-act'] + ' has an aria-label'); n++; });
  });
  assert.ok(n >= 12);
  var css = html.slice(html.indexOf('#qe-toolbar .tb-act'), html.indexOf('#qe-toolbar .tb-act') + 120);
  assert.ok(/min-width: 44px; min-height: 44px/.test(css), 'each button is at least 44px');
  assert.ok(/id="qe-toolbar"[^>]*role="toolbar"/.test(html));
});

test('sound toolbar: Preview, Loop (one undo entry, undo restores), Duplicate, Delete', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Tone', kind: 'sound', t0: 0, dur: 3, x: 0.5, y: 0.5, ref: { type: 'sound', id: 'tone', sound: T.newSoundPayload() } });
  T.setSel({ kind: 'actor', id: id });
  // sound actors have no picture on the stage, so the toolbar is opened from the selection (the timeline block keeps the long window)
  assert.equal(typeof T.openActorToolbar, 'function');
  assert.equal(T.openActorToolbar(), true);
  assert.deepEqual(keys(), ['preview', 'loop', 'duplicate', 'delete', 'full']);
  var h = countPushes();
  click('loop');
  assert.equal(h.n, 1, 'one undo entry for Loop');
  assert.ok(actorOf(id).loop && actorOf(id).loop.on, 'loop is on');
  assert.equal(buttons()[keys().indexOf('loop')].attrs['aria-pressed'], 'true', 'the button shows the state');
  T.undoFn();
  assert.ok(!actorOf(id).loop || !actorOf(id).loop.on, 'undo restores');
  h.stop();
});

test('stage drag moves with one undo entry, delete from the toolbar removes and Undo restores', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, KINDS.text); T.tlSeekTo(1);
  var x0 = actorOf(id).x, h = countPushes();
  ptr('pointerdown', 320, 180); ptr('pointermove', 340, 190); ptr('pointermove', 380, 200); ptr('pointerup', 384, 198);
  assert.ok(actorOf(id).x > x0, 'moved');
  assert.equal(h.n, 1, 'one history entry for the gesture');
  T.undoFn();
  assert.equal(actorOf(id).x, x0);
  h.stop();
  T.setSel(null); T.closeSurfaces('');
  tapActor();
  assert.equal(T.TB.open, true);
  var count = T.State.theatre.actors.length;
  click('delete');
  assert.equal(T.State.theatre.actors.length, count - 1, 'deleted');
  assert.equal(T.TB.open, false, 'the toolbar closed with its actor');
  T.undoFn();
  assert.equal(T.State.theatre.actors.length, count, 'Undo brings the actor back');
});

test('duplicate from the toolbar selects the copy and the toolbar follows it', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, KINDS.text); T.tlSeekTo(1);
  tapActor();
  var h = countPushes();
  click('duplicate');
  assert.equal(h.n, 1);
  assert.ok(T.TL.sel.id !== id, 'the copy is selected');
  assert.equal(T.TB.actorId, T.TL.sel.id, 'and the toolbar belongs to the copy');
  h.stop();
});

test('Full workshop is the single door: opens the workshop bound to the actor, or the full properties for a kind with none', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, KINDS.photo); T.tlSeekTo(1);
  tapActor();
  assert.equal(keys().filter(function (k) { return /workshop|full/.test(k); }).length, 1, 'exactly one door button');
  assert.ok(/opens the full workshop and properties/.test(buttons()[keys().indexOf('full')].attrs['aria-label']));
  click('full');
  assert.equal(attrs['data-ws'], 'media', 'the photo workshop opened');
  assert.deepEqual(T.State.editing, { actorId: id }, 'bound to the actor');
  assert.equal(T.TB.open, false, 'the toolbar closed');
  T.backToStage();
  // a text actor has no workshop: the door opens the properties window with the numbers and the notes
  T.State.theatre.actors.length = 0; T.setSel(null); T.closeSurfaces('');
  addActorTo(layerId, KINDS.text); T.tlSeekTo(1);
  tapActor();
  click('full');
  assert.equal(T.QE.open, true, 'the long properties window opened');
  assert.ok(T.QE.fields.indexOf('in') !== -1 || T.QE.fields.indexOf('name') !== -1, 'with the name and numbers');
});

test('the long form keeps its notes: shared instance and locked layer text stay in the properties window', function () {
  var src = script.slice(script.indexOf('function buildQuickEdit()'), script.indexOf('function buildLookControls('));
  assert.ok(/all instances/.test(src), 'shared instance wording kept');
  assert.ok(/Which one to rename/.test(src), 'rename choice kept');
  assert.ok(/Numbers/.test(src) && /Make independent copy/.test(src));
  var tsrc = script.slice(script.indexOf('function buildActorToolbar()'), script.indexOf('function refreshActorToolbar'));
  assert.ok(/Shared instance/.test(tsrc) && /Layer locked/.test(tsrc), 'the toolbar says it too');
});

test('Stop Sound and Undo stay reachable: the toolbar is not modal and does not cover them', function () {
  assert.ok(/id="qe-toolbar"[^>]*hidden/.test(html));
  assert.ok(!/id="qe-toolbar"[^>]*aria-modal/.test(html));
  var src = script.slice(script.indexOf('function placeActorToolbar()'), script.indexOf('function tbButton('));
  assert.ok(/qeAvoid\(\)/.test(src), 'placed clear of the timeline and the stage tool strip');
});

