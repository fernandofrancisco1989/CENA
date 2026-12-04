'use strict';
/**
 * stage-inspector.cjs - read-only inspector for Stage project documents.
 *
 *   node tools/stage-inspector.cjs <file.json>      human readable report, exit 0 valid / 1 invalid / 2 usage
 *   node tools/stage-inspector.cjs --json <file>    the same report as JSON
 *   node tools/stage-inspector.cjs --counterproof   run the built-in synthetic counterproofs
 *
 * The validator is the app's own validateProject, extracted at load time from SECTION 1 of
 * ../index.html (not copied). The tool never writes any file and only reads the one path it is given.
 */
var fs = require('fs');
var path = require('path');
var textio = require('../examples/textio.cjs');

var START = '/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC';
var END = '/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK';
var MAX_BYTES = 32 * 1024 * 1024;
var EPS = 1e-9;

var core = null;
function loadCore() {
  if (core) return core;
  var html = textio.readText(path.join(__dirname, '..', 'index.html'));
  var b = html.indexOf(START), e = html.indexOf(END);
  if (b === -1 || e <= b) throw new Error('SECTION 1 not found in index.html');
  core = new Function(html.slice(b, e) +
    '\nreturn { validateProject: validateProject, totalDuration: totalDuration, betweenRules: betweenRules, projectFamilyCounts: projectFamilyCounts, validateTakeSound: validateTakeSound };')();
  return core;
}

function isNum(v) { return typeof v === 'number' && isFinite(v); }
function arr(v) { return Array.isArray(v) ? v : []; }
function obj(v) { return typeof v === 'object' && v !== null && !Array.isArray(v) ? v : null; }
function r3(v) { return Math.round(v * 1000) / 1000; }

