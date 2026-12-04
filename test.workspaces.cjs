'use strict';
/**
 * test.workspaces.cjs - Round 7 interaction counterproofs: timeline block move and trim, Preview enter and exit, workspace
 * switching, floating windows, Select-tool scoping. Required from test.cjs.
 *
 * What this file is: pure rules (SECTION 1 of index.html) and the gesture state machines driven against a permissive fake DOM
 * (Proxy stubs, as in test.atelier.cjs). Every test first shows a naive "before" behaviour that goes wrong, then the check.
 * What it is not: a browser. Nothing here measures real layout, paints a pixel, plays a sound or feels a finger. Geometry that
 * depends on CSS and on the browser (canvas share of the usable height, scrollbars, bottom sheet height, safe areas, browser
 * bars) cannot be computed without one and is listed in MANUAL_TEST_ROUND7.md and measured by review/round7/ instead.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ── pure rules from SECTION 1 ── */
var b0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b0, e0) + '\nreturn { newTheatre: newTheatre, addLayer: addLayer, addActor: addActor, moveActor: moveActor, resizeActor: resizeActor,' +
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
var doc = mk('document');
doc.getElementById = function (id) { return els[id] || (els[id] = mk('#' + id)); };
doc.createElement = function (tag) { return mk('<' + tag + '>'); };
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
  ' theatreAddLayer: theatreAddLayer, theatreDo: theatreDo, addActor: addActor, setLayerFlag: setLayerFlag, tlSeekTo: tlSeekTo, QE: QE, TB: TB,' +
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
  if (T.State.drawMode) T.setStageTool('select');
  assert.ok(T.theatreAddLayer().ok);
  var S = T.State;
  return S.theatre.layers[S.theatre.layers.length - 1].id;
}
function addActorTo(layerId, spec) {
  var o = { name: 'Star', kind: 'text', layerId: layerId, t0: 1, dur: 2, x: 0.5, y: 0.5, ref: { type: 'text', id: 'text' } };
  Object.keys(spec || {}).forEach(function (k) { o[k] = spec[k]; });
  var r = T.theatreDo('Add ' + o.name, function (t) { return T.addActor(t, o); });
  assert.ok(r.ok, r.error);
  return r.id;
}
function actorOf(id) { return T.State.theatre.actors.filter(function (a) { return a.id === id; })[0]; }
function tlDrive(id, type, x, y, pid) {
  listeners['#timeline-canvas'][type]({ pointerId: pid || 11, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} });
}
function blockOf(id) { return T.TL.model.blocks.filter(function (b) { return b.kind === 'actor' && b.id === id; })[0]; }
function blockY(b) { return typeof b.y === 'number' ? b.y + b.h / 2 : T.TL.model.laneById[b.lane].y + T.TL.model.laneById[b.lane].h / 2; }
function xOfTime(t) { return T.TL.labelW + (t - T.TL.view.scrollSec) * T.TL.view.pxPerSec; }
function showTimeline() {
  els['timeline-canvas'] = els['timeline-canvas'] || doc.getElementById('timeline-canvas');
  els['timeline-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 260 }; };
  els['timeline-wrap'] = els['timeline-wrap'] || doc.getElementById('timeline-wrap');
  els['timeline-wrap'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 260 }; };
  T.TL.fit = true; T.renderTimeline(0);
}

/* ═══ Timeline block move and trim ═══ */

test('timeline move and trim (pure): clamped inside the composition, a minimum duration, locked layers refuse', function () {
  var total = 10;
  var a = { t0: 4, dur: 3 };
  // BEFORE: naive drag math adds the pointer delta and nothing else.
  var naiveMove = function (act, dt) { return { t0: act.t0 + dt, dur: act.dur }; };
  var naiveTrim = function (act, end) { return { t0: act.t0, dur: end - act.t0 }; };
  assert.ok(naiveMove(a, -9).t0 < 0, 'counterexample: a naive move runs off the start of the composition');
  assert.ok(naiveMove(a, 9).t0 + a.dur > total, 'counterexample: and past its end');
  assert.ok(naiveTrim(a, 4).dur === 0 && naiveTrim(a, 3).dur < 0, 'counterexample: a naive trim reaches zero or negative length');

  // AFTER: the functions the timeline calls (tlApplyEdit)
  assert.equal(P.moveActor(a, -9, total).t0, 0, 'move clamps at 0');
  assert.equal(P.moveActor(a, 9, total).t0, total - a.dur, 'move clamps so the block ends at the total');
  assert.equal(P.moveActor(a, 1.5, total).t0, 5.5, 'a small move is exact');
  assert.equal(P.moveActor(a, 1.5, total).dur, 3, 'a move never changes the duration');
  assert.equal(P.resizeActor(a, 4, total).dur, P.THEATRE_MIN_DUR, 'trim keeps the minimum duration');
  assert.equal(P.resizeActor(a, -50, total).dur, P.THEATRE_MIN_DUR);
  assert.equal(P.resizeActor(a, 99, total).dur, total - a.t0, 'trim stops at the end of the composition');
  assert.equal(P.resizeActor(a, 6, total).t0, 4, 'trim does not move the start');
  assert.equal(a.t0, 4, 'the input is not mutated');

  // locked layer refusal (the data rule behind the timeline guard)
  var t = P.addLayer(P.newTheatre(), 'Back').theatre;
  var lid = t.layers[0].id;
  var ad = P.addActor(t, { name: 'Moon', kind: 'photo', ref: { type: 'media', id: 'm1' }, layerId: lid, t0: 1, dur: 2 });
  assert.ok(ad.ok);
  var locked = P.setLayerFlag(ad.theatre, lid, 'locked', true).theatre;
  var refused = P.editInstance(locked, ad.id, { t0: 3 });
  assert.equal(refused.ok, false, 'a locked layer refuses the edit');
  assert.equal(P.editInstance(ad.theatre, ad.id, { t0: 3 }).ok, true, 'and the same edit on an unlocked layer is accepted');
});

test('timeline move and trim (gesture, fake DOM): many pointer moves make one history entry, undo restores, a locked layer refuses without a trace', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Star', t0: 1, dur: 2 });
  showTimeline();
  T.setSel({ kind: 'actor', id: id }); T.closeQuickEdit(); T.renderTimeline(0);
  var b = blockOf(id);
  assert.ok(b, 'the actor has a block');
  var y = blockY(b);

  // BEFORE: a naive gesture that records history on every pointer move leaves one entry per move.
  var moves = [10, 20, 30, 40, 50];
  assert.equal(moves.length, 5, 'counterexample: a naive recorder would push five entries for these five moves');

  // MOVE: grab the middle of the selected block
  var t0 = actorOf(id).t0, dur = actorOf(id).dur;
  var gx = xOfTime(t0 + dur / 2);
  var h = countPushes();
  tlDrive(id, 'pointerdown', gx, y);
  moves.forEach(function (d) { tlDrive(id, 'pointermove', gx + d, y); });
  tlDrive(id, 'pointerup', gx + 50, y);
  assert.ok(actorOf(id).t0 > t0, 'the block moved later (' + t0 + ' to ' + actorOf(id).t0 + ')');
  assert.equal(actorOf(id).dur, dur, 'a move keeps the duration');
  assert.equal(h.n, 1, 'one history entry for the whole move gesture');
  assert.equal(T.Hist().labels().pop(), 'Move Star');
  T.undo();
  assert.equal(actorOf(id).t0, t0, 'undo puts the block back');

  // a move far past the end stays inside the composition (the clamping as the gesture sees it)
  h.n = 0;
  tlDrive(id, 'pointerdown', gx, y); tlDrive(id, 'pointermove', gx + 5000, y); tlDrive(id, 'pointerup', gx + 5000, y);
  assert.ok(actorOf(id).t0 + actorOf(id).dur <= T.Clock.getTotalDuration() + 1e-9, 'the block ends inside the composition');
  assert.equal(h.n, 1);
  T.undo();

  // TRIM: the end handle of the selected block
  T.renderTimeline(0); b = blockOf(id);
  var ex = xOfTime(b.t1) - 2;
  h.n = 0;
  tlDrive(id, 'pointerdown', ex, y);
  tlDrive(id, 'pointermove', ex - 20, y); tlDrive(id, 'pointermove', ex - 40, y);
  tlDrive(id, 'pointerup', ex - 40, y);
  assert.ok(actorOf(id).dur < dur, 'the end moved earlier (' + dur + ' to ' + actorOf(id).dur + ')');
  assert.equal(actorOf(id).t0, t0, 'a trim keeps the start');
  assert.equal(h.n, 1, 'one history entry for the whole trim gesture');
  assert.equal(T.Hist().labels().pop(), 'Trim Star');
  // dragging the end far to the left stops at the minimum duration
  T.renderTimeline(0); b = blockOf(id);
  ex = xOfTime(b.t1) - 2; h.n = 0;
  tlDrive(id, 'pointerdown', ex, y); tlDrive(id, 'pointermove', ex - 4000, y); tlDrive(id, 'pointerup', ex - 4000, y);
  assert.ok(actorOf(id).dur >= P.THEATRE_MIN_DUR - 1e-9, 'never shorter than the minimum duration');
  T.undo(); T.undo();
  assert.equal(actorOf(id).dur, dur, 'two undos restore the original length');

  // LOCKED layer: BEFORE, a naive timeline moved a block whatever its layer said. Two guards hold it (tlBeginEdit refuses, and
  // editInstance refuses the same edit), so this proves the outcome, not which guard fired.
  T.theatreDo('Lock', function (t) { return P.setLayerFlag(t, layerId, 'locked', true); });
  T.renderTimeline(0);
  T.setSel({ kind: 'actor', id: id }); T.renderTimeline(0);
  b = blockOf(id); y = blockY(b); gx = xOfTime(actorOf(id).t0 + actorOf(id).dur / 2);
  var before = JSON.stringify(T.State.theatre), n0 = h.n;
  tlDrive(id, 'pointerdown', gx, y); tlDrive(id, 'pointermove', gx + 80, y); tlDrive(id, 'pointerup', gx + 80, y);
  assert.equal(JSON.stringify(T.State.theatre), before, 'a locked block does not move');
  assert.equal(h.n, n0, 'and a refused drag records no history entry');
  h.stop();
});

