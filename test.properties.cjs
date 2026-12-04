'use strict';
/**
 * test.properties.cjs - Round 9 FEAT-002, Experiment B: property-based tests with a small seeded PRNG (mulberry32), no new deps.
 * Pure logic and the real commitGesture / refreshEffective / Sound governor source are extracted from index.html.
 * Every property runs N cases (default 200). The seed is printed in every failure message so a run can be replayed:
 *   STAGE_PROP_SEED=12345 node --test test.properties.cjs      (STAGE_PROP_N overrides the case count)
 * Not exercised here (needs Web Audio or a browser): what anything sounds like, real AudioContext scheduling, pointer events.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var b0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b0, e0) + '\nreturn { validateProject: validateProject, validateTheatre: validateTheatre, validateSeam: validateSeam,' +
  ' composeChannels: composeChannels, makeTake: makeTake, normalizeTakes: normalizeTakes, channelsFromKeyframes: channelsFromKeyframes,' +
  ' keyframesFromChannels: keyframesFromChannels, exportableProject: exportableProject, buildPlayerHtml: buildPlayerHtml,' +
  ' applyTakeSoundToNote: applyTakeSoundToNote, takeSoundValue: takeSoundValue, createHistory: createHistory,' +
  ' moveTake: moveTake, resizeTake: resizeTake, moveNote: moveNote, resizeNote: resizeNote, moveSeamPerformance: moveSeamPerformance,' +
  ' resizeSeamPerformance: resizeSeamPerformance, createSoundGovernor: createSoundGovernor, newTheatre: newTheatre, addLayer: addLayer,' +
  ' addActor: addActor, moveActor: moveActor, makeInstance: makeInstance, insertChildInto: insertChildInto, editDef: editDef,' +
  ' resolveActorsAt: resolveActorsAt, wouldCreateCycle: wouldCreateCycle, removeActor: removeActor, closeGesture: closeGesture };')();

function fnSource(name) {
  var i = html.indexOf('function ' + name + '(');
  if (i === -1) throw new Error(name + ' source not found');
  var depth = 0, j = html.indexOf('{', i);
  for (var k = j; k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}') { depth--; if (depth === 0) return html.slice(i, k + 1); }
  }
  throw new Error(name + ' is unbalanced');
}

var room = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'room-three-times.json')));
var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
function clone(o) { return JSON.parse(JSON.stringify(o)); }

/* ── seeded generator ── */
var BASE_SEED = process.env.STAGE_PROP_SEED !== undefined ? (parseInt(process.env.STAGE_PROP_SEED, 10) >>> 0) : 20261204;
var N = process.env.STAGE_PROP_N ? parseInt(process.env.STAGE_PROP_N, 10) : 200;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gen(rnd) {
  return {
    f: function (lo, hi) { return lo + (hi - lo) * rnd(); },
    i: function (lo, hi) { return lo + Math.floor((hi - lo + 1) * rnd()); },
    pick: function (arr) { return arr[Math.floor(rnd() * arr.length)]; },
    bool: function (p) { return rnd() < (p === undefined ? 0.5 : p); }
  };
}
/** property(name, fn): runs fn(g, caseNo) N times with a per-case seed. A failure is rethrown with the seed and case. */
function property(name, fn) {
  test('property: ' + name, function () {
    for (var c = 0; c < N; c++) {
      var seed = (BASE_SEED + c * 7919) >>> 0;
      try { fn(gen(mulberry32(seed)), c); }
      catch (e) {
        e.message = 'FAILED property "' + name + '" case ' + c + ' seed=' + seed + ' (replay: STAGE_PROP_SEED=' + seed + ' STAGE_PROP_N=1 node --test test.properties.cjs)\n' + e.message;
        throw e;
      }
    }
  });
}

