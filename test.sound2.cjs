'use strict';
/**
 * test.sound2.cjs - First gesture, FEAT-003: the living sound atelier. Pure active-step helper, pad flash and trigger path,
 * step toggle with one undo entry, markup order and CSS minimum sizes. Not a browser: no real layout, touch or audio.
 * STAGE_SOUND2_HTML=<path> runs the same tests against another copy of the page.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(process.env.STAGE_SOUND2_HTML || path.join(__dirname, 'index.html'));
var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

function slice(startMarker, endMarker) {
  var a = html.indexOf(startMarker);
  assert.ok(a >= 0, 'missing: ' + startMarker);
  var b = html.indexOf(endMarker, a);
  assert.ok(b > a, 'missing end: ' + endMarker);
  return html.slice(a, b);
}

/* ── pure helper ── */
var activeStep = (function () {
  var src = html.match(/function activeStep\([\s\S]*?\n\}/);
  if (!src) return undefined;
  return new Function(src[0] + '\nreturn activeStep;')();
})();

test('activeStep: step under the playhead from time and BPM, same grid as the Scheduler', function () {
  assert.equal(typeof activeStep, 'function');
  // 120 BPM: a sixteenth is 0.125 s
  assert.equal(activeStep(0, 120, 16), 0);
  assert.equal(activeStep(0.124, 120, 16), 0);
  assert.equal(activeStep(0.125, 120, 16), 1);
  assert.equal(activeStep(0.37, 120, 16), 2);
  assert.equal(activeStep(1.99, 120, 16), 15);
  assert.equal(activeStep(2.0, 120, 16), 0, 'wraps after 16 steps');
  assert.equal(activeStep(2.125, 120, 16), 1);
  assert.equal(activeStep(1, 60, 16), 4, 'at 60 BPM a sixteenth is 0.25 s');
  assert.equal(activeStep(-1, 120, 16), -1);
  assert.equal(activeStep(1, 0, 16), -1);
  assert.equal(activeStep(NaN, 120, 16), -1);
});

/* ── pad press: pulse state and the existing trigger path ── */
function padHarness(audioOn) {
  var calls = [], classes = {};
  var els = ['.pad', '.seq-label'].map(function (sel) {
    return { classList: { add: function (c) { classes[sel + c] = true; }, remove: function (c) { delete classes[sel + c]; } } };
  });
  var src = slice('var padPulse', '/** Move the playhead column') + '\n' + slice('function hitPad(inst)', 'Array.prototype.forEach.call(document.querySelectorAll(\'#pads .pad\')');
  var f = new Function('document', 'performance', 'setTimeout', 'audioCtx', 'AudioEngine', 'Fx', 'padRecArmed', 'Clock', 'sampleTrack', 'fxBurst', 'renderStage', 'fxAnimateWhileAlive', 'W', 'H', 'State',
    src + '\nreturn { hitPad: hitPad, padPulse: padPulse };');
  var timers = [];
  var api = f({ querySelectorAll: function () { return els; } }, { now: function () { return 1234; } }, function (fn) { timers.push(fn); },
    audioOn ? {} : null, { isInitialized: function () { return audioOn; }, triggerNow: function (i) { calls.push(i); return true; } },
    { particles: false }, false, { isPlaying: function () { return false; } }, null, null, null, null, 100, 100, {});
  return { api: api, calls: calls, classes: classes, timers: timers };
}

test('pad press: after Start Instrument the trigger path runs and the pad pulses', function () {
  var h = padHarness(true);
  h.api.hitPad('kick');
  assert.deepEqual(h.calls, ['kick']);
  assert.ok(h.api.padPulse.kick > 0, 'pulse state set');
  assert.equal(h.api.padPulse.rim, 0);
  assert.ok(h.classes['.padfire'] && h.classes['.seq-labelfire'], 'pad and its row label flash');
  h.timers.forEach(function (fn) { fn(); });
  assert.equal(h.classes['.padfire'], undefined, 'the flash clears itself');
});

test('pad press: before Start Instrument there is no audio, only the visual flash', function () {
  var h = padHarness(false);
  h.api.hitPad('hat');
  assert.deepEqual(h.calls, []);
  assert.ok(h.api.padPulse.hat > 0);
});