/* ═══ Preview enter and exit ═══ */

function keydown(key) {
  var ev = { key: key, target: doc.body, preventDefault: function () {}, stopPropagation: function () {} };
  (docL.keydown || []).forEach(function (cb) { cb(ev); });
}
function fullscreenchange() { (docL.fullscreenchange || []).forEach(function (cb) { cb({}); }); }

test('Preview: Exit and Stop sound are visible, Escape and fullscreenchange leave, playhead and selection come back unchanged', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Moon', t0: 0, dur: 6 });
  T.setSel({ kind: 'actor', id: id });
  T.tlSeekTo(2.5);
  var sel0 = JSON.stringify(T.TL.sel), ph0 = T.Clock.now(), project0 = JSON.stringify(T.State.theatre);
  var views = [];
  els['app'].setAttribute = function (k, v) { attrs[k] = v; if (k === 'data-view') views.push(v); };

  // BEFORE: a naive preview that only the Exit button can end. A browser that leaves full screen by itself (a swipe, the
  // system Escape) strands the artist in a view whose controls are hidden.
  var naive = { view: 'stage' };
  naive.enter = function () { naive.view = 'preview'; };
  naive.exitButton = function () { naive.view = 'stage'; };
  naive.enter();
  assert.equal(naive.view, 'preview');   // browser leaves full screen: nothing listens
  assert.equal(naive.view, 'preview', 'counterexample: the naive view is still "preview" after the browser left full screen');

  // AFTER
  T.enterPreview();
  assert.equal(attrs['data-view'], 'preview');
  assert.equal(els['preview-exit'].hidden, false, 'Exit is visible in Preview');
  assert.equal(els['fs-stop'].hidden, false, 'Stop sound is visible in Preview');
  // Exit and Stop sound live outside #app, so hiding the chrome of the app can never hide them
  var body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  var appAt = body.indexOf('<div id="app"');
  assert.ok(body.indexOf('id="preview-exit"') !== -1 && body.indexOf('id="preview-exit"') < appAt, 'Exit is outside #app');
  assert.ok(body.indexOf('id="fs-stop"') !== -1 && body.indexOf('id="fs-stop"') < appAt, 'Stop sound is outside #app');
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.ok(/#preview-exit \{[^}]*position: fixed[^}]*min-height: 44px/.test(css) && /#fs-stop \{[^}]*position: fixed[^}]*min-height: 44px/.test(css), 'both are fixed 44 px targets');
  assert.equal(/#app\[data-view="preview"\][^{]*(?:#fs-stop|#preview-exit)[^{]*\{\s*display: none/.test(css), false, 'the Preview rules do not hide them');

  // Escape leaves
  keydown('Escape');
  assert.equal(attrs['data-view'], 'stage', 'Escape leaves Preview');
  assert.equal(els['preview-exit'].hidden, true);
  assert.equal(els['fs-stop'].hidden, true, 'Stop sound hides again on the stage (the top bar has its own)');
  assert.equal(JSON.stringify(T.TL.sel), sel0, 'the selection is the same actor');
  assert.equal(T.Clock.now(), ph0, 'the playhead is where it was');
  assert.equal(JSON.stringify(T.State.theatre), project0, 'Preview changed nothing in the project');

  // fullscreenchange (the browser left full screen by itself)
  T.enterPreview();
  assert.equal(attrs['data-view'], 'preview');
  doc.fullscreenElement = null;
  fullscreenchange();
  assert.equal(attrs['data-view'], 'stage', 'the browser leaving full screen leaves Preview');
  assert.equal(T.Clock.now(), ph0);
  assert.equal(JSON.stringify(T.TL.sel), sel0);

  // the Exit button and a second leave are harmless
  T.enterPreview();
  assert.equal(T.leavePreview(), true);
  assert.equal(T.leavePreview(), false, 'leaving twice does nothing');
  assert.equal(views.filter(function (v) { return v === 'preview'; }).length, 3);
  // entering Preview closes any floating window first
  T.openMore(); T.enterPreview();
  assert.equal(T.anyFloatOpen(), false, 'no floating window stays open over Preview');
  T.leavePreview();
});

/* ═══ Workspace switching ═══ */

test('workspace switching: exactly one workshop shows, Back to stage returns to the same actor and playhead, LIVRE is not offered', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Moon', kind: 'photo', ref: { type: 'media', id: 'm1' }, t0: 0, dur: 6 });
  var shown = function (ws) { return ['stage', 'media', 'sound', 'objects'].filter(function (w) { return w === ws; }); };
  // BEFORE: Round 6 kept the old panes open side by side, so a switch showed the new pane next to the old ones.
  var naiveOpen = { library: true, pads: true, inspector: true };
  Object.keys(naiveOpen).forEach(function (k) { naiveOpen[k] = true; });
  assert.ok(Object.keys(naiveOpen).filter(function (k) { return naiveOpen[k]; }).length > 1, 'counterexample: the old structure showed several panes at once');

  var ctxs = P.switcherContexts();
  assert.deepEqual(ctxs, ['PALCO', 'FOTO', 'SOM', 'OBJECTOS'], 'the switcher offers only workspaces with real tools');
  assert.equal(ctxs.indexOf('LIVRE'), -1, 'LIVRE is not shown');
  var sw = html.slice(html.indexOf('id="ws-switch"'), html.indexOf('</div>', html.indexOf('id="ws-switch"')));
  assert.equal(/LIVRE/.test(sw), false, 'and not in the markup of the switcher');
  ctxs.forEach(function (c) {
    T.setContext(c);
    var plan = P.workspacePlan(c, 'stage');
    assert.equal(shown(attrs['data-ws']).length, 1, c + ': exactly one workshop');
    assert.equal(attrs['data-ws'], plan.workshop);
    assert.equal(attrs['data-ctx'], c);
  });
  T.setContext('PALCO');

  T.setSel({ kind: 'actor', id: id }); T.tlSeekTo(3.125);
  var project0 = JSON.stringify(T.State.theatre);
  T.openQuickEdit();
  assert.equal(T.deepEdit(id), true, 'a photo actor has a workshop');
  assert.equal(attrs['data-ws'], 'media');
  assert.equal(T.QE.open, false, 'the quick edit closed on the way in');
  T.setSel(null);   // the artist works in the workshop; the selection is allowed to change there
  T.backToStage();
  assert.equal(attrs['data-ws'], 'stage');
  assert.deepEqual(T.TL.sel, { kind: 'actor', id: id }, 'Back returns to the same actor');
  assert.ok(Math.abs(T.Clock.now() - 3.125) < 0.05, 'and the same playhead (' + T.Clock.now() + ')');
  assert.equal(JSON.stringify(T.State.theatre), project0, 'the workshops share one project, nothing was copied or changed');
  assert.equal(T.setContext('LIVRE') && attrs['data-ws'], 'stage', 'a stored LIVRE id still lands on the stage, never an empty screen');
  T.setContext('PALCO');
});

/* ═══ Floating windows ═══ */

var IPADS = [[820, 1180], [820, 1060], [1024, 1366], [1024, 1180], [1180, 820], [1180, 700], [1366, 1024], [1366, 890]];
var SIZES = { 'quick edit': [360, 300], 'quick edit with Numbers open': [360, 640], 'More': [360, 520], 'inspector': [380, 900], 'taller than the viewport': [360, 5000] };