/* ── generators for takes, notes, projects ── */
function genSamples(g, t0, n, dtMin) {
  var xs = [], ys = [], t = t0;
  for (var i = 0; i < n; i++) { xs.push({ t: t, v: g.f(0, 1) }); ys.push({ t: t, v: g.f(0, 1) }); t += g.f(dtMin, 0.4); }
  return { x: xs, y: ys };
}
function genTake(g, id, track) {
  var t0 = g.f(0, 10), s = genSamples(g, t0, g.i(2, 30), 0.02);
  var t1 = s.x[s.x.length - 1].t;
  var tk = P.makeTake(track || g.pick(['v1', 'v2']), t0, t1, s, { id: id, label: 'T ' + id, minDt: 0.1 });
  if (g.bool(0.6) && tk.channels.x) tk.sound = { param: g.pick(['pitch', 'gain', 'filter']), from: g.pick(['x', 'y'].filter(function (p) { return tk.channels[p]; })), amount: g.f(0, 1) };
  return tk;
}
function genNotes(g, n) {
  var out = [], t = 0;
  for (var i = 0; i < n; i++) { t += g.f(0.05, 1); out.push({ t: Math.round(t * 1000) / 1000, hz: g.f(55, 1760), vel: g.f(0.1, 1), bright: g.f(0, 1), src: g.pick(['keys', 'theremin']), dur: g.f(0.1, 1) }); }
  return out;
}
function genProject(g) {
  var p = clone(g.bool(0.2) ? dog : room);
  var n = g.i(0, 5), takes = [];
  for (var i = 0; i < n; i++) takes.push(genTake(g, 'take-' + (i + 1)));
  p.takes = takes;
  p.notes = genNotes(g, g.i(0, 20));
  return p;
}
function finiteNote(n) { return isFinite(n.hz) && n.hz > 0 && isFinite(n.vel) && n.vel >= 0 && n.vel <= 1.0000001 && isFinite(n.bright) && n.bright >= 0 && n.bright <= 1; }

/* ── 1. Save / Open ── */
property('Save then Open keeps a valid composition unchanged, and a broken one is rejected without being touched', function (g) {
  var p = genProject(g);
  var v = P.validateProject(p);
  assert.equal(v.ok, true, v.errors && v.errors.join(' | '));
  var saved = JSON.stringify(p);
  var opened = JSON.parse(saved);
  assert.equal(P.validateProject(opened).ok, true);
  assert.deepEqual(opened, p, 'a round trip keeps every field');
  var norm = P.normalizeTakes(opened.takes).takes;
  assert.deepEqual(norm.map(function (t) { return t.id; }), p.takes.map(function (t) { return t.id; }), 'Open keeps every take and its id');
  norm.forEach(function (t, i) { assert.deepEqual(t.sound, p.takes[i].sound, 'Open keeps the sound relation'); });
  // validate-before-mutate: a corrupted copy is refused and the object it was judged on is not changed
  var bad = clone(p), snap;
  var how = g.i(0, 4);
  if (how === 0) bad.bpm = 'fast'; else if (how === 1) bad.version = 2; else if (how === 2) bad.sceneText = 5;
  else if (how === 3) { if (!bad.takes.length) bad.bpm = -1; else { bad.takes[0].sound = { param: 'volume', from: 'x', amount: 2 }; } }
  else bad.shots = 'none';
  snap = JSON.stringify(bad);
  assert.equal(P.validateProject(bad).ok, false, 'corruption kind ' + how);
  assert.equal(JSON.stringify(bad), snap, 'validateProject never mutates');
});