/** inspect(doc) -> { valid, errors, summary, relations, warnings }. Never mutates doc. */
function inspect(doc) {
  var c = loadCore();
  var v = c.validateProject(doc);
  var out = { valid: !!v.ok, errors: v.ok ? [] : v.errors.slice(), summary: null, relations: [], warnings: [] };
  var d = obj(doc);
  if (!d) return out;

  var shots = arr(d.shots).filter(function (s) { return obj(s) && isNum(s.duration) && s.duration > 0; });
  var total = shots.length ? c.totalDuration(shots) : 0;
  var takes = arr(d.takes).filter(function (t) { return obj(t) && isNum(t.t0) && isNum(t.t1); });
  var notes = arr(d.notes).filter(function (n) { return obj(n) && isNum(n.t); });
  var perfs = arr(obj(d.seam) ? d.seam.performances : null)
    .filter(function (p) { return obj(p) && isNum(p.t0) && isNum(p.dur); });

  out.summary = {
    bpm: d.bpm, totalDuration: r3(total), shots: arr(d.shots).length, takes: arr(d.takes).length,
    notes: arr(d.notes).length, seamPerformances: arr(obj(d.seam) ? d.seam.performances : null).length,
    overlayStrokes: arr(d.overlayStrokes).length
  };
  var th = obj(d.theatre);
  if (th) out.summary.theatre = { actors: arr(th.actors).length, layers: arr(th.layers).length, defs: arr(th.defs).length };
  // the three timeline families and the format, counted by the same pure function the app's Stagehand uses (SECTION 1)
  var fc = c.projectFamilyCounts(doc);
  out.summary.families = { media: fc.media, sound: fc.sound, objects: fc.objects };
  out.summary.format = fc.format;

  var rel = out.relations, warn = out.warnings, i, j;
  function relate(kind, message, extra) {
    var r = { kind: kind, message: message };
    Object.keys(extra || {}).forEach(function (k) { r[k] = extra[k]; });
    rel.push(r);
  }

  // shot starts versus cumulative durations
  var acc = 0;
  arr(d.shots).forEach(function (s, k) {
    if (!obj(s) || !isNum(s.duration) || s.duration <= 0) return;
    if (isNum(s.start) && Math.abs(s.start - acc) > 1e-6) {
      relate('shot-start-mismatch', 'shots[' + k + '] starts at ' + r3(s.start) + ' s but the preceding shots end at ' + r3(acc) + ' s.',
        { shot: k, start: s.start, expected: r3(acc) });
    }
    acc += s.duration;
  });

  // takes: overlap on the same track, outside the composition, channel points outside the window
  for (i = 0; i < takes.length; i++) {
    var tk = takes[i];
    if (tk.t0 < -EPS || tk.t1 > total + EPS) {
      relate('take-outside-composition', 'take "' + tk.id + '" spans ' + r3(tk.t0) + '..' + r3(tk.t1) + ' s outside 0..' + r3(total) + ' s.',
        { take: tk.id, t0: tk.t0, t1: tk.t1, total: r3(total) });
    }
    for (j = i + 1; j < takes.length; j++) {
      var o = takes[j];
      if (o.track !== tk.track) continue;
      var lo = Math.max(tk.t0, o.t0), hi = Math.min(tk.t1, o.t1);
      if (hi - lo > EPS) {
        relate('take-overlap', 'takes "' + tk.id + '" and "' + o.id + '" overlap on ' + tk.track + ' for ' + r3(hi - lo) + ' s (' + r3(lo) + '..' + r3(hi) + ').',
          { track: tk.track, a: tk.id, b: o.id, from: r3(lo), to: r3(hi) });
      }
    }
    if (obj(tk.sound) && c.validateTakeSound && c.validateTakeSound(tk.sound, 's').length === 0) {
      var bent = notes.filter(function (n) { return n.t >= tk.t0 && n.t <= tk.t1; }).length;
      relate('take-sound-relation', 'take "' + tk.id + '" drives ' + tk.sound.param + ' from its own ' + tk.sound.from + ' movement (amount ' + tk.sound.amount +
        ') and bends ' + bent + ' note(s) inside ' + r3(tk.t0) + '..' + r3(tk.t1) + ' s. Notes and take samples are stored unchanged.',
        { take: tk.id, param: tk.sound.param, from: tk.sound.from, amount: tk.sound.amount, notes: bent });
    }
    var chs = obj(tk.channels) || {}, nPts = 0, outside = false;
    Object.keys(chs).forEach(function (k) {
      arr(chs[k]).forEach(function (p) {
        nPts++;
        if (obj(p) && isNum(p.t) && (p.t < tk.t0 - 1e-6 || p.t > tk.t1 + 1e-6)) outside = true;
      });
    });
    if (nPts === 0) warn.push({ code: 'empty-take', message: 'take "' + tk.id + '" has no channel points.' });
    if (outside) warn.push({ code: 'take-point-outside-window', message: 'take "' + tk.id + '" has channel points outside its own t0..t1 window.' });
  }

  // duplicate take ids
  var seen = {};
  arr(d.takes).forEach(function (t) {
    if (!obj(t) || typeof t.id !== 'string') return;
    if (seen[t.id]) warn.push({ code: 'duplicate-take-id', message: 'take id "' + t.id + '" is used more than once.' });
    seen[t.id] = true;
  });

  // notes
  var unsorted = false;
  notes.forEach(function (n, k) {
    if (k > 0 && n.t < notes[k - 1].t) unsorted = true;
    if (n.t > total + EPS) {
      relate('note-beyond-total', 'note ' + k + ' starts at ' + r3(n.t) + ' s, after the composition ends at ' + r3(total) + ' s.',
        { note: k, t: n.t, total: r3(total) });
    } else if (isNum(n.dur) && n.t + n.dur > total + EPS) {
      relate('note-tail-beyond-total', 'note ' + k + ' is held until ' + r3(n.t + n.dur) + ' s, past the end at ' + r3(total) + ' s.',
        { note: k, end: r3(n.t + n.dur), total: r3(total) });
    }
  });
  if (unsorted) warn.push({ code: 'unsorted-notes', message: 'notes are not sorted by time.' });

  // seam performances
  var seamIds = {};
  perfs.forEach(function (p, k) {
    if (typeof p.id === 'string') {
      if (seamIds[p.id]) warn.push({ code: 'duplicate-seam-id', message: 'seam performance id "' + p.id + '" is used more than once.' });
      seamIds[p.id] = true;
    }
    if (p.t0 + p.dur > total + EPS) {
      relate('seam-beyond-total', 'seam performance "' + p.id + '" ends at ' + r3(p.t0 + p.dur) + ' s, past the composition end at ' + r3(total) + ' s.',
        { performance: p.id, t0: p.t0, end: r3(p.t0 + p.dur), total: r3(total) });
    }
    if (arr(p.touches).length === 0) warn.push({ code: 'empty-seam-performance', message: 'seam performance "' + p.id + '" has no recorded touches.' });
    for (var m = k + 1; m < perfs.length; m++) {
      var q = perfs[m];
      var a = Math.max(p.t0, q.t0), b = Math.min(p.t0 + p.dur, q.t0 + q.dur);
      if (b - a > EPS) {
        relate('seam-overlap', 'seam performances "' + p.id + '" and "' + q.id + '" overlap for ' + r3(b - a) + ' s. Each keeps its own clocks.',
          { a: p.id, b: q.id, from: r3(a), to: r3(b) });
      }
    }
  });

  if (th) inspectTheatre(th, total, warn);
  return out;
}