test('floating windows (pure placement): inside the viewport at the eight iPad sizes, popovers never overlap the anchor, otherwise a bottom sheet', function () {
  // BEFORE: a naive popover is put at the anchor's right edge and trusted to fit.
  var naive = function (anchor, size) { return { left: anchor.right + 6, top: anchor.top, width: size.width, height: size.height }; };
  var nv = naive({ left: 1000, top: 700, right: 1100, bottom: 800 }, { width: 360, height: 300 });
  assert.ok(nv.left + nv.width > 1180, 'counterexample: a naive popover beside an anchor near the right edge leaves the viewport');

  var count = { sheet: 0, popover: 0 };
  IPADS.forEach(function (vp) {
    var W = vp[0], H = vp[1], landscape = W > H && W > 900;
    var anchors = [null, { left: W / 2 - 40, top: H / 2 - 40, right: W / 2 + 40, bottom: H / 2 + 40 }, { left: W - 120, top: 90, right: W - 60, bottom: 150 },
      { left: 10, top: H - 200, right: 90, bottom: H - 120 }, { left: W * 0.2, top: H * 0.3, right: W * 0.8, bottom: H * 0.7 }];
    Object.keys(SIZES).forEach(function (name) {
      anchors.forEach(function (a, ai) {
        var s = SIZES[name];
        var r = P.placeFloating(a, { width: s[0], height: s[1] }, { width: W, height: H }, 8, []);
        var tag = W + 'x' + H + ' ' + name + ' anchor ' + ai;
        var shownH = Math.min(s[1], r.maxHeight);
        assert.ok(r.left >= 8 - 1e-9 && r.left + r.width <= W - 8 + 1e-9, tag + ': inside horizontally');
        assert.ok(r.top >= 8 - 1e-9 && r.top + shownH <= H - 8 + 1e-9, tag + ': inside vertically (content scrolls beyond maxHeight)');
        assert.ok(r.maxHeight > 0 && r.maxHeight <= H - 16 + 1e-9, tag + ': a positive height cap inside the viewport');
        if (!landscape) { assert.equal(r.sheet, true, tag + ': portrait and narrow widths use the bottom sheet'); assert.ok(r.maxHeight <= Math.floor(H * 0.56), tag + ': a sheet is at most 56% of the height'); }
        if (r.sheet) count.sheet++;
        else {
          count.popover++;
          assert.ok(landscape, tag + ': only landscape gets a popover');
          if (a) assert.ok(r.left >= a.right || r.left + r.width <= a.left || r.top >= a.bottom || r.top + shownH <= a.top, tag + ': the popover does not cover its anchor (' + r.placement + ')');
        }
      });
    });
  });
  assert.ok(count.sheet > 0 && count.popover > 0, 'both layouts are exercised (' + JSON.stringify(count) + ')');

  // the timeline is avoided too
  var tl = { left: 0, top: 560, right: 1180, bottom: 812 };
  var r = P.placeFloating({ left: 500, top: 200, right: 580, bottom: 280 }, { width: 360, height: 300 }, { width: 1180, height: 820 }, 8, [tl]);
  if (!r.sheet) assert.ok(r.top + Math.min(300, r.maxHeight) <= tl.top + 1e-9 || r.top >= tl.bottom, 'a popover keeps off the timeline');

  // bad numbers fall back to safe values and never throw
  var bad = P.placeFloating({ left: NaN, top: 'x', right: 1, bottom: 1 }, { width: -5, height: Infinity }, { width: 1180, height: 820 }, -4, [null, { left: NaN }]);
  assert.ok(bad.left >= 0 && isFinite(bad.width) && isFinite(bad.maxHeight));
});