/* ── 2. takes and foreign channels ── */
property('takes never change another track or a channel they do not record, and never change the base', function (g) {
  var p = genProject(g);
  var base = {
    v1: p.channels && p.channels.v1 ? clone(p.channels.v1) : P.channelsFromKeyframes(p.keyframes.v1),
    v2: p.channels && p.channels.v2 ? clone(p.channels.v2) : P.channelsFromKeyframes(p.keyframes.v2)
  };
  var baseSnap = JSON.stringify(base), takesSnap = JSON.stringify(p.takes);
  var out = P.composeChannels(base, p.takes);
  assert.equal(JSON.stringify(base), baseSnap, 'composeChannels leaves the base channels untouched');
  assert.equal(JSON.stringify(p.takes), takesSnap, 'composeChannels leaves the takes untouched');
  ['v1', 'v2'].forEach(function (tr) {
    ['x', 'y', 'scale', 'rot', 'alpha'].forEach(function (ch) {
      var touched = p.takes.some(function (tk) { return tk.track === tr && tk.enabled !== false && tk.channels[ch]; });
      if (!touched) assert.deepEqual(out[tr][ch], base[tr][ch], tr + '.' + ch + ' has no take and must equal the base');
    });
  });
  // no enabled take at all: composition equals the base
  var off = p.takes.map(function (tk) { var c = clone(tk); c.enabled = false; return c; });
  assert.deepEqual(P.composeChannels(base, off), P.composeChannels(base, []), 'disabled takes change nothing');
});

/* ── 3. gesture sequences through the real commitGesture, timeline validity, Undo ── */
function session(g) {
  var base = clone(room);
  var State = { keyframes: clone(base.keyframes), takes: [], nextTakeId: 1, effective: null,
    channels: { v1: P.channelsFromKeyframes(base.keyframes.v1), v2: P.channelsFromKeyframes(base.keyframes.v2) } };
  var hist = P.createHistory(50);
  var snaps = [];
  function snapshot() { return JSON.stringify({ channels: State.channels, takes: State.takes }); }
  var env = { State: State, P: P, noop: function () {}, Clock: { now: function () { return 1; } },
    record: function (label) { var s = snapshot(); hist.push(s, label); snaps.push(s); } };
  var factory = new Function('env',
    'var State=env.State, makeTake=env.P.makeTake, composeChannels=env.P.composeChannels, keyframesFromChannels=env.P.keyframesFromChannels,' +
    'recordHistory=env.record, renderTakes=env.noop, renderKfTable=env.noop, renderTimeline=env.noop, renderStage=env.noop, Clock=env.Clock, CAPTURE_MIN_DT=0.1;\n' +
    fnSource('refreshEffective') + '\n' + fnSource('commitGesture') + '\nreturn { commit: commitGesture, refresh: refreshEffective };');
  var api = factory(env);
  api.refresh();
  env.record('Open');
  return { State: State, api: api, hist: hist, snaps: snaps, base: base };
}
function genGesture(g) {
  var t0 = g.f(0, 12), s = genSamples(g, t0, g.i(1, 25), 0.005);
  return { track: g.pick(['v1', 'v2']), label: 'Take', samples: { x: s.x, y: s.y, scale: [], rot: [] } };
}

property('random gesture sequences keep the timeline valid: monotonic key times, finite values, validateProject ok, earlier takes untouched', function (g) {
  var s = session(g), n = g.i(1, 12), prevTakes = [];
  for (var i = 0; i < n; i++) {
    s.api.commit(genGesture(g));
    // earlier takes are never rewritten by a later gesture
    prevTakes.forEach(function (snap, k) { assert.equal(JSON.stringify(s.State.takes[k]), snap, 'take ' + k + ' unchanged after later gesture'); });
    prevTakes = s.State.takes.map(function (t) { return JSON.stringify(t); });
  }
  ['v1', 'v2'].forEach(function (tr) {
    var kf = s.State.keyframes[tr];
    for (var k = 1; k < kf.length; k++) assert.ok(kf[k].t >= kf[k - 1].t, tr + ' key times are monotonic at ' + k);
    kf.forEach(function (key) { ['t', 'x', 'y', 'scale'].forEach(function (f) { assert.ok(isFinite(key[f]), tr + ' ' + f + ' finite'); }); });
  });
  var proj = clone(s.base);
  proj.keyframes = clone(s.State.keyframes); proj.channels = clone(s.State.channels); proj.takes = clone(s.State.takes);
  var v = P.validateProject(proj);
  assert.equal(v.ok, true, v.errors && v.errors.join(' | '));
  var ids = s.State.takes.map(function (t) { return t.id; });
  assert.equal(new Set(ids).size, ids.length, 'take ids are unique');
});