/** Theatre integrity warnings (read only): dangling defId, actor outside the composition, actor on a missing layer,
 *  def that nothing uses. Structural errors are already reported by validateProject. */
function inspectTheatre(th, total, warn) {
  var layerIds = {}, defIds = {}, used = {};
  arr(th.layers).forEach(function (L) { if (obj(L) && typeof L.id === 'string') layerIds[L.id] = true; });
  arr(th.defs).forEach(function (D) { if (obj(D) && typeof D.id === 'string') defIds[D.id] = true; });
  function uses(a) { if (obj(a) && typeof a.defId === 'string') used[a.defId] = true; }
  var defById = {};
  arr(th.defs).forEach(function (D) { if (obj(D) && typeof D.id === 'string') defById[D.id] = D; });
  arr(th.actors).forEach(function (a) {
    if (!obj(a)) return;
    uses(a);
    // Round 7: a sound actor plays only when it carries a tone (ref.sound); without one it is valid but silent
    var src = typeof a.defId === 'string' && defById[a.defId] ? defById[a.defId] : a;
    if (src.kind === 'sound' && !(obj(src.ref) && obj(src.ref.sound))) {
      warn.push({ code: 'theatre-sound-silent', message: 'sound actor "' + a.id + '" has no tone (ref.sound), so it makes no sound.' });
    }
    if (typeof a.defId === 'string' && !defIds[a.defId]) warn.push({ code: 'theatre-dangling-def', message: 'actor "' + a.id + '" points at the missing def "' + a.defId + '".' });
    if (!layerIds[a.layerId]) warn.push({ code: 'theatre-missing-layer', message: 'actor "' + a.id + '" is on the missing layer ' + JSON.stringify(a.layerId) + '.' });
    if (isNum(a.t0) && isNum(a.dur) && (a.t0 < -EPS || a.t0 + a.dur > total + EPS)) {
      warn.push({ code: 'theatre-actor-outside-composition', message: 'actor "' + a.id + '" spans ' + r3(a.t0) + '..' + r3(a.t0 + a.dur) + ' s outside 0..' + r3(total) + ' s.' });
    }
  });
  arr(th.defs).forEach(function (D) {
    if (!obj(D)) return;
    arr(D.children).forEach(uses);
    arr(D.children).forEach(function (c) {
      if (obj(c) && typeof c.defId === 'string' && !defIds[c.defId]) warn.push({ code: 'theatre-dangling-def', message: 'child "' + c.id + '" of def "' + D.id + '" points at the missing def "' + c.defId + '".' });
    });
  });
  arr(th.defs).forEach(function (D) {
    if (obj(D) && typeof D.id === 'string' && !used[D.id]) warn.push({ code: 'theatre-unreferenced-def', message: 'def "' + D.id + '" is not used by any actor.' });
  });
}

/* ───────── counterproofs ───────── */

/** A small synthetic valid project (no private data, no media). Fresh object on every call. */
function syntheticProject() {
  var c = loadCore();
  return {
    version: 1, bpm: 96, sceneText: 'WIDE | 6 | A\nWIDE | 6 | B',
    shots: [{ index: 0, type: 'WIDE', duration: 6, text: 'A', start: 0 }, { index: 1, type: 'WIDE', duration: 6, text: 'B', start: 6 }],
    keyframes: { v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 12, x: 0.5, y: 0.5, scale: 1 }], v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 12, x: 0.3, y: 0.6, scale: 1 }] },
    takes: [
      { id: 'take-a', label: 'A', track: 'v1', t0: 1, t1: 4, enabled: true, channels: { x: [{ t: 1, v: 0.2 }, { t: 4, v: 0.8 }] } },
      { id: 'take-b', label: 'B', track: 'v1', t0: 5, t1: 8, enabled: true, channels: { x: [{ t: 5, v: 0.8 }, { t: 8, v: 0.2 }] } }
    ],
    notes: [{ t: 1, hz: 220, vel: 0.8, src: 'keys', dur: 0.5 }, { t: 2, hz: 330, vel: 0.7, src: 'theremin', dur: 1 }],
    seam: { version: 1, performances: [{
      id: 'seam-1', label: 'Synthetic', t0: 2, dur: 4, enabled: true, rules: c.betweenRules(),
      touches: [{ kind: 'tap', t: 1, x: 0.5, y: 0.5, duration: 0.1 }, { kind: 'hold', t: 2, x: 0.3, y: 0.4, duration: 0.8 }]
    }] },
    theatre: { version: 1, layers: [{ id: 'layer-1', name: 'Back', hidden: false, locked: false }],
      actors: [
        { id: 'actor-1', name: 'Moon', kind: 'photo', defId: 'def-1', layerId: 'layer-1', t0: 1, dur: 4, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'media', id: 'm1' } },
        { id: 'actor-2', name: 'Moon', kind: 'photo', defId: 'def-1', layerId: 'layer-1', t0: 6, dur: 4, x: 0.7, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'media', id: 'm1' } },
        { id: 'actor-3', name: 'Tone', kind: 'sound', defId: null, layerId: 'layer-1', t0: 8, dur: 2, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 0.8, loop: { on: true, innerDur: 1 }, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } }
      ],
      defs: [{ id: 'def-1', name: 'Moon', kind: 'photo', dur: 4, ref: { type: 'media', id: 'm1' }, children: [] }] },
    overlayStrokes: [], stepPattern: { kick: [0, 4, 8, 12], rim: [4, 12], hat: [0, 2, 4, 6] },
    trackMutes: { v1: false, v2: false, a1: false, a2: false }
  };
}

