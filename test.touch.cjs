'use strict';
/**
 * test.touch.cjs - Issue #3 delta "touch the artifact", FEAT-001: horizontal timeline scroll on touch.
 * The pure view helpers (stripThumb, panStripView, panStripJump, viewCanScroll, followHeld) are extracted from index.html and
 * checked as properties. The pointer wiring (stale pointer reset, Fit stays Fit, follow hold) is checked from the source text.
 * STAGE_TOUCH_HTML=<path> runs the same tests against another copy of the app (used to show they fail on 04c2e13).
 * This proves logic, not an iPad: nothing here is a physical touch.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_TOUCH_HTML || path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);

var lib = new Function(html.slice(s1, s2) +
  '\nreturn { fitView: fitView, clampView: clampView, panView: panView, followView: followView,' +
  ' stripThumb: typeof stripThumb === "function" ? stripThumb : undefined,' +
  ' panStripView: typeof panStripView === "function" ? panStripView : undefined,' +
  ' panStripJump: typeof panStripJump === "function" ? panStripJump : undefined,' +
  ' viewCanScroll: typeof viewCanScroll === "function" ? viewCanScroll : undefined,' +
  ' followHeld: typeof followHeld === "function" ? followHeld : undefined };')();

/* small deterministic generator, no dependency */
var seed = 20261205;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function randomCase() {
  var total = 5 + rnd() * 120, widthPx = 300 + rnd() * 900, trackW = widthPx - 8 + rnd() * 40;
  var fit = widthPx / total, pps = fit * (1 + rnd() * 6);
  var view = lib.clampView({ pxPerSec: pps, scrollSec: rnd() * total }, total, widthPx);
  return { total: total, widthPx: widthPx, trackW: trackW, view: view };
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-6); }

test('touch: the pan strip helpers exist as pure functions', function () {
  ['stripThumb', 'panStripView', 'panStripJump', 'viewCanScroll', 'followHeld'].forEach(function (n) {
    assert.equal(typeof lib[n], 'function', n + ' is a pure function in SECTION 1');
  });
});

test('touch: dragging the thumb moves it exactly as far as the finger (random views)', function () {
  for (var i = 0; i < 300; i++) {
    var k = randomCase();
    var th0 = lib.stripThumb(k.view, k.total, 0, k.trackW, k.widthPx);
    var range = k.trackW - th0.w, room = k.trackW - th0.w - th0.x;
    if (!(range > 1)) continue;
    // a finger move that stays inside the track (the thumb is not clamped by an end)
    var dx = (rnd() * (room + th0.x)) - th0.x;
    var v1 = lib.panStripView(k.view, dx, k.total, k.widthPx, k.trackW);
    var th1 = lib.stripThumb(v1, k.total, 0, k.trackW, k.widthPx);
    assert.ok(near(th1.x - th0.x, dx, 1e-6), 'thumb moved ' + (th1.x - th0.x) + ' for a finger move of ' + dx + ' (total ' + k.total + ' width ' + k.widthPx + ')');
    assert.ok(near(th1.w, th0.w, 1e-9), 'thumb width is unchanged');
  }
});

test('touch: the thumb clamps at both ends and zoom never changes', function () {
  for (var i = 0; i < 200; i++) {
    var k = randomCase();
    var far = lib.panStripView(k.view, 1e6, k.total, k.widthPx, k.trackW), back = lib.panStripView(k.view, -1e6, k.total, k.widthPx, k.trackW);
    var maxScroll = Math.max(0, k.total - k.widthPx / k.view.pxPerSec);
    assert.ok(near(far.scrollSec, maxScroll, 1e-6), 'right end');
    assert.ok(near(back.scrollSec, 0, 1e-9), 'left end');
    assert.equal(far.pxPerSec, k.view.pxPerSec);
    assert.equal(back.pxPerSec, k.view.pxPerSec);
    var th = lib.stripThumb(far, k.total, 0, k.trackW, k.widthPx);
    assert.ok(near(th.x + th.w, k.trackW, 1e-6), 'the thumb ends at the end of the track');
  }
});