property('Undo restores the corresponding earlier state, step by step, and Redo returns', function (g) {
  var s = session(g), n = g.i(1, 10);
  for (var i = 0; i < n; i++) s.api.commit(genGesture(g));
  var steps = s.hist.depth();
  assert.equal(steps, s.snaps.length - 1);
  for (var k = steps - 1; k >= 0; k--) assert.equal(s.hist.undo(), s.snaps[k], 'undo to snapshot ' + k);
  assert.equal(s.hist.undo(), null, 'nothing before the baseline');
  for (k = 1; k <= steps; k++) assert.equal(s.hist.redo(), s.snaps[k], 'redo to snapshot ' + k);
  var base = JSON.parse(s.snaps[0]);
  assert.equal(base.takes.length, 0, 'the baseline has no gesture take');
});

/* ── 4. transformations keep originals ── */
property('moving, resizing and trimming never modify the original take, note or performance, and the result stays valid', function (g) {
  var tk = genTake(g, 'take-1', 'v1'), total = g.f(5, 40);
  var tkSnap = JSON.stringify(tk);
  var moved = P.moveTake(tk, g.f(-10, 10), total);
  var resized = P.resizeTake(tk, g.pick(['start', 'end']), g.f(0, 20), total);
  assert.equal(JSON.stringify(tk), tkSnap, 'original take unchanged');
  [moved, resized].forEach(function (r) {
    if (!r) return;
    assert.ok(r.t0 <= r.t1 && r.t0 >= 0, 'window ordered');
    Object.keys(r.channels).forEach(function (ch) { r.channels[ch].forEach(function (k) { assert.ok(k.t >= r.t0 - 1e-9 && k.t <= r.t1 + 1e-9, 'keys inside window'); }); });
    // the relation to sound belongs to the take and travels with it
    assert.deepEqual(r.sound, tk.sound, 'take.sound survives a move or resize');
    var pj = clone(room); pj.takes = [clone(r)];
    var vr = P.validateProject(pj);
    assert.equal(vr.ok, true, 'a moved or resized take is still a valid take: ' + (vr.errors || []).join(' | '));
  });
  var note = genNotes(g, 1)[0], nSnap = JSON.stringify(note);
  P.moveNote(note, g.f(-5, 5), total); P.resizeNote(note, g.pick(['start', 'end']), g.f(0, 20), total);
  assert.equal(JSON.stringify(note), nSnap, 'original note unchanged');
  var perf = { id: 's1', label: 'x', t0: g.f(0, 10), dur: g.f(1, 20), enabled: true, rules: {}, touches: [] };
  var pSnap = JSON.stringify(perf);
  var mv = P.moveSeamPerformance(perf, g.f(-10, 10), total), rs = P.resizeSeamPerformance(perf, g.f(0, 60), total);
  assert.equal(JSON.stringify(perf), pSnap, 'original performance unchanged');
  assert.ok(mv.t0 >= 0 && isFinite(mv.t0) && rs.dur > 0 && isFinite(rs.dur));
});

property('exporting a player never changes the project, bakes a finite result and leaves the original recoverable', function (g) {
  var p = genProject(g);
  var snap = JSON.stringify(p);
  var out = P.exportableProject(p);
  assert.equal(JSON.stringify(p), snap, 'exportableProject does not touch the original');
  assert.deepEqual(out.takes, []);
  out.notes.forEach(function (n) { assert.ok(finiteNote(n), 'baked note stays sound-safe: ' + JSON.stringify(n)); });
  assert.equal(out.notes.length, p.notes.length);
  var v = P.validateProject(out);
  assert.equal(v.ok, true, v.errors && v.errors.join(' | '));
  assert.equal(P.buildPlayerHtml(p), P.buildPlayerHtml(clone(p)), 'same project gives the same player');
});