/**
 * Fixed list of broken variants. `expect` says how the inspector must notice:
 * { invalid: true } (validateProject rejects) or { relation: kind } / { warning: code }.
 */
var COUNTERPROOFS = [
  { id: 'reversed-take', expect: { invalid: true }, mutate: function (d) { d.takes[0].t0 = 4; d.takes[0].t1 = 1; } },
  { id: 'invalid-ease', expect: { invalid: true }, mutate: function (d) { d.keyframes.v1[0].ease = 'wobble'; } },
  { id: 'bad-seam-touch', expect: { invalid: true }, mutate: function (d) { d.seam.performances[0].touches[0].x = 2; } },
  { id: 'bad-seam-duration', expect: { invalid: true }, mutate: function (d) { d.seam.performances[0].dur = -1; } },
  { id: 'note-with-bad-hz', expect: { invalid: true }, mutate: function (d) { d.notes[0].hz = 5; } },
  { id: 'overlapping-takes', expect: { relation: 'take-overlap' }, mutate: function (d) { d.takes[1].t0 = 3; } },
  { id: 'take-outside-composition', expect: { relation: 'take-outside-composition' }, mutate: function (d) { d.takes[1].t1 = 20; } },
  { id: 'note-past-total', expect: { relation: 'note-beyond-total' }, mutate: function (d) { d.notes[1].t = 99; } },
  { id: 'seam-past-total', expect: { relation: 'seam-beyond-total' }, mutate: function (d) { d.seam.performances[0].t0 = 11; } },
  { id: 'seam-windows-overlap', expect: { relation: 'seam-overlap' }, mutate: function (d) {
    var p = JSON.parse(JSON.stringify(d.seam.performances[0])); p.id = 'seam-2'; p.t0 = 4; d.seam.performances.push(p); } },
  { id: 'shot-start-gap', expect: { relation: 'shot-start-mismatch' }, mutate: function (d) { d.shots[1].start = 7; } },
  { id: 'duplicate-take-id', expect: { warning: 'duplicate-take-id' }, mutate: function (d) { d.takes[1].id = 'take-a'; } },
  { id: 'unsorted-notes', expect: { warning: 'unsorted-notes' }, mutate: function (d) { d.notes.reverse(); } },
  { id: 'theatre-dangling-def', expect: { warning: 'theatre-dangling-def' }, mutate: function (d) { d.theatre.actors[0].defId = 'def-gone'; } },
  { id: 'theatre-actor-outside-composition', expect: { warning: 'theatre-actor-outside-composition' }, mutate: function (d) { d.theatre.actors[1].t0 = 11; } },
  { id: 'theatre-unreferenced-def', expect: { warning: 'theatre-unreferenced-def' }, mutate: function (d) { d.theatre.actors.forEach(function (a) { a.defId = null; }); } },
  { id: 'theatre-bad-sound-wave', expect: { invalid: true }, mutate: function (d) { d.theatre.actors[2].ref.sound.wave = 'noise'; } },
  { id: 'theatre-bad-sound-version', expect: { invalid: true }, mutate: function (d) { d.theatre.actors[2].ref.sound.v = 2; } },
  { id: 'theatre-sound-silent', expect: { warning: 'theatre-sound-silent' }, mutate: function (d) { delete d.theatre.actors[2].ref.sound; } },
  { id: 'empty-take', expect: { warning: 'empty-take' }, mutate: function (d) { d.takes[0].channels = {}; } }
];