test('touch: a press on the empty track centres the thumb on the finger and keeps the zoom', function () {
  for (var i = 0; i < 300; i++) {
    var k = randomCase();
    var th0 = lib.stripThumb(k.view, k.total, 0, k.trackW, k.widthPx);
    if (!(k.trackW - th0.w > 1)) continue;
    var x = th0.w / 2 + rnd() * (k.trackW - th0.w); // a finger position where the centred thumb fits inside the track
    var v = lib.panStripJump(k.view, x, k.total, k.widthPx, k.trackW);
    var th = lib.stripThumb(v, k.total, 0, k.trackW, k.widthPx);
    assert.ok(near(th.x + th.w / 2, x, 1e-6), 'thumb centre ' + (th.x + th.w / 2) + ' is at the finger ' + x);
    assert.equal(v.pxPerSec, k.view.pxPerSec);
  }
  // near an end the thumb stops at the end instead of leaving the track
  var k2 = randomCase();
  var e0 = lib.stripThumb(lib.panStripJump(k2.view, -50, k2.total, k2.widthPx, k2.trackW), k2.total, 0, k2.trackW, k2.widthPx);
  assert.ok(near(e0.x, 0, 1e-9));
});

test('touch: the strip thumb is the one the renderer draws (renderTimeline uses stripThumb, no second copy of the maths)', function () {
  var r0 = html.indexOf('function renderTimeline('), r1 = html.indexOf('/** The colour of a block', r0);
  assert.ok(r0 > 0 && r1 > r0);
  var body = html.slice(r0, r1);
  assert.ok(/stripThumb\(/.test(body), 'renderTimeline draws the thumb with stripThumb');
  assert.ok(!/thumbW = Math\.max\(24/.test(body), 'no private copy of the thumb width maths in renderTimeline');
});

test('touch: viewCanScroll is false in Fit and true once zoomed in', function () {
  assert.equal(typeof lib.viewCanScroll, 'function');
  var total = 36, w = 970;
  assert.equal(lib.viewCanScroll(lib.fitView(total, w), total, w), false);
  assert.equal(lib.viewCanScroll({ pxPerSec: lib.fitView(total, w).pxPerSec * 2, scrollSec: 0 }, total, w), true);
});

test('touch: followHeld holds for the window and then lets go', function () {
  assert.equal(typeof lib.followHeld, 'function');
  assert.equal(lib.followHeld(1000, 0), false);
  assert.equal(lib.followHeld(1000, 5000), true);
  assert.equal(lib.followHeld(5000, 5000), false);
  assert.equal(lib.followHeld(9000, 5000), false);
});

function between(a, b) { var i = html.indexOf(a); assert.ok(i > 0, 'found ' + a); var j = html.indexOf(b, i); assert.ok(j > i, 'found ' + b); return html.slice(i, j); }

test('touch: the Fit hint text is read out by a polite live region', function () {
  assert.ok(/TL_FIT_HINT = 'The whole composition fits\. Zoom in to scroll\.'/.test(html));
  assert.ok(/id="tl-status" role="status" aria-live="polite"/.test(html));
});

test('touch: a manual pan during playback holds the view; seek, Play again and Fit end the hold', function () {
  var r0 = html.indexOf('function renderTimeline('), r1 = html.indexOf('/** The colour of a block', r0);
  var body = html.slice(r0, r1);
  assert.ok(/followHeld\(tlNowMs\(\), TL\.followHoldUntil\)/.test(body), 'renderTimeline honours the hold');
  assert.ok(/!TL\.wasPlaying\) TL\.followHoldUntil = 0/.test(body), 'Play again clears the hold');
  assert.ok(/function tlSeekTo[\s\S]{0,200}TL\.followHoldUntil = 0/.test(html), 'a seek clears the hold');
  assert.ok(/'tl-fit'\)\.addEventListener\('click', function \(\) \{ TL\.fit = true; TL\.followHoldUntil = 0/.test(html), 'Fit clears the hold');
  var move = between("tlCanvas.addEventListener('pointermove'", 'function tlEndPointer');
  assert.equal((move.match(/tlHoldFollow\(\)/g) || []).length >= 2, true, 'lane pan and strip drag both set the hold');
});

test('touch: the canvas keeps touch-action none and the page does not scroll for it', function () {
  assert.ok(/#timeline-canvas[^{]*\{[^}]*touch-action:\s*none/.test(html));
});

/* ── FEAT-002: quick edit on touch ─────────────────────────────────────────────────────────────────────────────── */
var qlib = new Function(html.slice(s1, s2) +
  '\nreturn { quickEditActions: typeof quickEditActions === "function" ? quickEditActions : undefined,' +
  ' quickEditEligible: typeof quickEditEligible === "function" ? quickEditEligible : undefined,' +
  ' quickEditCanSplit: typeof quickEditCanSplit === "function" ? quickEditCanSplit : undefined,' +
  ' workshopForKind: workshopForKind, THEATRE_MIN_DUR: THEATRE_MIN_DUR };')();
var qeSrc = html.slice(html.indexOf('function buildQuickEdit()'), html.indexOf('function qeSetTone'));

test('quick edit: the action list per kind is a pure function and only offers what exists', function () {
  assert.equal(typeof qlib.quickEditActions, 'function');
  var A = function (k) { return qlib.quickEditActions('actor', k); };
  assert.deepEqual(A('photo'), ['workshop', 'duplicate', 'split', 'delete']);
  assert.deepEqual(A('video'), ['workshop', 'duplicate', 'split', 'delete']);
  assert.deepEqual(A('sound'), ['workshop', 'duplicate', 'split', 'delete']);
  assert.deepEqual(A('drawing'), ['workshop', 'duplicate', 'split', 'delete']);
  assert.deepEqual(A('text'), ['duplicate', 'split', 'delete'], 'text has no workshop, so no Open button promises a text tool');
  assert.deepEqual(A('composition'), ['open-inside', 'duplicate', 'split', 'delete']);
  ['photo', 'video', 'sound', 'drawing', 'text', 'composition', 'instrument', 'seam'].forEach(function (k) {
    assert.equal(A(k).indexOf('workshop') !== -1, qlib.workshopForKind(k) !== null, k + ': a workshop action exactly when workshopForKind names one');
  });
});

test('quick edit: Seam and note offer only the workshop and Delete; a take also offers Duplicate take and Split at playhead', function () {
  ['seam', 'note'].forEach(function (k) {
    assert.deepEqual(qlib.quickEditActions(k), ['workshop', 'delete'], k);
  });
  assert.deepEqual(qlib.quickEditActions('take'), ['workshop', 'duplicate', 'split', 'delete']);
  assert.deepEqual(qlib.quickEditActions('shot'), []);
  assert.deepEqual(qlib.quickEditActions('key'), []);
});

test('quick edit: eligibility covers actor, child, take, Seam and note blocks, not keys or shots', function () {
  assert.equal(typeof qlib.quickEditEligible, 'function');
  ['actor', 'child', 'take', 'seam', 'note'].forEach(function (k) { assert.equal(qlib.quickEditEligible(k), true, k); });
  ['key', 'shot', 'seq', 'drawing', 'media', null, undefined].forEach(function (k) { assert.equal(qlib.quickEditEligible(k), false, String(k)); });
  var open = html.slice(html.indexOf('function openQuickEdit('), html.indexOf('function closeQuickEdit'));
  assert.ok(/quickEditEligible\(s\.kind\)/.test(open), 'openQuickEdit uses it');
  var ref = html.slice(html.indexOf('function refreshQuickEdit'), html.indexOf('function actorScreenRect'));
  assert.ok(/quickEditEligible\(s\.kind\)/.test(ref), 'refreshQuickEdit keeps a take, Seam or note quick edit open');
  var end = html.slice(html.indexOf('function tlEndPointer'), html.indexOf("tlCanvas.addEventListener('pointerup'"));
  assert.ok((end.match(/quickEditEligible\(/g) || []).length >= 2, 'a tap on a block and a still press on a grip both open it');
});

test('quick edit: Split at playhead is possible only strictly inside the actor', function () {
  assert.equal(typeof qlib.quickEditCanSplit, 'function');
  var a = { t0: 2, dur: 4 }, m = qlib.THEATRE_MIN_DUR;
  assert.equal(qlib.quickEditCanSplit(a, 4), true);
  assert.equal(qlib.quickEditCanSplit(a, 2), false);
  assert.equal(qlib.quickEditCanSplit(a, 6), false);
  assert.equal(qlib.quickEditCanSplit(a, 2 + m), true);
  assert.equal(qlib.quickEditCanSplit(a, 1), false);
  assert.equal(qlib.quickEditCanSplit(a, NaN), false);
  assert.equal(qlib.quickEditCanSplit(null, 1), false);
});

test('quick edit: every action is an icon plus visible text with an aria-label, and Close is 44 px', function () {
  var act = html.slice(html.indexOf('function qeIconAction'), html.indexOf('function qeSection'));
  assert.ok(/setAttribute\('aria-label', label\)/.test(act) && /tx\.textContent = label/.test(act), 'text and aria-label come from the same label');
  assert.ok(/class="ic"/.test(act) && /aria-hidden="true"/.test(act), 'the icon is decorative next to the text');
  assert.ok(/#quick-edit \.fl-close \{[^}]*min-width: 44px;[^}]*min-height: 44px/.test(html), 'Close is at least 44 x 44');
  assert.ok(/#quick-edit \.qe-act \{[^}]*min-height: 44px/.test(html), 'actions are at least 44 px high');
  assert.ok(/qeThumb\(thumb, a, a\.kind\)/.test(qeSrc) && /createElement\('canvas'\)/.test(qeSrc), 'the header carries a thumbnail');
});

test('quick edit: Make instance, independent copy, Layer, Put inside and Numbers sit in a closed More section', function () {
  assert.ok(/qeSection\('More', QE\.moreOpen/.test(qeSrc));
  assert.ok(/moreOpen: false/.test(html), 'More is closed by default');
  var iMore = qeSrc.indexOf("qeSection('More'"), iEnd = qeSrc.indexOf('more.appendChild(det)');
  ['Make instance', 'Make independent copy', "qeAdd('layer'"].forEach(function (k) {
    var i = qeSrc.indexOf(k, iMore); assert.ok(i > iMore && i < iEnd, k + ' is built inside More');
  });
  assert.ok(qeSrc.indexOf("'Make instance'") > qeSrc.indexOf('quickEditActions('), 'the first view is the primary actions');
  assert.equal((html.match(/id="quick-edit"/g) || []).length, 1, 'still one surface');
});

test('quick edit: one contextual surface, Escape and outside press close it, Stop sound and Undo are never inside it', function () {
  var open = html.slice(html.indexOf('function openQuickEdit('), html.indexOf('function closeQuickEdit'));
  assert.ok(/closeSurfaces\('qe'\)/.test(open));
  assert.ok(/t\.closest\('#quick-edit'\) \|\| t\.closest\('#timeline-canvas'\) \|\| t\.closest\('#stage-canvas'\)/.test(html), 'timeline and stage presses do not close it, everything else does');
  assert.ok(/Escape/.test(html.slice(html.indexOf('function closeEscape') > 0 ? html.indexOf('function closeEscape') : 0)), 'Escape is handled');
  assert.equal(/btn-seam-stop|btn-undo/.test(qeSrc), false, 'the quick edit does not move or hide Stop sound or Undo');
});

/* ── FEAT-003: take tools in the quick edit and the Inspector ── */
test('take tools: the split reason is empty only when the playhead cuts the take into two parts with keys', function () {
  var R = new Function(html.slice(s1, s2) + '\nreturn { takeSplitReason: typeof takeSplitReason === "function" ? takeSplitReason : undefined };')();
  assert.equal(typeof R.takeSplitReason, 'function');
  var tk = { id: 'take-1', label: 'A', track: 'v1', t0: 1, t1: 3, enabled: true, channels: { x: [{ t: 1, v: 0 }, { t: 3, v: 1 }] } };
  assert.equal(R.takeSplitReason(tk, 2), '');
  assert.ok(/playhead/i.test(R.takeSplitReason(tk, 0.5)), 'before the take names the playhead');
  assert.ok(/playhead/i.test(R.takeSplitReason(tk, 3)), 'at the end names the playhead');
  assert.ok(R.takeSplitReason(tk, NaN).length > 0);
  assert.ok(R.takeSplitReason(null, 2).length > 0);
});
test('take tools: quick edit and Inspector wire duplicateTake and splitTakeAt, one history entry each, selection to the new take', function () {
  var qe = qeSrc.slice(qeSrc.indexOf('function qeBuildOther'));
  assert.ok(/duplicateTake\(/.test(html.slice(html.indexOf('function takeToolDuplicate'), html.indexOf('function takeToolDuplicate') + 900)));
  assert.ok(/splitTakeAt\(/.test(html.slice(html.indexOf('function takeToolSplit'), html.indexOf('function takeToolSplit') + 900)));
  assert.ok(/takeToolDuplicate\(/.test(html.slice(html.indexOf('function qeBuildOther'), html.indexOf('function buildQuickEdit'))), 'quick edit calls it');
  assert.ok(/takeToolSplit\(/.test(html.slice(html.indexOf('function qeBuildOther'), html.indexOf('function buildQuickEdit'))));
  var i0 = html.indexOf("title.textContent = 'Take'"), insp = html.slice(i0, html.indexOf("} else if (s.kind === 'key')", i0));
  assert.ok(/Duplicate take/.test(insp) && /Split at playhead/.test(insp), 'Inspector offers both');
  var t0 = html.indexOf('function takeToolDuplicate'), t1 = html.indexOf('function takeToolSplit');
  var body = html.slice(t0, html.indexOf('/** Merge every enabled take', t1));
  assert.equal((body.match(/afterTakesChange\(/g) || []).length, 2, 'one history entry per tool');
  assert.ok(/kind: 'take', id: /.test(body), 'selection moves to the new take');
  assert.ok(!/Clock\.seek|Clock\.set/.test(body), 'the playhead stays');
});

/* ── Handlers executed, not matched: the real pointer code from index.html runs against a stubbed canvas ─────────────────
 * The slice from tlBeginPinch to the end of the visibilitychange listener (pointerdown, pointermove, tlEndPointer, ...) is run with
 * Section 1 (the real pure maths) and small stubs for the DOM, the clock and the selection. Proves logic, not an iPad. */
function between2(a, b) { var i = html.indexOf(a); assert.ok(i > 0, 'found ' + a); var j = html.indexOf(b, i); assert.ok(j > i, 'found ' + b); return html.slice(i, j); }
function makeRig(opts) {
  opts = opts || {};
  var src = html.slice(s1, s2) + '\n' +
    between2('var tlG = null;', '/** A brief hint') +
    between2("var TL_FIT_HINT", "\n") + '\n' +
    between2('function tlResetPointers()', '/** Seek from the ruler') +
    between2('function tlFreezeView()', 'function tlTakeIndex') +
    'function tlTakeIndex(id) { for (var i = 0; i < State.takes.length; i++) if (State.takes[i].id === id) return i; return -1; }\n' +
    between2('/** Recompute the edited object', 'function tlCommitEdit') +
    between2('function tlBeginPinch()', '/* A drag on the stage or the timeline never starts') +
    '\nreturn { H: H, TL: TL, State: State, log: log, get tlG() { return tlG; }, get tlPtrs() { return tlPtrs; }, get tlPinch() { return tlPinch; },' +
    ' setHit: function (h) { nextHit = h; }, setPlaying: function (v) { playing = v; } };';
  var H = {}, log = { hints: [], errors: [], sel: [], qe: 0, renders: 0, edits: 0 };
  var nextHit = { zone: 'lane' }, playing = !!opts.playing;
  void total;
  var total = 60, width = 800;
  var fitPps = width / total;
  var TL = { fit: !!opts.fit, view: { pxPerSec: opts.fit ? fitPps : fitPps * 4, scrollSec: 0 }, model: {}, labelW: 100, w: 900, h: 300, rulerH: 20, panH: 14, contentH: 100, scrollY: 0, followHoldUntil: 0 };
  var State = { takes: opts.takes || [], seam: { performances: [] }, notes: [], shots: [] };
  var canvas = {
    addEventListener: function (n, f) { H[n] = f; },
    setPointerCapture: function () {}, style: {},
    getBoundingClientRect: function () { return { left: 0, top: 0, right: 900, bottom: 300 }; }
  };
  var win = { addEventListener: function (n, f) { H['window:' + n] = f; } };
  var doc = { hidden: false, addEventListener: function (n, f) { H['document:' + n] = f; } };
  var Clock = { isPlaying: function () { return playing; }, now: function () { return 0; }, getTotalDuration: function () { return total; } };
  var body = src.replace(/ setHit: function \(h\) \{ nextHit = h; \}, setPlaying: function \(v\) \{ playing = v; \}/, ' setHit: setHit, setPlaying: setPlaying');
  var make = new Function('tlCanvas', 'window', 'document', 'TL', 'State', 'Clock', 'log', 'H', 'setHit', 'setPlaying', 'getHit',
    'var tlTimeWidth = function () { return ' + width + '; }, tlCoarse = function () { return true; }, tlHit = function () { return getHit(); },' +
    ' tlSeekX = function () {}, tlHint = function (t) { log.hints.push(t); }, setSel = function (s) { log.sel.push(s); },' +
    ' tlSelFromBlock = function (b) { return { kind: b.kind, id: b.id }; }, tlSelMatches = function (b) { return !!TL.sel && TL.sel.kind === b.kind && TL.sel.id === b.id; },' +
    ' openQuickEdit = function () { log.qe++; }, closeQuickEdit = function () {}, tlBlockAnchor = function () { return null; },' +
    ' quickEditEligible = function (k) { return k === "actor" || k === "take" || k === "seam" || k === "note"; },' +
    ' renderTimeline = function () { log.renders++; }, renderStage = function () {}, showError = function (m) { log.errors.push(m); },' +
    ' refreshEffective = function () {}, theatreLayerById = function () { return null; }, theatreActorById = function () { return null; },' +
    ' tlCommitEdit = function () { log.committed = true; }, tlCursorFor = function () { return "default"; };\n' +
    'var tlBeginEdit = function (mode, hit, p) { var b = hit.block, g = { edit: true, mode: mode, edge: hit.edge, kind: b.kind, block: b, x0: p.x, moved: false };\n' +
    ' if (b.kind === "take") g.orig = JSON.parse(JSON.stringify(State.takes[tlTakeIndex(b.id)])); log.edits++; TL.fit = false; return g; };\n' +
    body);
  var rig = make(canvas, win, doc, TL, State, Clock, log, H, function (h) { nextHit = h; }, function (v) { playing = v; }, function () { return nextHit; });
  rig.doc = doc;
  return rig;
}
function ev(id, x, y, extra) { var e = { pointerId: id, clientX: x, clientY: y, isPrimary: id === 1, pointerType: 'touch', button: 0, cancelable: true, preventDefault: function () {} }; Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; }); return e; }
var blockTake = { zone: 'grip', block: { kind: 'take', id: 'take-1', lane: 'l', t0: 0, t1: 4 } };

test('touch (executed): a stale pointer left by a lost pointerup does not turn the next touch into a second finger', function () {
  var r = makeRig();
  r.setHit({ zone: 'lane' });
  r.H.pointerdown(ev(7, 300, 100, { isPrimary: true })); // never released
  assert.equal(Object.keys(r.tlPtrs).length, 1);
  r.H.pointerdown(ev(8, 320, 100, { isPrimary: true })); // a new first finger
  assert.deepEqual(Object.keys(r.tlPtrs), ['8'], 'the stale pointer 7 is gone');
  assert.equal(r.tlPinch, null, 'no pinch started');
  assert.equal(r.tlG.id, 8);
});

test('touch (executed): a second finger still pinches (non-primary does not reset)', function () {
  var r = makeRig();
  r.H.pointerdown(ev(1, 300, 100)); r.H.pointerdown(ev(2, 400, 100, { isPrimary: false }));
  assert.ok(r.tlPinch, 'two fingers pinch');
});

test('touch (executed): a pencil touching mid-pan does not cancel the finger gesture, a finger replacing a lost finger does', function () {
  var r = makeRig();
  r.H.pointerdown(ev(1, 300, 100)); // finger, lane
  r.H.pointermove(ev(1, 340, 100));
  assert.equal(r.tlG.mode, 'pan');
  r.H.pointerdown(ev(9, 500, 100, { isPrimary: true, pointerType: 'pen' }));
  assert.ok(Object.keys(r.tlPtrs).indexOf('1') !== -1, 'the finger is still tracked');
  assert.ok(r.tlPinch || r.tlG, 'the gesture was not wiped');
});

test('touch (executed): blur, a hidden tab and lostpointercapture clear the pointers; a pending edit is reverted, not committed', function () {
  var r = makeRig({ takes: [{ id: 'take-1', label: 'A', track: 'v1', t0: 0, t1: 4, enabled: true, channels: { x: [{ t: 0, v: 0 }, { t: 4, v: 1 }] } }] });
  r.setHit(blockTake);
  r.H.pointerdown(ev(1, 150, 100)); r.H.pointermove(ev(1, 260, 100));
  assert.ok(r.State.takes[0].t0 > 0, 'the take moved while dragging');
  r.H['window:blur']();
  assert.equal(r.State.takes[0].t0, 0, 'the blur put the take back');
  assert.equal(r.tlG, null); assert.deepEqual(Object.keys(r.tlPtrs), []);
  assert.ok(!r.log.committed, 'nothing committed');
  r.H.pointerdown(ev(2, 150, 100, { isPrimary: true }));
  r.doc.hidden = true; r.H['document:visibilitychange']();
  assert.equal(r.tlG, null); assert.deepEqual(Object.keys(r.tlPtrs), []);
  r.doc.hidden = false;
  r.H.pointerdown(ev(3, 150, 100, { isPrimary: true })); r.H.pointermove(ev(3, 260, 100));
  r.H.lostpointercapture(ev(3, 260, 100));
  assert.equal(r.State.takes[0].t0, 0, 'lost capture is a cancel');
  assert.equal(r.tlG, null);
});

test('touch (executed): a pan in Fit keeps Fit, freezes nothing and says why; zoomed in it pans and drops Fit', function () {
  var r = makeRig({ fit: true });
  r.setHit({ zone: 'lane' });
  r.H.pointerdown(ev(1, 300, 100)); r.H.pointermove(ev(1, 360, 100)); r.H.pointerup(ev(1, 360, 100));
  assert.equal(r.TL.fit, true, 'Fit stays on');
  assert.equal(r.TL.view.scrollSec, 0, 'the view did not move');
  assert.deepEqual(r.log.hints, ['The whole composition fits. Zoom in to scroll.']);
  var z = makeRig();
  z.H.pointerdown(ev(1, 300, 100)); z.H.pointermove(ev(1, 200, 100));
  assert.equal(z.TL.fit, false);
  assert.ok(z.TL.view.scrollSec > 0, 'the finger moved the view');
  assert.equal(z.log.hints.length, 0);
});

test('touch (executed): the strip press in Fit shows the hint; on the thumb the drag keeps its distance; on the empty track it jumps', function () {
  var f = makeRig({ fit: true });
  f.setHit({ zone: 'pan' }); f.H.pointerdown(ev(1, 300, 290));
  assert.equal(f.TL.fit, true); assert.equal(f.log.hints.length, 1); assert.equal(f.tlG.mode, 'none');
  var r = makeRig();
  r.setHit({ zone: 'pan' });
  var th = lib.stripThumb(r.TL.view, 60, 100, 900 - 8, 800);
  r.H.pointerdown(ev(1, th.x + th.w / 2, 290)); // on the thumb: no jump
  assert.equal(r.TL.view.scrollSec, 0);
  r.H.pointermove(ev(1, th.x + th.w / 2 + 30, 290));
  var th2 = lib.stripThumb(r.TL.view, 60, 100, 900 - 8, 800);
  assert.ok(near(th2.x - th.x, 30, 1e-6), 'the thumb moved as far as the finger');
  var j = makeRig();
  j.setHit({ zone: 'pan' });
  j.H.pointerdown(ev(1, 800, 290)); // empty track, far right
  assert.ok(j.TL.view.scrollSec > 0, 'the press jumped');
});

test('touch (executed): a manual pan while playing holds the follow; not playing sets no hold', function () {
  var r = makeRig({ playing: true });
  r.H.pointerdown(ev(1, 300, 100)); r.H.pointermove(ev(1, 200, 100));
  assert.ok(r.TL.followHoldUntil > 0, 'the hold is set');
  var s = makeRig({ playing: false });
  s.H.pointerdown(ev(1, 300, 100)); s.H.pointermove(ev(1, 200, 100));
  assert.equal(s.TL.followHoldUntil, 0);
});

['grip', 'handle'].forEach(function (zone) {
  test('touch (executed): a press on a take ' + zone + ' that jitters inside the slop is a tap (no nudge, opens the quick edit); past the slop it edits', function () {
    var mk = function () { return makeRig({ takes: [{ id: 'take-1', label: 'A', track: 'v1', t0: 0, t1: 4, enabled: true, channels: { x: [{ t: 0, v: 0 }, { t: 4, v: 1 }] } }] }); };
    var hit = { zone: zone, edge: 'end', block: blockTake.block };
    var r = mk(); r.setHit(hit);
    var before = JSON.stringify(r.State.takes[0]);
    r.H.pointerdown(ev(1, 200, 100)); r.H.pointermove(ev(1, 204, 101)); r.H.pointermove(ev(1, 198, 99)); r.H.pointerup(ev(1, 198, 99));
    assert.equal(JSON.stringify(r.State.takes[0]), before, 'the take is unchanged');
    assert.ok(!r.log.committed, 'no history entry');
    assert.equal(r.log.qe, 1, 'the quick edit opened');
    var m = mk(); m.setHit(hit);
    m.H.pointerdown(ev(1, 200, 100)); m.H.pointermove(ev(1, 230, 100)); m.H.pointerup(ev(1, 230, 100));
    assert.notEqual(JSON.stringify(m.State.takes[0]), before, 'a real drag edits');
    assert.ok(m.log.committed);
    assert.equal(m.log.qe, 0);
  });
});

test('touch (executed): a drag trim refused by the take.sound rule explains itself once per gesture, a plain trim does not', function () {
  var mk = function (sound) {
    var t = { id: 'take-1', label: 'A', track: 'v1', t0: 0, t1: 4, enabled: true, channels: { x: [{ t: 0, v: 0 }, { t: 1, v: 1 }], y: [{ t: 0, v: 0 }, { t: 3, v: 1 }] } };
    if (sound) t.sound = { param: 'pitch', from: 'x', amount: 0.5 };
    return makeRig({ takes: [t] });
  };
  var r = mk(true);
  r.setHit({ zone: 'handle', edge: 'start', block: blockTake.block });
  r.H.pointerdown(ev(1, 100, 100));
  var pps = r.TL.view.pxPerSec;
  r.H.pointermove(ev(1, 100 + 2.5 * pps, 100)); // start to 2.5 s: x has no key after 1 s
  r.H.pointermove(ev(1, 100 + 2.6 * pps, 100));
  r.H.pointermove(ev(1, 100 + 2.7 * pps, 100));
  assert.equal(r.log.errors.length, 1, 'one message for the whole gesture');
  assert.ok(/Sound to Off/.test(r.log.errors[0]));
  var q = mk(false);
  q.setHit({ zone: 'handle', edge: 'start', block: blockTake.block });
  q.H.pointerdown(ev(1, 100, 100)); q.H.pointermove(ev(1, 100 + 2.5 * q.TL.view.pxPerSec, 100));
  assert.equal(q.log.errors.length, 0);
});

test('quick edit (executed): the Seam quick edit does not offer the Sound workshop (the Seam panel is on the stage)', function () {
  var seg = between2('function qeBuildOther', 'function buildQuickEdit');
  var seam = seg.slice(seg.indexOf("s.kind === 'seam'"), seg.indexOf('} else {', seg.indexOf("s.kind === 'seam'")));
  assert.ok(/wsCtx = 'PALCO'/.test(seam), 'the Seam branch targets the stage');
  var names = new Function(between2('var QE_WS_NAMES', '/* Icon paths') + '\nreturn { qeWsName: qeWsName };')().qeWsName;
  assert.equal(names('PALCO'), 'Stage');
  assert.notEqual(names('PALCO'), 'PALCO');
});

test('quick edit (executed): the take Split check runs again only when the playhead or the take changes', function () {
  var calls = 0, now = 1;
  var tk = { id: 'take-1', t0: 0, t1: 4 };
  var QE = { takeSplit: null, split: null };
  var State = { takes: [tk] };
  var btn = { disabled: false, title: '' }, note = { textContent: '', hidden: true };
  var writes = 0;
  ['disabled', 'title'].forEach(function (k) { var v = btn[k]; Object.defineProperty(btn, k, { get: function () { return v; }, set: function (x) { writes++; v = x; } }); });
  QE.takeSplit = { btn: btn, id: 'take-1', note: note };
  new Function('QE', 'State', 'Clock', 'tlTakeIndex', 'takeSplitReason', 'quickEditCanSplit',
    between2('function qeSyncSplit()', '/** The small picture') + '\nthis.run = qeSyncSplit;').call(
    (function (o) { return o; })(QE.__h = {}), QE, State, { now: function () { return now; } },
    function () { return 0; }, function (t, n) { calls++; return n > 2 ? 'Move the playhead inside this take to split it.' : ''; }, function () { return true; });
  var run = QE.__h.run;
  run(); run(); run();
  assert.equal(calls, 1, 'three renders at the same playhead check once');
  now = 3; run(); run();
  assert.equal(calls, 2, 'a new playhead checks again');
  assert.equal(btn.disabled, true); assert.ok(/playhead/.test(btn.title));
  var w = writes; run(); assert.equal(writes, w, 'no DOM writes when nothing changed');
  State.takes[0] = { id: 'take-1', t0: 0, t1: 2.5 }; run();
  assert.equal(calls, 3, 'a changed take checks again');
});