/* ── 5. Stop Sound keeps cutting ── */
property('after Stop Sound nothing starts or reopens until Sound on, whatever order sources arrive in', function (g) {
  var gain = { gain: { value: 0.62, cancelScheduledValues: function () {} } };
  var Gov = P.createSoundGovernor({ getMaster: function () { return gain; }, level: 0.62 });
  var groupCalls = 0;
  Gov.registerGroup('seam', function () { groupCalls++; });
  function node() { var n = { started: false, stopped: false, stop: function () { n.stopped = true; } }; return n; }
  var kinds = ['sequencer', 'pad', 'keys', 'theremin', 'notes', 'actor'];
  var cut = false, live = [];
  for (var i = 0; i < g.i(5, 60); i++) {
    var op = g.pick(['track', 'track', 'track', 'stopAll', 'soundOn', 'stopVoices', 'sync']);
    if (op === 'track') {
      var n = node(), accepted = Gov.track(g.pick(kinds), n);
      assert.equal(accepted, !cut, 'track accepted only while sound is on');
      if (cut) assert.equal(n.stopped, true, 'a node refused while cut is stopped, never started');
      else live.push(n);
    } else if (op === 'stopAll') {
      var before = groupCalls; Gov.stopAll(); cut = true;
      assert.equal(groupCalls, before + 1, 'groups are silenced');
      live.forEach(function (x) { assert.equal(x.stopped, true, 'every live node is stopped'); }); live = [];
    } else if (op === 'soundOn') { Gov.soundOn(); cut = false; }
    else if (op === 'stopVoices') { Gov.stopVoices(); live.forEach(function (x) { assert.equal(x.stopped, true); }); live = []; }
    else Gov.sync();
    assert.equal(Gov.isCut(), cut, 'cut state follows only stopAll and soundOn');
    assert.equal(gain.gain.value, cut ? 0 : 0.62, 'master gain is 0 exactly while cut');
  }
});

property('a take.sound bend never makes a note unplayable, however many relations overlap', function (g) {
  var takes = [], n = g.i(0, 6);
  for (var i = 0; i < n; i++) takes.push(genTake(g, 'take-' + (i + 1), 'v1'));
  var tSnap = JSON.stringify(takes);
  genNotes(g, 15).forEach(function (note) {
    var nSnap = JSON.stringify(note);
    var out = P.applyTakeSoundToNote(note, takes);
    assert.ok(finiteNote(out), 'bent note finite and in range: ' + JSON.stringify(out));
    assert.equal(JSON.stringify(note), nSnap, 'stored note unchanged');
    assert.deepEqual(P.applyTakeSoundToNote(note, []), { hz: note.hz, vel: note.vel, bright: note.bright }, 'no relation, original returned');
  });
  assert.equal(JSON.stringify(takes), tSnap, 'takes unchanged');
});