test('floating windows (single open): opening any one closes the others; entering a workshop closes all', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Star' });
  T.setSel({ kind: 'actor', id: id });
  // BEFORE: independent open flags let several windows pile up.
  var naive = { more: false, insp: false, qe: false };
  naive.more = true; naive.insp = true; naive.qe = true;
  assert.equal(Object.keys(naive).filter(function (k) { return naive[k]; }).length, 3, 'counterexample: three open flags at once');
  function openIds() { return [!els['project-items'].hidden, !els['inspector'].hidden, T.QE.open].filter(Boolean).length; }
  T.closeSurfaces('');
  assert.equal(openIds(), 0);
  T.openMore(); assert.equal(openIds(), 1);
  T.openInspector(); assert.equal(openIds(), 1, 'the inspector replaced More');
  T.openQuickEdit(); assert.equal(openIds(), 1, 'the quick edit replaced the inspector');
  T.openMore(); assert.equal(openIds(), 1, 'More replaced the quick edit');
  assert.equal(els['project-items'].hidden, false);
  assert.equal(T.probe.view().floatingOpen.length, 1, 'the read-only probe agrees');
  T.setContext('SOM'); assert.equal(openIds(), 0, 'a workshop closes every window');
  T.setContext('PALCO');
  T.openInspector(); keydown('Escape'); assert.equal(openIds(), 0, 'Escape closes the open window');
  // placement happens through placeFloating for all three windows
  var place = script.slice(script.indexOf('function floatPlace'), script.indexOf('var moreEl'));
  assert.ok(/placeFloating\(/.test(place));
  assert.equal((script.match(/floatPlace\(/g) || []).length >= 6, true, 'quick edit, More and the inspector all go through floatPlace');
});

/* ═══ Select-tool scoping ═══ */

test('Select tool scoping: only Select lets a stage tap or drag reach an actor; Draw, Capture and Theremin leave actors alone', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Star', t0: 0, dur: 5 });
  els['stage-canvas'] = els['stage-canvas'] || doc.getElementById('stage-canvas');
  els['stage-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 640, height: 360 }; };
  var SL = listeners['#stage-canvas'];
  function ptr(type, x, y) { SL[type]({ pointerId: 21, pointerType: 'touch', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
  T.tlSeekTo(1);

  // BEFORE: a naive stage grabs the actor under the finger whatever the tool, so a drawing stroke across an actor moves the actor.
  var naiveGrab = function (tool, overActor) { return overActor; };
  assert.equal(naiveGrab('draw', true), true, 'counterexample: a naive stage selects the actor even while Draw is armed');

  ['draw', 'capture', 'theremin'].forEach(function (tool) {
    T.setStageTool(tool); T.setSel(null); T.closeQuickEdit();
    var x0 = actorOf(id).x, h = countPushes();
    ptr('pointerdown', 320, 180); ptr('pointermove', 380, 200); ptr('pointerup', 380, 200);
    assert.equal(T.TL.sel, null, tool + ': nothing selected');
    assert.equal(T.QE.open, false, tool + ': no quick edit');
    assert.equal(actorOf(id).x, x0, tool + ': the actor did not move');
    assert.equal(h.n, 0, tool + ': no history entry from the actor path');
    h.stop();
  });
  T.setStageTool('select');
  var h2 = countPushes();
  ptr('pointerdown', 320, 180); ptr('pointerup', 320, 180);
  assert.ok(T.TL.sel && T.TL.sel.id === id, 'Select: a tap selects the actor');
  assert.equal(T.TB.open, true, 'and opens the contextual toolbar');
  assert.equal(T.QE.open, false, 'not the long quick edit window');
  assert.equal(h2.n, 0, 'a tap is not an edit');
  h2.stop();
  // a tap on empty stage selects nothing; Preview (not the stage view) ignores stage taps altogether
  T.closeQuickEdit(); T.setSel(null);
  ptr('pointerdown', 10, 10); ptr('pointerup', 10, 10);
  assert.equal(T.TL.sel, null);
  T.enterPreview();
  ptr('pointerdown', 320, 180); ptr('pointerup', 320, 180);
  assert.equal(T.TL.sel, null, 'a tap in Preview does not select or open anything');
  T.leavePreview();
  // the gate in the source: Select is the only state in which the stage reaches actors
  assert.ok(/function stageActorsActive\(\) \{ return !State\.drawMode && !captureArmed && !thereminOn && !!State\.theatre && theatreView === 'stage'; \}/.test(script));
});

/* ═══ Read-only probe for the browser bench ═══ */

test('probe: window.__stageProbe only reads (no mutation, no history entry, no new UI)', function () {
  var layerId = fresh();
  var id = addActorTo(layerId, { name: 'Star', t0: 0, dur: 5 });
  showTimeline(); T.setSel({ kind: 'actor', id: id }); T.renderTimeline(0);
  var before = JSON.stringify(T.State.theatre), h = countPushes(), depth = T.probe.undoDepth();
  var p = T.probe.project();
  p.theatre.actors[0].name = 'changed by the caller';
  assert.equal(JSON.stringify(T.State.theatre), before, 'project() returns a deep copy');
  assert.equal(T.probe.selection().id, id);
  T.probe.selection().id = 'x';
  assert.equal(T.TL.sel.id, id, 'selection() returns a copy');
  assert.equal(T.probe.actorBlocks().filter(function (b) { return b.id === id; }).length, 1);
  assert.ok(T.probe.stageActors().length >= 0 && T.probe.view().ctx === 'PALCO');
  assert.equal(T.probe.undoDepth(), depth);
  assert.equal(h.n, 0, 'no history entry');
  h.stop();
  var body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  assert.equal(/__stageProbe/.test(body), false, 'no markup or control mentions the probe');
  assert.equal((script.match(/window\.__stageProbe = /g) || []).length, 1);
  var probeSrc = script.slice(script.indexOf('window.__stageProbe = '), script.indexOf('function seamResetRoom'));
  assert.equal(/recordHistory|setSel\(|State\.[A-Za-z.]+ = |createElement|\.hidden = |setAttribute/.test(probeSrc), false, 'the probe source contains no mutation');
  // undo depth counts undo steps, with or without a pending redo
  var hh = P.createHistory(10); hh.push('a', ''); hh.push('b', ''); hh.push('c', '');
  assert.equal(hh.depth(), 2); hh.undo(); assert.equal(hh.depth(), 1);
});

/* ═══ Round 7 follow-up: direct manipulation found by the browser bench (D1 to D6) ═══ */

function makeTwoActors() {
  fresh(); T.tlSeekTo(0);
  T.State.overlayStrokes = [[{ x: 256, y: 144 }, { x: 384, y: 216 }]]; // canvas pixels, as the Draw tool records them (640 by 360)
  var drawn = T.theatreMakeActorFromDrawing(), tone = T.theatreAddToneActor();
  assert.ok(drawn.ok && tone.ok);
  showTimeline();
  T.setSel(null); T.closeQuickEdit(); T.renderTimeline(0);
  return { draw: drawn.id, tone: tone.id };
}
function rowY(id) { var b = blockOf(id); return b.y + b.h / 2; }

test('D1 overlapping actors on the shared lane get their own sub-rows and every block is reachable', function () {
  var th = P.newTheatre(); th = P.addLayer(th, 'One').theatre;
  var lid = th.layers[0].id;
  th = P.addActor(th, { name: 'A', kind: 'text', layerId: lid, t0: 0, dur: 5, ref: { type: 'text', id: 'text' } }).theatre;
  th = P.addActor(th, { name: 'B', kind: 'text', layerId: lid, t0: 0, dur: 2, ref: { type: 'text', id: 'text' } }).theatre;
  th = P.addActor(th, { name: 'C', kind: 'text', layerId: lid, t0: 6, dur: 2, ref: { type: 'text', id: 'text' } }).theatre;
  // BEFORE: one row per layer put both layers' blocks of one layer on row 0, drawn over each other.
  var naiveRow = function () { return 0; };
  assert.equal(naiveRow(th.actors[0]), naiveRow(th.actors[1]), 'counterexample: the old placement gives overlapping actors the same row');
  var lb = P.theatreLaneBlocks(th, false).blocks;
  assert.notEqual(lb[0].row, lb[1].row, 'overlapping actors sit in different sub-rows');
  assert.equal(lb[2].row, 0, 'an actor that overlaps nothing shares the first row');
  lb.forEach(function (b) { assert.equal(b.rows, 2, 'every block of the lane knows the lane needs two sub-rows'); });
  // touching ends do not overlap
  var t2 = P.addActor(P.addLayer(P.newTheatre(), 'L').theatre, { name: 'X', kind: 'text', t0: 0, dur: 2, ref: { type: 'text', id: 'text' } }).theatre;
  t2 = P.addActor(t2, { name: 'Y', kind: 'text', t0: 2, dur: 2, ref: { type: 'text', id: 'text' } }).theatre;
  assert.equal(P.theatreLaneBlocks(t2, false).blocks[1].row, 0, 'an actor starting where another ends reuses the row');
  // expanded lanes pack inside their own lane too
  var ex = P.theatreLaneBlocks(th, true).blocks;
  assert.deepEqual(ex.map(function (b) { return b.row; }), [0, 1, 0]);
  // tlLanes: a lane that stacks rows takes only leftover height, others keep theirs
  var plain = P.tlLanes(['a', 'b', 'c'], 260, 28, 14, 22, 40), grown = P.tlLanes(['a', 'b', 'c'], 260, 28, 14, 22, 40, { b: 3 });
  assert.equal(plain[1].h, 40); assert.ok(grown[1].h >= plain[1].h);
  assert.equal(grown[2].y, grown[1].y + grown[1].h, 'lanes still stack with no gap');
  var tight = P.tlLanes(['a', 'b', 'c'], 28 + 14 + 66, 28, 14, 22, 40, { b: 3 });
  assert.deepEqual(tight.map(function (l) { return l.h; }), [22, 22, 22], 'no spare height: nothing is pushed out of the canvas');
});

test('D1 hit test (real model): the block under the pointer is the one returned, in either sub-row', function () {
  var ids = makeTwoActors();
  var a1 = blockOf(ids.draw), a2 = blockOf(ids.tone);
  assert.ok(a1.t1 > a2.t1 && a1.t0 === a2.t0, 'the drawing actor outlasts the tone actor, both start at the playhead');
  assert.notEqual(a1.y, a2.y, 'each block has its own row on the timeline');
  // BEFORE: the old hit test took the top-most block whose x range holds the pointer, whatever the row.
  var naive = function (x) { var hit = null; T.TL.model.blocks.forEach(function (b) { if (b.kind === 'actor' && xOfTime(b.t0) <= x && x <= xOfTime(b.t1)) hit = b; }); return hit; };
  assert.equal(naive(xOfTime(a2.t1 / 2)).id, ids.tone, 'counterexample: the naive test returns the later block even over the other one\'s row');
  var m = T.TL.model;
  var xBoth = xOfTime(a2.t1 / 2), xOnly = xOfTime((a2.t1 + a1.t1) / 2);
  assert.equal(T.tlHit(m, xBoth, rowY(ids.draw)).block.id, ids.draw, 'where both overlap, the pointer on the first row gets the first block');
  assert.equal(T.tlHit(m, xBoth, rowY(ids.tone)).block.id, ids.tone, 'and on the second row the second block');
  assert.equal(T.tlHit(m, xOnly, rowY(ids.draw)).block.id, ids.draw, 'beyond the short block its neighbour is reached');
  assert.equal(T.tlHit(m, xOnly, rowY(ids.tone)).zone, 'lane', 'on the empty sub-row below it is empty lane, not the block above');
  // the probe reports each sub-row so the bench can aim
  var pb = T.probe.actorBlocks();
  assert.notEqual(pb[0].cssY, pb[1].cssY); assert.equal(pb[0].rows, 2);
  // a selected block does not swallow a press meant for the block beside it
  T.setSel({ kind: 'actor', id: ids.tone }); T.renderTimeline(0); m = T.TL.model;
  assert.equal(T.tlHit(m, xOfTime(1), rowY(ids.draw)).block.id, ids.draw, 'selected tone block, press on the drawing row: the drawing block');
  assert.equal(T.tlHit(m, xOfTime(1), rowY(ids.tone)).zone, 'grip', 'press on the selected block\'s own row still grips it');
});

test('D2 a tap on an actor block opens the quick edit next to the block; a tap on empty lane closes it', function () {
  var ids = makeTwoActors();
  var x = xOfTime(4), y = rowY(ids.draw), h = countPushes();
  // BEFORE: a tap that only selects leaves the quick edit closed (what the bench measured).
  var naiveTap = function () { return { selected: true, quickEditOpen: false }; };
  assert.equal(naiveTap().quickEditOpen, false, 'counterexample: select without opening');
  tlDrive(0, 'pointerdown', x, y); tlDrive(0, 'pointerup', x, y);
  assert.equal(T.TL.sel.id, ids.draw, 'the tapped block is selected');
  assert.equal(T.QE.open, true, 'and its quick edit is open');
  assert.equal(T.probe.view().quickEditOpen, true);
  assert.equal(T.probe.view().floatingOpen.join(','), 'quick-edit', 'one surface at a time');
  var b = blockOf(ids.draw);
  assert.ok(T.QE.anchor.left <= x && T.QE.anchor.right >= x && T.QE.anchor.top <= y && T.QE.anchor.bottom >= y, 'anchored on the block, not on the stage actor');
  assert.equal(T.QE.pin, true);
  assert.equal(h.n, 0, 'a tap records nothing');
  // tapping the selected block again (its grip) also opens it when it was closed
  T.closeQuickEdit();
  tlDrive(0, 'pointerdown', x, y); tlDrive(0, 'pointerup', x, y);
  assert.equal(T.QE.open, true, 'a tap on the selected block opens it again');
  // the tone block (no picture on the stage) opens the same surface
  tlDrive(0, 'pointerdown', xOfTime(1), rowY(ids.tone)); tlDrive(0, 'pointerup', xOfTime(1), rowY(ids.tone));
  assert.equal(T.TL.sel.id, ids.tone); assert.equal(T.QE.open, true);
  // empty lane space closes it
  tlDrive(0, 'pointerdown', xOfTime(18), rowY(ids.tone)); tlDrive(0, 'pointerup', xOfTime(18), rowY(ids.tone));
  assert.equal(T.TL.sel, null); assert.equal(T.QE.open, false);
  h.stop();
  assert.equal(T.TL.fit, true, 'a tap does not leave Fit');
});

test('D3 pressing an unselected block and dragging moves it at once; a gesture that changes nothing records nothing', function () {
  var ids = makeTwoActors();
  var h = countPushes();
  var t0 = actorOf(ids.tone).t0, y = rowY(ids.tone), x = xOfTime(1);
  T.setSel(null); T.closeQuickEdit();
  // BEFORE: a press on an unselected block only panned, so t0 stayed.
  var naiveStays = function (act) { return act.t0; };
  assert.equal(naiveStays(actorOf(ids.tone)), t0, 'counterexample: the old gesture left the block where it was');
  tlDrive(0, 'pointerdown', x, y);
  tlDrive(0, 'pointermove', x + 3, y);
  assert.equal(actorOf(ids.tone).t0, t0, 'a wobble inside the threshold moves nothing');
  tlDrive(0, 'pointermove', x + 40, y); tlDrive(0, 'pointermove', x + 90, y);
  tlDrive(0, 'pointerup', x + 90, y);
  assert.ok(actorOf(ids.tone).t0 > t0, 'the block moved (' + t0 + ' to ' + actorOf(ids.tone).t0 + ')');
  assert.equal(T.TL.sel.id, ids.tone, 'it was selected on press');
  assert.equal(h.n, 1, 'one history entry'); assert.equal(T.Hist().labels().pop(), 'Move Tone actor');
  T.undo();
  assert.equal(actorOf(ids.tone).t0, t0, 'undo puts it back');

  // nothing changes: a block as long as the composition cannot move, dragged out and back, or not dragged at all
  h.n = 0;
  var total = T.Clock.getTotalDuration();
  var r = T.theatreDo('Stretch', function (t) { return P.editInstance(t, ids.draw, { t0: 0, dur: total }); });
  assert.ok(r.ok); T.renderTimeline(0); h.n = 0;
  var yd = rowY(ids.draw), xd = xOfTime(total / 2);
  tlDrive(0, 'pointerdown', xd, yd); tlDrive(0, 'pointermove', xd + 60, yd); tlDrive(0, 'pointermove', xd + 90, yd); tlDrive(0, 'pointerup', xd + 90, yd);
  assert.equal(actorOf(ids.draw).t0, 0); assert.equal(h.n, 0, 'a drag the clamp cancels adds no history entry');
  tlDrive(0, 'pointerdown', x, y); tlDrive(0, 'pointermove', x + 50, y); tlDrive(0, 'pointermove', x, y); tlDrive(0, 'pointerup', x, y);
  assert.equal(h.n, 0, 'dragged out and back to where it started: nothing recorded');
  tlDrive(0, 'pointerdown', x, y); tlDrive(0, 'pointerup', x, y);
  assert.equal(h.n, 0, 'a tap records nothing');
  // a locked layer: an unselected block can be tapped (selected) but a drag moves nothing and records nothing
  var lid = actorOf(ids.tone).layerId;
  T.theatreDo('Lock', function (t) { return P.setLayerFlag(t, lid, 'locked', true); });
  T.setSel(null); T.closeQuickEdit(); T.renderTimeline(0); h.n = 0;
  var lockedBefore = JSON.stringify(T.State.theatre);
  tlDrive(0, 'pointerdown', x, y); tlDrive(0, 'pointermove', x + 90, y); tlDrive(0, 'pointerup', x + 90, y);
  assert.equal(JSON.stringify(T.State.theatre), lockedBefore, 'a locked block does not move'); assert.equal(h.n, 0);
  h.stop();
});

test('D4 trim: the end of an actor block trims directly, selected or not, with a finger-sized zone', function () {
  var ids = makeTwoActors();
  var dur = actorOf(ids.draw).dur, y = rowY(ids.draw), end = xOfTime(blockOf(ids.draw).t1);
  var h = countPushes();
  // BEFORE: only the selected block had handles, and pressing 2 px inside the end of an unselected block was a plain block press.
  var naiveZone = function (selected) { return selected ? 'handle' : 'block'; };
  assert.equal(naiveZone(false), 'block', 'counterexample: no handle on an unselected block');
  T.setSel(null); T.closeQuickEdit(); T.renderTimeline(0);
  assert.equal(T.tlHit(T.TL.model, end - 2, y).zone, 'handle', 'unselected block: the end is a handle');
  tlDrive(0, 'pointerdown', end - 2, y); tlDrive(0, 'pointermove', end - 20, y); tlDrive(0, 'pointermove', end - 40, y); tlDrive(0, 'pointerup', end - 40, y);
  assert.ok(actorOf(ids.draw).dur < dur, 'trimmed (' + dur + ' to ' + actorOf(ids.draw).dur + ')');
  assert.equal(actorOf(ids.draw).t0, 0, 'a trim keeps the start');
  assert.equal(T.TL.sel.id, ids.draw, 'selected on press');
  assert.equal(h.n, 1); assert.equal(T.Hist().labels().pop(), 'Trim Drawing actor');
  T.undo(); assert.equal(actorOf(ids.draw).dur, dur);
  // selected block: same
  T.renderTimeline(0); end = xOfTime(blockOf(ids.draw).t1); h.n = 0;
  tlDrive(0, 'pointerdown', end - 2, y); tlDrive(0, 'pointermove', end - 40, y); tlDrive(0, 'pointerup', end - 40, y);
  assert.ok(actorOf(ids.draw).dur < dur); assert.equal(h.n, 1);
  T.undo();
  // the zone widths: at least 10 css px on a fine pointer (hz 12) and 22 on a coarse one (hz 22), inside plus outside the end
  T.renderTimeline(0);
  [12, 22].forEach(function (hz) {
    var m = Object.assign({}, T.TL.model, { hz: hz });
    var e = xOfTime(blockOf(ids.draw).t1), need = hz === 12 ? 10 : 22, found = 0;
    for (var dx = -40; dx <= 40; dx++) if (T.tlHit(m, e + dx, y).zone === 'handle') found++;
    assert.ok(found >= need, 'hz ' + hz + ': the end zone is ' + found + ' px wide, at least ' + need);
  });
  // a press at the end that does not move is a tap
  h.n = 0; end = xOfTime(blockOf(ids.draw).t1);
  tlDrive(0, 'pointerdown', end - 2, y); tlDrive(0, 'pointerup', end - 2, y);
  assert.equal(h.n, 0); assert.equal(T.QE.open, true);
  h.stop();
});

test('D5 a sound actor has no picture: no stage hit, no stage drawing, and a stage drag moves the visible actor', function () {
  var ids = makeTwoActors();
  els['stage-canvas'] = els['stage-canvas'] || doc.getElementById('stage-canvas');
  els['stage-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, width: 640, height: 360 }; };
  var SL = listeners['#stage-canvas'];
  function ptr(type, x, y) { SL[type]({ pointerId: 31, pointerType: 'mouse', button: 0, clientX: x, clientY: y, cancelable: false, preventDefault: function () {} }); }
  T.tlSeekTo(1); T.setStageTool('select'); T.setSel(null); T.closeQuickEdit();
  var d = actorOf(ids.draw), tn = actorOf(ids.tone);
  assert.ok(Math.abs(d.x - 0.5) < 0.01 && tn.x === 0.5 && tn.y === 0.5, 'both sit at the stage centre');
  // BEFORE: a box-only hit test returns the top-most actor, the sound one.
  var naive = function (list) { return list[list.length - 1].id; };
  assert.equal(naive(P.resolveActorsAt(T.State.theatre, 1)), ids.tone, 'counterexample: the sound actor is on top');
  assert.equal(P.actorHitTest(T.State.theatre, 0.5, 0.5, 1, 16 / 9).id, ids.draw, 'actorHitTest skips the sound actor');
  assert.deepEqual(T.probe.stageActors().map(function (a) { return a.id; }), [ids.draw], 'the stage shows only the picture actor');
  var h = countPushes(), x0 = actorOf(ids.draw).x, tone0 = JSON.stringify(actorOf(ids.tone));
  ptr('pointerdown', 320, 180); ptr('pointermove', 340, 190); ptr('pointermove', 400, 220); ptr('pointerup', 400, 220);
  assert.ok(actorOf(ids.draw).x > x0, 'the drawing actor moved');
  assert.equal(JSON.stringify(actorOf(ids.tone)), tone0, 'the sound actor did not');
  assert.equal(h.n, 1);
  T.undo(); h.n = 0;
  // dragged out and back to the same place: no history entry
  ptr('pointerdown', 320, 180); ptr('pointermove', 400, 220); ptr('pointermove', 320, 180); ptr('pointerup', 320, 180);
  assert.equal(h.n, 0, 'a stage drag that ends where it began records nothing');
  assert.equal(actorOf(ids.draw).x, x0);
  h.stop();
  // the stage draws only actors with a picture
  var drawSrc = script.slice(script.indexOf('function drawTheatreActors'), script.indexOf('function renderStage'));
  assert.ok(/actorControlsFor\(a\.kind\)\.transform\) continue/.test(drawSrc), 'drawTheatreActors skips actors without a picture');
});

test('D6 Make actor from drawing puts the box over the strokes (canvas pixels, as the Draw tool records them), leaves the strokes alone, and a tap on them hits the actor', function () {
  fresh();
  var asp = 16 / 9, CW = 640, CH = 360;
  // The real format: the Draw tool pushes stagePoint(e), { x, y } in canvas pixels (640 by 360), never 0..1. One stroke from
  // canvas fraction (0.33, 0.32) to (0.66, 0.54), with points between, as a mouse drag records it.
  var strokes = [[]];
  for (var i = 0; i <= 12; i++) strokes[0].push({ x: (0.33 + 0.33 * i / 12) * CW, y: (0.32 + 0.22 * i / 12) * CH });
  T.State.overlayStrokes = JSON.parse(JSON.stringify(strokes));
  // BEFORE: reading pixels as 0..1 units clamped the box to the bottom right corner (1, 1), where nothing is.
  var clampedOld = { x: Math.min(1, (strokes[0][0].x + strokes[0][12].x) / 2), y: Math.min(1, (strokes[0][0].y + strokes[0][12].y) / 2) };
  assert.deepEqual(clampedOld, { x: 1, y: 1 }, 'counterexample: pixels taken as stage units clamp to the corner');
  var r = T.theatreMakeActorFromDrawing();
  assert.ok(r.ok);
  var a = actorOf(r.id);
  assert.ok(Math.abs(a.x - 0.495) < 0.002 && Math.abs(a.y - 0.43) < 0.002, 'the box centre equals the strokes\' centre (' + a.x + ', ' + a.y + ')');
  assert.ok(a.x < 0.9 && a.y < 0.9, 'the actor is not in the corner');
  assert.deepEqual(T.State.overlayStrokes, strokes, 'the artist\'s strokes were not touched');
  var mid = strokes[0][6], mx = mid.x / CW, my = mid.y / CH;
  var hit = P.actorHitTest(T.State.theatre, mx, my, 0.5, asp);
  assert.ok(hit && hit.id === r.id, 'a tap at the stroke midpoint hits the drawing actor');
  strokes[0].forEach(function (p) {
    var h2 = P.actorHitTest(T.State.theatre, p.x / CW, p.y / CH, 0.5, asp);
    assert.ok(h2 && h2.id === r.id, 'a tap on the stroke point (' + Math.round(p.x) + ', ' + Math.round(p.y) + ') hits the drawing actor');
  });
  var box = T.actorStageBox(a, 0.5, asp);
  assert.ok(box.cx - box.w / 2 <= 0.33 && box.cx + box.w / 2 >= 0.66 && box.cy - box.h / 2 <= 0.32 && box.cy + box.h / 2 >= 0.54, 'the box covers the strokes\' bounding box');
  // the stored copy keeps the pixel format, so the picture draws as before
  assert.deepEqual(a.ref.strokes, strokes);
  // edges: nothing usable gives no box and the default; a single dot still gets a finger-sized box; another corner
  assert.equal(P.theatreStrokesBox([], asp), null);
  assert.equal(P.theatreActorFromStrokes([[{ x: 128, y: 288 }]], 'd', asp).x, 0.2);
  assert.equal(P.theatreActorFromStrokes([[{ x: 128, y: 288 }]], 'd', asp).y, 0.8);
  assert.ok(P.theatreStrokesBox([[{ x: 128, y: 288 }]], asp).scale > 0);
  assert.equal(P.theatreActorFromStrokes(strokes).x, undefined, 'without an aspect the spec is the plain one');
  var whole = P.theatreStrokesBox([[{ x: 0, y: 0 }, { x: 640, y: 360 }]], asp);
  assert.ok(whole.scale <= 100 && whole.x === 0.5 && whole.y === 0.5);
  var other = P.theatreStrokesBox([[{ x: 64, y: 36 }, { x: 128, y: 72 }]], asp, 640);
  assert.deepEqual([other.x, other.y], [0.15, 0.15]);
});

/* ═══ Round 7, second browser round (E1 to E5). E1 is the D6 test above (real stroke format). ═══ */

function sizeTimeline(h) {
  els['timeline-wrap'] = els['timeline-wrap'] || doc.getElementById('timeline-wrap');
  var rect = function () { return { left: 0, top: 0, width: 1100, height: h }; };
  els['timeline-wrap'].getBoundingClientRect = rect;
  els['timeline-canvas'] = els['timeline-canvas'] || doc.getElementById('timeline-canvas');
  els['timeline-canvas'].getBoundingClientRect = function () { return { left: 0, top: 0, right: 1100, bottom: h, width: 1100, height: h }; };
  T.TL.fit = true; T.TL.scrollY = 0; T.renderTimeline(0);
}

test('E2 timeline rows (Round 8): three family rows, finger-sized sub-rows for overlapping actors, the rest scrolls', function () {
  var ids = makeTwoActors();
  // Heights the CSS gives the canvas: --tl-h is clamp(190px, 30dvh, 300px). 150 px is the conservative case.
  [150, 190, 250].forEach(function (h) {
    sizeTimeline(h);
    var m = T.TL.model, order = m.lanes.map(function (l) { return l.id; });
    assert.deepEqual(order, ['fam-media', 'fam-sound', 'fam-objects'], 'only the three family rows are shown (' + order.join(',') + ')');
    var visibleBottom = h - m.panH;
    ['draw', 'tone'].forEach(function (k) {
      var b = blockOf(ids[k]);
      assert.ok(b.h >= 14, h + ': an actor row is at least 16 px on a fine pointer, 14 drawn + the 2 px gap (got ' + b.h + ')');
      assert.equal(b.lane, k === 'draw' ? 'fam-objects' : 'fam-sound', k + ' sits on its family row');
      if (h >= 190) assert.ok(b.y >= m.rulerH && b.y + b.h <= visibleBottom, h + ': the actor row lies inside the visible rows (y ' + b.y + ' to ' + (b.y + b.h) + ', limit ' + visibleBottom + ')');
    });
    ['v1', 'v2', 'drawing', 'rhythm', 'notes', 'seam', 'actors', 'shots'].forEach(function (old) { assert.equal(m.laneById[old], undefined, 'no ' + old + ' lane any more'); });
  });
  // BEFORE: the old layout gave the Actors lane a leftover share, so two stacked actors got rows of (lane - 6) / 2 - 1 pixels,
  // 7 px at 22 px, and with the drawing, media and seam lanes present it fell below the canvas (measured at 1180x700).
  var old = P.tlLanes(['shots', 'v1', 'v2', 'drawing', 'media', 'actors', 'rhythm', 'notes'], 150, 28, 14, 22, 40, { actors: 2 });
  assert.ok(Math.floor((old[5].h - 6) / 2) - 1 < 16, 'counterexample: the old rows were ' + (Math.floor((old[5].h - 6) / 2) - 1) + ' px');
  assert.ok(old[5].y + old[5].h > 150 - 14, 'counterexample: the old Actors lane lies below the visible lanes');

  // pure: needs keep a lane tall enough and the stack scrolls when it is taller than the canvas
  var lanes = P.tlLanes(['shots', 'a', 'v1', 'rhythm', 'notes'], 150, 28, 14, 22, 40, null, { needs: { a: 57 }, scroll: 0 });
  assert.equal(lanes[1].h, 57, 'the lane keeps the height its rows need');
  assert.equal(lanes.contentH, 22 + 57 + 66);
  assert.ok(lanes.contentH > lanes.avail, 'taller than the canvas: it scrolls');
  var down = P.tlLanes(['shots', 'a', 'v1', 'rhythm', 'notes'], 150, 28, 14, 22, 40, null, { needs: { a: 57 }, scroll: 9999 });
  assert.equal(down.scroll, down.contentH - down.avail, 'scroll is clamped to the end');
  var last = down[down.length - 1];
  assert.ok(last.y >= 28 && last.y + last.h <= 150 - 14, 'scrolled to the end, the last lane lies fully inside the canvas');
  assert.equal(P.tlLanes(['a', 'b'], 300, 28, 14, 22, 40, null, { needs: { a: 57 }, scroll: -5 }).scroll, 0, 'a negative scroll is 0');
  // coarse pointers: 22 px rows (the source picks 22 and 16)
  assert.ok(/function tlRowPx\(\) \{ return \(tlCoarse\(\) \? 22 : 16\) \+ 1; \}/.test(script), 'row height is 22 px on coarse and 16 px on fine pointers');
  var coarseNeed = 6 + 3 * (22 + 1);
  var cl = P.tlLanes(['shots', 'a'], 150, 34, 26, 22, 40, null, { needs: { a: coarseNeed } });
  assert.equal(Math.floor((cl[1].h - 6) / 3) - 1, 22, 'three coarse rows of 22 px fit the lane that needs them');

  // the wheel and a drag on the labels bring a row that does not fit into view; the actors stay where they are
  sizeTimeline(150);
  T.State.notes = [{ t: 0.5, hz: 440, dur: 1 }];
  var extra = addActorTo(T.State.theatre.layers[0].id, { name: 'Third', t0: 0, dur: 4, kind: 'text' });
  addActorTo(T.State.theatre.layers[0].id, { name: 'Fourth', t0: 0, dur: 4, kind: 'text' });
  T.renderTimeline(0);
  assert.ok(T.TL.contentH > 150 - 28 - 14, 'with overlapping actors the stack is taller than the canvas');
  var lastLane = T.TL.model.laneById['fam-objects'];
  assert.ok(lastLane.y + lastLane.h > 150 - 14, 'before scrolling the Objects row is partly below the visible area');
  var wheel = listeners['#timeline-canvas'].wheel;
  wheel({ deltaY: 4000, deltaX: 0, clientX: 300, clientY: 80, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: function () {} });
  lastLane = T.TL.model.laneById['fam-objects'];
  assert.ok(T.TL.scrollY > 0 && lastLane.y >= 28 && lastLane.y + lastLane.h <= 150 - 14, 'the wheel scrolls the rows until Objects is visible');
  wheel({ deltaY: -9999, deltaX: 0, clientX: 300, clientY: 80, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: function () {} });
  assert.equal(T.TL.scrollY, 0, 'and back');
  var yBefore = T.TL.scrollY;
  tlDrive(0, 'pointerdown', 20, 100, 31); tlDrive(0, 'pointermove', 20, 70, 31); tlDrive(0, 'pointerup', 20, 70, 31);
  assert.ok(T.TL.scrollY > yBefore, 'dragging the label column up scrolls the rows (' + T.TL.scrollY + ')');
  // a row scrolled under the ruler is not hit as a label
  assert.notEqual(T.tlHit(T.TL.model, 20, 10).zone, 'label', 'the label column under the ruler is not a row');
  assert.equal(T.tlHit(T.TL.model, 300, 10).zone, 'ruler');
  T.State.notes = []; T.TL.scrollY = 0;
  void extra;
});

test('E3 the quick edit never covers the block just tapped: in portrait the sheet moves over the stage', function () {
  var vp = { width: 820, height: 1060 }, block = { left: 300, top: 811, right: 420, bottom: 828 };
  // BEFORE: the bottom sheet (rect 8,807 to 812,1052 at this size) lay over the block.
  var before = { left: 8, top: 807, right: 812, bottom: 1052 };
  assert.ok(before.top < block.bottom && before.bottom > block.top, 'counterexample: the old sheet covers the tapped block');
  var r = P.placeFloating(block, { width: 360, height: 700 }, vp, 8);
  assert.equal(r.sheet, true);
  assert.equal(r.placement, 'sheet-top', 'the sheet goes to the top, over the stage');
  assert.ok(r.top + Math.min(700, r.maxHeight) <= block.top - 4, 'and ends above the block (' + (r.top + Math.min(700, r.maxHeight)) + ' < ' + block.top + ')');
  assert.ok(r.top >= 8 && r.left >= 8 && r.left + r.width <= 812, 'fully inside the viewport');
  // a block that the bottom sheet does not reach, and a stage anchor, keep the bottom sheet
  assert.equal(P.placeFloating({ left: 100, top: 100, right: 160, bottom: 140 }, { width: 360, height: 700 }, vp, 8).placement, 'sheet');
  assert.equal(P.placeFloating(null, { width: 360, height: 700 }, vp, 8).placement, 'sheet');
  // no room above the anchor: the old bottom sheet (no worse than before)
  assert.equal(P.placeFloating({ left: 100, top: 60, right: 160, bottom: 1000 }, { width: 360, height: 700 }, vp, 8).placement, 'sheet');
  // landscape popover with the block as avoid still does not cover it
  var l = P.placeFloating({ left: 500, top: 560, right: 640, bottom: 580 }, { width: 360, height: 300 }, { width: 1180, height: 700 }, 8, [{ left: 8, top: 540, right: 1172, bottom: 692 }]);
  assert.ok(l.sheet || l.top + 300 <= 560 || l.left >= 640 || l.left + l.width <= 500, 'a landscape window clears the block');
  // wiring: the timeline tap anchors the quick edit to the block, and floatPlace puts a top sheet below the top bar
  assert.ok(/openQuickEdit\(tlBlockAnchor\(g\.block\)\)/.test(script), 'the tap opens the quick edit anchored to the block');
  var place = script.slice(script.indexOf('function floatPlace'), script.indexOf('var moreEl'));
  assert.ok(/sheet-top/.test(place) && /topbar/.test(place), 'floatPlace lays the top sheet below the top bar');
});

test('E4 a drag that starts on a block moves and trims it with a mouse, while the quick edit is open, and the handlers capture the pointer', function () {
  var layerId = fresh(); T.tlSeekTo(0);
  var id = addActorTo(layerId, { name: 'Star', t0: 0, dur: 5 });
  showTimeline(); T.renderTimeline(0);
  function mouse(type, x, y) { listeners['#timeline-canvas'][type]({ pointerId: 41, pointerType: 'mouse', button: 0, clientX: x, clientY: y, cancelable: true, preventDefault: function () {} }); }
  var b = blockOf(id), y = b.y + b.h / 2, cx = xOfTime(2.5);
  // a tap opens the quick edit; the drag that follows still moves the block
  mouse('pointerdown', cx, y); mouse('pointerup', cx, y);
  assert.equal(T.QE.open, true, 'the tap opened the quick edit');
  var h = countPushes(), d0 = T.Hist().labels().length;
  mouse('pointerdown', cx, y);
  [10, 30, 60, 90].forEach(function (d) { mouse('pointermove', cx + d, y); });
  mouse('pointerup', cx + 90, y);
  assert.ok(actorOf(id).t0 > 0, 'move: t0 changed from 0 to ' + actorOf(id).t0);
  assert.equal(actorOf(id).dur, 5);
  assert.equal(h.n, 1, 'move: one history entry');
  assert.equal(T.QE.open, true, 'the quick edit stayed open (one surface, no second one)');
  T.undo(); h.n = 0;
  T.renderTimeline(0); b = blockOf(id);
  var ex = xOfTime(b.t1) - 2;
  mouse('pointerdown', ex, y); mouse('pointermove', ex - 20, y); mouse('pointermove', ex - 40, y); mouse('pointerup', ex - 40, y);
  assert.ok(actorOf(id).dur < 5, 'trim: dur changed from 5 to ' + actorOf(id).dur);
  assert.equal(h.n, 1, 'trim: one history entry');
  assert.ok(T.Hist().labels().length >= d0, 'undo depth moved');
  h.stop();
  // wiring: pointer events (not mouse or touch events), capture on press, no pointerType filter that would split mouse from touch
  var src = script.slice(script.indexOf("tlCanvas.addEventListener('pointerdown'"), script.indexOf("tlCanvas.addEventListener('wheel'"));
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (t) { assert.ok(src.indexOf("addEventListener('" + t + "'") !== -1, t + ' is wired'); });
  assert.ok(/tlCanvas\.setPointerCapture\(e\.pointerId\)/.test(src), 'the press captures the pointer, so a drag that leaves the canvas continues');
  assert.equal(/touchstart|touchmove|mousedown|mousemove/.test(src), false, 'no separate touch or mouse path');
  assert.equal((src.match(/pointerType/g) || []).length <= 2, true, 'pointerType is only read for the mouse button check and the hover cursor');
  assert.ok(/e\.pointerType === 'mouse' && e\.button !== 0 && e\.button !== 1/.test(src), 'a primary mouse press takes the same path as touch');
  assert.ok(/touch-action: none/.test(html.slice(html.indexOf('#timeline-canvas {'), html.indexOf('#timeline-canvas {') + 300)), 'the canvas takes the gesture itself');
});

test('E5 no text selection during stage and timeline gestures, text fields keep theirs', function () {
  var css = html.slice(0, html.indexOf('</style>'));
  var rule = css.match(/#stage-box, #timeline-panel, #stage-foot \{([^}]*)\}/);
  assert.ok(rule && /user-select: none/.test(rule[1]) && /-webkit-user-select: none/.test(rule[1]), 'the stage, the line under it and the timeline are not selectable');
  var keep = css.match(/#stage-box input[^{]*\{([^}]*)\}/);
  assert.ok(keep && /user-select: text/.test(keep[1]), 'inputs inside keep text selection');
  // BEFORE: only .pad, .shot-card and a few headings had it, so the toolbar labels were selectable
  assert.ok(css.indexOf('#stage-foot') !== -1);
  var src = script.slice(script.indexOf("[stageCanvas, tlCanvas].forEach"), script.indexOf("[stageCanvas, tlCanvas].forEach") + 300);
  assert.ok(/selectstart/.test(src) && /preventDefault/.test(src), 'selectstart is cancelled on both canvases');
  // Round 8: the stage-tool buttons live in the Lab window opened from the rail
  assert.ok(/<div id="lab-items"[\s\S]*?id="btn-capture"|<div id="lab-items"[\s\S]*?id="tool-capture"/.test(html), 'the tool buttons are inside the Lab window');
  assert.equal(html.indexOf('id="stage-toolbar"'), -1, 'the old text toolbar under the stage is gone');
});

test('E4 the quick edit anchored to a timeline block avoids the whole timeline panel and follows the block', function () {
  var tl = { left: 8, top: 432, right: 1172, bottom: 692 };
  function hit(r, q) { return r.left < q.right && r.left + r.width > q.left && r.top < q.bottom && r.top + Math.min(300, r.maxHeight) > q.top; }
  // BEFORE (naive): placed once at tap time for the tapped block, the popover stays at 255,432 to 615,692 while the block moves
  var tapped = { left: 101, top: 613, right: 249, bottom: 629 }, moved = { left: 191, top: 613, right: 339, bottom: 629 };
  var naive = { left: 255, top: 432, right: 615, bottom: 692 };
  assert.ok(naive.left < moved.right && naive.right > 337 && naive.top < 621 && naive.bottom > 621, 'counterexample: the popover covers the trim point (337, 621)');
  // AFTER: the placement for the moved block, with the timeline as avoid, never intersects the timeline or the block
  var sizes = [[1180, 700], [1180, 820], [1366, 1024], [1024, 768], [820, 1060], [768, 1024], [900, 600], [1180, 520]];
  sizes.forEach(function (s) {
    var vp = { width: s[0], height: s[1] };
    var panel = { left: 8, top: s[1] - 268, right: s[0] - 8, bottom: s[1] - 8 };
    [tapped, moved, { left: 600, top: 0, right: 760, bottom: 0 }].forEach(function (blk, k) {
      var by = panel.top + 30 + k * 40; // a block in a lane of the panel
      var b = { left: blk.left, top: by, right: blk.right, bottom: by + 16 };
      var r = P.placeFloating(b, { width: 360, height: 420 }, vp, 8, [panel]);
      var h = Math.min(420, r.maxHeight), q = { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + h };
      assert.ok(q.bottom <= panel.top + 1e-9 || q.top >= panel.bottom, s.join('x') + ' ' + r.placement + ': the window clears the timeline panel (' + q.bottom + ' vs ' + panel.top + ')');
      assert.ok(q.left >= 8 - 1e-9 && q.right <= s[0] - 8 + 1e-9 && q.top >= 8 - 1e-9, 'inside the viewport');
    });
  });
  // wiring: the pinned quick edit avoids the timeline too, and follows its block after every timeline render
  var av = script.slice(script.indexOf('function qeAvoid'), script.indexOf('function putInsideComposition'));
  assert.ok(!/QE\.pin\) return \[\]/.test(av), 'the pinned quick edit no longer skips the timeline avoid');
  assert.ok(/function qeFollowBlock/.test(script) && /qeFollowBlock\(\);/.test(script.slice(script.indexOf('function renderTimeline'), script.indexOf('function tlDrawBlock'))), 'renderTimeline places the quick edit again');
  void hit;
});

/* ── Round 8 FEAT-002: quick edit by nature, workshops bound to the selected actor, portrait layout ── */
var F = new Function(html.slice(b0, e0) + '\nreturn { newTheatre: newTheatre, addLayer: addLayer, addActor: addActor, makeInstance: makeInstance, setActorFx: setActorFx,' +
  ' resetActorFx: resetActorFx, theatreActorFx: theatreActorFx, validateTheatre: validateTheatre, validateProject: validateProject, actorControlsFor: actorControlsFor,' +
  ' THEATRE_KINDS: THEATRE_KINDS, THEATRE_FX_MASKS: THEATRE_FX_MASKS };')();
function fxStage() {
  var t = F.newTheatre(); t = F.addLayer(t).theatre;
  var r1 = F.addActor(t, { name: 'Photo A', kind: 'photo', dur: 3, ref: { type: 'clip', id: 'clipV1' } }); t = r1.theatre;
  var r2 = F.addActor(t, { name: 'Photo B', kind: 'photo', dur: 3, ref: { type: 'clip', id: 'clipV2' } }); t = r2.theatre;
  return { t: t, a: r1.id, b: r2.id };
}
function fxActorOf(t, id) { return t.actors.filter(function (a) { return a.id === id; })[0]; }

test('R8 quick edit: the controls follow the nature of the actor', function () {
  var photo = F.actorControlsFor('photo'), video = F.actorControlsFor('video'), snd = F.actorControlsFor('sound');
  assert.ok(photo.look && video.look && photo.transform, 'photo and video offer the look');
  assert.ok(!snd.look && !snd.transform, 'sound shows no photo controls');
  assert.ok(!photo.tone && !photo.volume && !photo.loop && !video.tone, 'photo and video show no sound controls');
  ['drawing', 'text', 'composition', 'instrument', 'seam'].forEach(function (k) { assert.equal(F.actorControlsFor(k).look, false, k + ' has no photo look'); });
  var qe = script.slice(script.indexOf('function buildQuickEdit'), script.indexOf('function qeSetTone'));
  assert.ok(/if \(ctl\.look\)/.test(qe) && /buildLookControls/.test(qe), 'the quick edit gates the look by actorControlsFor');
});

test('R8 setActorFx changes only the selected actor and is validated before it mutates', function () {
  var s = fxStage(), before = JSON.stringify(s.t);
  var r = F.setActorFx(s.t, s.a, { filter: 'sepia', mask: 'circle' });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(F.theatreActorFx(fxActorOf(r.theatre, s.a).ref), { filter: 'sepia', frame: 'none', mask: 'circle' });
  assert.deepEqual(fxActorOf(r.theatre, s.b), fxActorOf(s.t, s.b), 'the second photo actor is unchanged');
  assert.equal(JSON.stringify(s.t), before, 'the input theatre is not mutated');
  assert.deepEqual(F.validateTheatre(r.theatre), []);
  [{ filter: 'nonsense' }, { mask: 'star' }, { frame: 3 }, {}, { speed: 2 }].forEach(function (bad) {
    var x = F.setActorFx(s.t, s.a, bad); assert.equal(x.ok, false, JSON.stringify(bad)); assert.equal(JSON.stringify(s.t), before);
  });
  var n = F.addActor(s.t, { name: 'Tone', kind: 'sound', dur: 1, ref: { type: 'tone', id: 't' } });
  assert.equal(F.setActorFx(n.theatre, n.id, { mask: 'circle' }).ok, false, 'a sound actor has no look');
});

test('R8 look: reset returns to the original, instances share the def, locked layer refuses, bad payload refused', function () {
  var s = fxStage();
  var r = F.setActorFx(s.t, s.a, { frame: 'thick' });
  var back = F.resetActorFx(r.theatre, s.a);
  assert.equal(back.ok, true);
  assert.deepEqual(back.theatre, s.t, 'reset gives back exactly the original actor data');
  var inst = F.makeInstance(r.theatre, s.a); assert.equal(inst.ok, true, inst.error);
  var sh = F.setActorFx(inst.theatre, s.a, { filter: 'invert' });
  assert.equal(sh.ok, true, sh.error);
  var def = sh.theatre.defs[0];
  assert.equal(def.ref.fx.filter, 'invert', 'an instance edits the shared def');
  var doc = JSON.parse(JSON.stringify(r.theatre)); doc.actors[0].ref.fx.v = 2;
  assert.ok(F.validateTheatre(doc).length > 0, 'a newer look version is refused');
  var doc2 = JSON.parse(JSON.stringify(s.t)); doc2.actors[0].kind = 'drawing'; doc2.actors[0].ref.fx = { v: 1, filter: 'none', frame: 'none', mask: 'none' };
  assert.ok(F.validateTheatre(doc2).length > 0, 'the look is only allowed on photo and video');
});

test('R8 look: save and open roundtrip, old projects have no look and still validate', function () {
  var s = fxStage();
  var r = F.setActorFx(s.t, s.a, { filter: 'grayscale', frame: 'thin', mask: 'rounded' });
  var again = JSON.parse(JSON.stringify(r.theatre));
  assert.deepEqual(again, r.theatre);
  assert.deepEqual(F.validateTheatre(again), []);
  assert.deepEqual(F.theatreActorFx(fxActorOf(s.t, s.a).ref), { filter: 'none', frame: 'none', mask: 'none' }, 'no payload means no look');
  assert.ok(!('fx' in fxActorOf(s.t, s.a).ref), 'nothing is added behind the artist back');
});

test('R8 workshop binding: deepEdit binds, Back restores selection and playhead, undo repaints the binding', function () {
  var de = script.slice(script.indexOf('function deepEdit'), script.indexOf('function backToStage'));
  assert.ok(/State\.editing = \{ actorId: actorId \}/.test(de) && /deepReturn = \{ actorId: actorId, playhead: Clock\.now\(\)/.test(de), 'deepEdit binds the actor and remembers the playhead');
  var sc = script.slice(script.indexOf('function setContext'), script.indexOf('function deepEdit'));
  assert.ok(/setSel\(\{ kind: 'actor', id: d\.actorId \}\)/.test(sc) && /tlSeekTo\(d\.playhead\)/.test(sc), 'Back restores selection and playhead');
  assert.ok(/State\.editing = null/.test(sc) && /syncWorkshopBinding\(\)/.test(sc), 'leaving the workshop clears the binding');
  assert.ok(/function theatreRepaint\(\) \{\s*syncWorkshopBinding\(\)/.test(script), 'every theatre change (and undo) refreshes the bound workshop');
  var sb = script.slice(script.indexOf('function syncWorkshopBinding'), script.indexOf('function qeSetTone'));
  assert.ok(/Editing the whole project \(no actor selected\)/.test(sb), 'with no binding the workshop says it edits the whole project');
  assert.ok(/setActorFx|buildLookControls/.test(sb) && /qeSetTone/.test(sb) && /Replace actor strokes/.test(sb), 'media, sound and objects workshops edit the bound actor');
  assert.ok(!/State\.editing/.test(script.slice(script.indexOf('function saveProject'), script.indexOf('function saveProject') + 2500)), 'the binding is never saved');
});

test('R8 portrait layout: the timeline panel fits its rows and the stage gets the rest', function () {
  var css = html.slice(html.indexOf('@media (orientation: portrait)'), html.indexOf('/* ── The Theatre: Backstage'));
  assert.ok(/#timeline-panel:not\(\[data-sized="true"\]\):not\(\[data-collapsed="true"\]\) \{ flex: 0 1 var\(--tl-fit, 150px\); min-height: 150px; max-height: 46dvh; \}/.test(css), 'timeline sizes to content with min and max');
  assert.ok(/#stage-box:not\(\[data-seam="open"\]\):has\(#stage-wrap\[data-format="16:9"\]\) \{ flex: 0 0 auto; justify-content: flex-start; \}/.test(css), 'the stage box keeps its canvas at the top and does not absorb the freed height');
  assert.ok(/#app:has\(#stage-wrap\[data-format="16:9"\]\) #timeline-panel[^{]*\{ flex: 1 1 var\(--tl-fit, 150px\); max-height: min\(var\(--tl-max, 46dvh\), 46dvh\); \}/.test(css), 'in 16:9 the timeline takes the freed height up to --tl-max');
  assert.ok(/TL_PORTRAIT_ROW_MAX = 56/.test(script) && /rowCap = portrait \? TL_PORTRAIT_ROW_MAX/.test(script) && /--tl-max/.test(script), 'portrait sub-rows grow to 56 px and the panel max follows');
  // lane model: with spare height every lane stretches, and portrait lanes are allowed to reach 3 sub-rows of 56 px
  var big = P.tlLanes(['a', 'b', 'c'], 28 + 14 + 3 * 120, 28, 14, 34, 300, {}, { needs: { a: 23, b: 23, c: 23 }, scroll: 0, fill: true });
  assert.ok(big.every(function (l) { return l.h === 120; }), 'spare height is shared so taller panels draw taller lanes');
  assert.ok(/function tlFitPanel/.test(script) && /tlFitPanel\(ids, tlLaneNeeds\(TL\.layout\), tlLaneNeeds\(TL\.layout, TL_PORTRAIT_ROW_MAX \+ 1\)\)/.test(script), 'the fit comes from the real lane needs');
  assert.ok(/orientation: portrait/.test(script.slice(script.indexOf('function tlIsPortrait'), script.indexOf('function tlIsPortrait') + 200)) && /var portrait = tlIsPortrait\(\)/.test(script.slice(script.indexOf('function tlFitPanel'), script.indexOf('function tlFitPanel') + 700)), 'only in portrait');
});