/* ── step toggle: SeqState and exactly one history entry ── */
test('step toggle: flips SeqState, sets aria-pressed and records one history entry', function () {
  var seqSrc = slice('var SeqState = (function', '/* Musical settings');
  var rendSrc = slice('function renderSequencer()', '/** Visual feedback for a voice');
  var rows = {};
  function el(tag) {
    var o = { tag: tag, children: [], dataset: {}, attrs: {}, cls: new Set(), listeners: {}, innerHTML: '', textContent: '',
      setAttribute: function (k, v) { o.attrs[k] = v; }, appendChild: function (c) { o.children.push(c); return c; },
      addEventListener: function (t, cb) { o.listeners[t] = cb; }, querySelector: function () { return o._label; }, _label: { label: true } };
    o.classList = { toggle: function (c, on) { if (on) o.cls.add(c); else o.cls.delete(c); }, add: function (c) { o.cls.add(c); }, remove: function (c) { o.cls.delete(c); } };
    Object.defineProperty(o, 'className', { set: function (v) { o.cls = new Set(v.split(' ')); }, get: function () { return Array.from(o.cls).join(' '); } });
    return o;
  }
  var doc = { getElementById: function (id) { return rows[id] || (rows[id] = el('div')); }, createElement: el };
  var hist = [];
  var f = new Function('document', 'recordHistory', 'renderTimeline', 'Clock', seqSrc + '\n' + rendSrc + '\nreturn { SeqState: SeqState, renderSequencer: renderSequencer, seqCells: function () { return seqCells; } };');
  var api = f(doc, function (l) { hist.push(l); }, function () {}, { now: function () { return 0; } });
  api.renderSequencer();
  var cells = api.seqCells().kick;
  assert.equal(cells.length, 16);
  assert.equal(cells[0].attrs['aria-pressed'], 'true', 'kick step 1 is on by default');
  assert.equal(cells[1].attrs['aria-pressed'], 'false');
  assert.match(cells[1].attrs['aria-label'], /kick step 2/);
  cells[1].listeners.click.call(cells[1]);
  assert.equal(api.SeqState.isActive('kick', 1), true);
  assert.equal(cells[1].attrs['aria-pressed'], 'true');
  assert.ok(cells[1].cls.has('active'));
  assert.deepEqual(hist, ['Step kick'], 'one undo entry');
  // groups of four beats
  var wrap = rows['seq-row-kick'].children[1];
  assert.equal(wrap.children.length, 4, 'four groups of four steps');
});

/* ── markup order and CSS ── */
test('markup: pads, then steps, then the other sound tools in a secondary section', function () {
  var sound = slice('id="ws-sound"', 'id="ws-objects"');
  var iPads = sound.indexOf('id="pads-panel"'), iSeq = sound.indexOf('id="ws-seq-card"'), iMore = sound.indexOf('id="sound-more"');
  assert.ok(iPads >= 0 && iPads < iSeq && iSeq < iMore, 'pads, steps, more');
  ['pane-keys', 'pane-theremin', 'pane-rhythm', 'pane-tone', 'pane-seam'].forEach(function (id) {
    assert.ok(sound.indexOf('id="' + id + '"') > iMore, id + ' sits below the steps');
  });
  assert.ok(/<details[^>]*id="sound-more"/.test(sound));
  assert.ok(/id="btn-pad-rec"[^>]*>Rec/.test(sound), 'Rec stays and is labelled');
  assert.ok(/class="seq-label v-kick"[^>]*data-inst="kick"/.test(sound), 'row labels are buttons');
});

test('css: large pads, 44px steps in beat groups, playhead, reduced motion', function () {
  assert.ok(/\.pad \{[^}]*min-height: 120px/.test(css), 'pads at least 120px tall');
  assert.ok(/#ws-sound #pads button \{[^}]*min-height: 120px/.test(css), 'the workshop override keeps the pads tall');
  assert.ok(/\.pad\.hit \{[^}]*transform: scale\(/.test(css) && /\.pad:active \{[^}]*scale\(/.test(css), 'pressed state');
  assert.ok(/\.seq-group \{[^}]*repeat\(4, minmax\(44px, 1fr\)\)/.test(css), 'four steps per beat group, 44px minimum');
  assert.ok(/\.seq-group \.seq-step \{[^}]*min-height: 44px[^}]*min-width: 44px/.test(css) || /\.seq-group \.seq-step \{[^}]*min-width: 44px[^}]*min-height: 44px/.test(css));
  assert.ok(/\.seq-group \.seq-step\.active \{[^}]*background: var\(--vc\)/.test(css), 'on steps are filled');
  assert.ok(/\.seq-step\.playhead/.test(css));
  assert.ok(/\.seq-steps \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/.test(css), 'two beat groups per row when narrow (8+8)');
  assert.ok(/@media \(min-width: 1100px\) \{ \.seq-steps \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/.test(css), 'four groups in a row when wide');
  assert.ok(/#qe-toolbar\[hidden\] \{ display: none; \}/.test(css), 'hidden quick edit toolbar is display none');
  assert.ok(css.indexOf('#qe-toolbar[hidden]') > css.indexOf('#qe-toolbar {'), 'hidden rule follows the display rule');
  assert.equal(/#sequencer \{[^}]*overflow-x: auto/.test(css), false, 'no horizontal scroll container');
  assert.ok(/@media \(prefers-reduced-motion: reduce\) \{ \.pad, \.pad\.hit, \.pad:active \{ transform: none/.test(css));
});

test('wiring: playhead from the clock, keyboard activation and keys kept', function () {
  assert.ok(/function updateSeqPlayhead\(t\)[\s\S]*?activeStep\(t, Clock\.getBPM\(\), SeqState\.getSteps\(\)\)/.test(html));
  assert.ok(/updateSeqPlayhead\(t\)/.test(slice('function renderStage(t)', 'var posV1')));
  assert.ok(/e\.detail === 0\) hitPad/.test(html), 'Enter and Space operate pads');
  assert.ok(/var PAD_KEYS = \{ a: 'kick', s: 'rim', d: 'hat' \}/.test(html));
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
});