/* ── 6. relations, Theatre and Seam: no invalid state, no runaway cycles ── */
property('random Theatre edits are either refused with a message or leave a valid theatre; containment never cycles', function (g) {
  var t = P.newTheatre(), comps = [], actors = [];
  var r = P.addLayer(t, 'Back'); assert.equal(r.ok, true); t = r.theatre;
  for (var i = 0; i < g.i(5, 40); i++) {
    var op = g.pick(['add', 'add', 'instance', 'insert', 'insert', 'edit', 'remove']), res = null;
    if (op === 'add') {
      res = P.addActor(t, { name: 'A' + i, kind: g.pick(['photo', 'composition']), ref: { type: 'composition', id: 'n' + i }, t0: g.f(0, 5), dur: g.f(0.5, 8) });
      if (res.ok) actors.push(res.id);
    } else if (op === 'instance' && actors.length) {
      res = P.makeInstance(t, g.pick(actors));
      if (res.ok && res.defId) comps.push(res.defId);
    } else if (op === 'insert' && comps.length) {
      var parent = g.pick(comps), child = g.pick(comps);
      var predicted = P.wouldCreateCycle(t, parent, child);
      res = P.insertChildInto(t, parent, { name: 'c', kind: 'composition', defId: child, ref: { type: 'composition', id: 'c' }, dur: 2 });
      if (parent === child || predicted) assert.equal(res.ok, false, 'a cycle is refused');
    } else if (op === 'edit' && comps.length) res = P.editDef(t, g.pick(comps), { name: 'N' + i });
    else if (op === 'remove' && actors.length) { var id = g.pick(actors); res = P.removeActor(t, id); if (res.ok) actors = actors.filter(function (a) { return a !== id; }); }
    if (!res) continue;
    if (res.ok) t = res.theatre; else assert.equal(typeof res.error, 'string', 'a refusal explains itself');
    var errs = P.validateTheatre(t);
    assert.equal(errs.length, 0, errs.join(' | '));
  }
  // resolving terminates and returns finite placed actors at any time
  [0, g.f(0, 10), 100].forEach(function (time) {
    var list = P.resolveActorsAt(t, time);
    assert.ok(Array.isArray(list) && list.length <= 5000, 'resolve is bounded');
    list.forEach(function (a) { assert.ok(isFinite(a.x) && isFinite(a.y) && isFinite(a.scale) && a.opacity >= 0 && a.opacity <= 1.0000001); });
  });
  var proj = clone(room); proj.theatre = t;
  var v = P.validateProject(proj);
  assert.equal(v.ok, true, v.errors && v.errors.join(' | '));
});

/* ── regression for the defect this file found: tlCloneTake dropped take.sound, so moving or resizing a take on the timeline
 *  silently removed its sound relation (before: sound undefined after moveTake; after: the relation travels with the take). ── */
test('regression: moveTake and resizeTake keep take.sound (found by the property above, seed 20269123)', function () {
  var tk = clone(room.takes[0]);
  assert.ok(tk.sound, 'the example take carries a relation');
  assert.deepEqual(P.moveTake(tk, 1.5, 40).sound, tk.sound);
  var r = P.resizeTake(tk, 'end', tk.t1 + 0.5, 40);
  assert.deepEqual(r.sound, tk.sound);
  assert.notEqual(r.sound, tk.sound, 'a copy, not the same object');
});

/* ── open item D (R10_DESIGN_NOTES.md): resizeTake kept take.sound after the trim removed the sound's "from" channel, and
 *  normalizeTakes then dropped the relation silently on reload. The trim that would drop the channel is now refused. ── */
test('item D: a trim that would remove the sound\'s from channel is refused, never kept with a dangling relation', function () {
  var tk = P.makeTake('v1', 0, 4, { x: [{ t: 0, v: 0 }, { t: 1, v: 1 }], y: [{ t: 0, v: 0 }, { t: 3, v: 1 }] }, { id: 'take-1', label: 'A', minDt: 0.01 });
  tk.sound = { param: 'pitch', from: 'x', amount: 0.5 };
  var snap = JSON.stringify(tk);
  assert.equal(P.resizeTake(tk, 'start', 2, 40), null, 'x has no key after 2 s, so the trim is refused');
  assert.equal(JSON.stringify(tk), snap, 'the original is untouched');
  var ok = P.resizeTake(tk, 'end', 3.5, 40);
  assert.ok(ok && ok.sound && ok.channels.x, 'a trim that keeps the channel keeps the relation');
  var gone = P.resizeTake(tk, 'end', 0.5, 40);
  assert.ok(gone === null || (gone.sound && gone.channels[gone.sound.from]), 'whatever resizeTake returns is consistent');
  var tk2 = clone(tk); tk2.sound = { param: 'pitch', from: 'y', amount: 0.5 };
  var r2 = P.resizeTake(tk2, 'start', 2, 40);
  assert.ok(r2 && r2.sound && r2.channels.y && !r2.channels.x, 'dropping another channel is fine');
  var back = P.normalizeTakes([r2]);
  assert.deepEqual(back.takes[0].sound, r2.sound, 'reload keeps what resizeTake returned');
});