function detected(res, expect) {
  if (expect.invalid) return !res.valid;
  if (expect.relation) return res.relations.some(function (r) { return r.kind === expect.relation; });
  if (expect.warning) return res.warnings.some(function (w) { return w.code === expect.warning; });
  return false;
}

/** counterproof(base?) -> { baseValid, baseClean, results: [{id, expect, detected, valid, errors, relations, warnings}], allDetected } */
function counterproof(base) {
  var original = base || syntheticProject();
  var baseRes = inspect(original);
  var results = COUNTERPROOFS.map(function (cp) {
    var d = JSON.parse(JSON.stringify(original)); // work on a copy, input is never touched
    var res;
    try { cp.mutate(d); res = inspect(d); } catch (e) { return { id: cp.id, expect: cp.expect, detected: false, skipped: 'base document lacks the part this case breaks: ' + e.message }; }
    return { id: cp.id, expect: cp.expect, detected: detected(res, cp.expect), valid: res.valid,
      errors: res.errors.slice(0, 3), relations: res.relations.map(function (r) { return r.kind; }), warnings: res.warnings.map(function (w) { return w.code; }) };
  });
  return {
    baseValid: baseRes.valid, baseClean: baseRes.relations.length === 0 && baseRes.warnings.length === 0,
    results: results,
    allDetected: baseRes.valid && results.every(function (r) { return r.detected; })
  };
}

/* ───────── reading ───────── */

/** readDocument(file): reads exactly the given file (a regular file, not a directory) and parses JSON. */
function readDocument(file) {
  if (typeof file !== 'string' || !file) throw new Error('A file path is required.');
  var st = fs.statSync(file);
  if (!st.isFile()) throw new Error('Not a regular file: ' + file);
  if (st.size > MAX_BYTES) throw new Error('File is larger than ' + MAX_BYTES + ' bytes.');
  try { return JSON.parse(textio.readText(file)); } catch (e) { throw new Error('Not valid JSON: ' + e.message); }
}

function formatReport(file, r) {
  var L = [];
  L.push((r.valid ? 'VALID' : 'INVALID') + '  ' + file);
  if (r.summary) {
    var s = r.summary;
    L.push('summary: ' + s.shots + ' shots, ' + s.takes + ' takes, ' + s.notes + ' notes, ' + s.seamPerformances +
      ' seam performances, ' + s.overlayStrokes + ' strokes, ' + s.totalDuration + ' s at ' + s.bpm + ' bpm');
    if (s.families) L.push('families: Image and video ' + s.families.media + ', Sound ' + s.families.sound + ', Objects ' + s.families.objects + ', format ' + s.format);
  }
  r.errors.forEach(function (e) { L.push('error: ' + e); });
  r.relations.forEach(function (x) { L.push('relation [' + x.kind + ']: ' + x.message); });
  r.warnings.forEach(function (w) { L.push('warning [' + w.code + ']: ' + w.message); });
  if (!r.relations.length && !r.warnings.length) L.push('no temporal relations or integrity warnings');
  return L.join('\n');
}

function main(argv) {
  var json = false, args = [];
  argv.forEach(function (a) { if (a === '--json') json = true; else args.push(a); });
  if (args[0] === '--counterproof') {
    var cp = counterproof();
    if (json) console.log(JSON.stringify(cp, null, 2));
    else {
      console.log('base valid: ' + cp.baseValid + ', base clean: ' + cp.baseClean);
      cp.results.forEach(function (r) { console.log((r.detected ? 'DETECTED ' : 'MISSED   ') + r.id); });
      console.log(cp.allDetected ? 'all counterproofs detected' : 'SOME COUNTERPROOFS WERE NOT DETECTED');
    }
    return cp.allDetected ? 0 : 1;
  }
  if (args.length !== 1) {
    console.error('usage: node tools/stage-inspector.cjs [--json] <file.json> | --counterproof');
    return 2;
  }
  var doc;
  try { doc = readDocument(args[0]); } catch (e) { console.error(e.message); return 2; }
  var res = inspect(doc);
  console.log(json ? JSON.stringify(res, null, 2) : formatReport(args[0], res));
  return res.valid ? 0 : 1;
}

module.exports = { inspect: inspect, counterproof: counterproof, syntheticProject: syntheticProject, readDocument: readDocument,
  formatReport: formatReport, COUNTERPROOFS: COUNTERPROOFS };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
