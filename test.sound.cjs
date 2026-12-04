'use strict';
/**
 * test.sound.cjs - Round 7 FEAT-002: STOP SOUND for the whole composition, sound actors, honest controls.
 * The real AudioEngine, Scheduler and Sound governor are extracted from index.html and driven with a FAKE audio graph
 * (no browser, nothing audible). Every rule has a counterexample (the earlier Seam-only or reopen-on-touch behaviour).
 * Required from test.cjs.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
var s3 = html.indexOf(HDR + '3 — AUDIO ENGINE'), s5 = html.indexOf(HDR + '5 — APP STATE');
assert.ok(s1 > 0 && s2 > s1 && s3 > s2 && s5 > s3);

/* A fake audio graph: records every node, whether it started and whether it stopped. */
function FakeParam(v) { this.value = v === undefined ? 0 : v; }
['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'].forEach(function (m) {
  FakeParam.prototype[m] = function () { return this; };
});
function FakeCtx() {
  var self = this;
  this.currentTime = 10; this.sampleRate = 8000; this.state = 'running'; this.destination = { kind: 'destination' };
  this.nodes = [];
  function node(kind, extra) {
    var n = { kind: kind, started: false, stopped: false, gain: new FakeParam(1), frequency: new FakeParam(440), detune: new FakeParam(0), Q: new FakeParam(1),
      connect: function () { return n; }, disconnect: function () {}, addEventListener: function () {},
      start: function () { n.started = true; }, stop: function (t) { if (t === undefined) n.stopped = true; else n.stopAt = t; } };   // stop(t) only schedules the end; stop() is a cut
    if (extra) Object.keys(extra).forEach(function (k) { n[k] = extra[k]; });
    self.nodes.push(n);
    return n;
  }
  this.createOscillator = function () { return node('osc'); };
  this.createBufferSource = function () { return node('buf'); };
  this.createGain = function () { return node('gain'); };
  this.createBiquadFilter = function () { return node('filter'); };
  this.createBuffer = function (c, n) { return { getChannelData: function () { return new Float32Array(n); } }; };
}

function load() {
  var body = html.slice(s1, s2) + '\nvar audioCtx = null; var State = { notes: [], theatre: null };\n' +
    'var Clock = { _bpm: 96, getBPM: function () { return 96; }, now: function () { return 0; } };\n' +
    html.slice(s3, s5) +
    '\nreturn { Sound: Sound, AudioEngine: AudioEngine, Scheduler: Scheduler, SeqState: SeqState, State: State, setCtx: function (c) { audioCtx = c; },' +
    ' soundActorEvents: soundActorEvents, createSeamVoices: createSeamVoices, addActor: addActor, addLayer: addLayer, newTheatre: newTheatre };';
  return new Function(body)();
}
function boot() {
  var E = load(), ctx = new FakeCtx();
  E.setCtx(ctx);
  E.AudioEngine.init(ctx);
  return { E: E, ctx: ctx };
}
function masterOf(b) { return b.E.AudioEngine.getMaster(); }
function started(b, pred) { return b.ctx.nodes.filter(function (n) { return n.started && !n.stopped && (!pred || pred(n)); }); }

/* every kind of voice, through the real entry points */
function triggerEverything(b) {
  var E = b.E, A = E.AudioEngine, t = b.ctx.currentTime + 0.01;
  A.playKick(t); A.playRim(t); A.playHat(t); A.playMetro(t);                 // sequencer voices
  A.triggerNow('kick'); A.triggerNow('rim'); A.triggerNow('hat');            // pads
  A.playKey(t, 220, 0.8, 0.5, 1, 'keys');                                    // keys
  A.triggerKey(330, 0.9, 0.5);                                               // theremin
  A.playKey(t, 440, 0.8, 0.5, 0.5, 'notes');                                 // recorded notes playback
  A.playTone(t, 261.6, 'sine', 0.8, 2);                                      // sound actor
}

test('stopAllSound: every registered voice kind is stopped and the master gain is ducked to 0', function () {
  var b = boot(), E = b.E;
  var seamStopped = 0, mediaMuted = 0;
  E.Sound.registerGroup('seam', function () { seamStopped++; });
  E.Sound.registerGroup('media', function () { mediaMuted++; });
  assert.equal(masterOf(b).gain.value, 0.62, 'sound is on at the start');
  triggerEverything(b);
  var live = started(b);
  assert.ok(live.length >= 12, 'voices of every kind are sounding before the cut (got ' + live.length + ')');
  var counts = E.Sound.state().voices;
  assert.ok(counts >= 12);
  var r = E.Sound.stopAll();
  ['sequencer', 'pad', 'keys', 'theremin', 'notes', 'actor'].forEach(function (k) { assert.ok(r[k] > 0, 'kind ' + k + ' was registered and stopped'); });
  assert.equal(started(b).length, 0, 'no voice is left running');
  assert.equal(seamStopped, 1, 'the Seam group was cut');
  assert.equal(mediaMuted, 1, 'the media group was cut');
  assert.equal(masterOf(b).gain.value, 0, 'the master gain is 0');
  assert.equal(E.Sound.isCut(), true);
  assert.equal(E.Sound.state().voices, 0);
});

test('counterexample: the old Seam-only stop leaves instruments, sequencer, notes and sound actors running', function () {
  var b = boot(), E = b.E, seamStopped = 0;
  E.Sound.registerGroup('seam', function () { seamStopped++; });
  triggerEverything(b);
  var before = started(b).length;
  // the earlier Stop sound: only the Seam bus was closed (here: the 'seam' group), nothing else was touched
  seamStopped++;   // stand-in for Seam.voices.stopAll()
  assert.equal(started(b).length, before, 'BEFORE: every non-Seam voice still sounds');
  assert.equal(masterOf(b).gain.value, 0.62, 'BEFORE: the master gain is untouched');
  assert.equal(E.Sound.isCut(), false);
});

test('after Stop sound nothing reopens it: Play, pads, Theremin, sequencer, notes and sound actors stay silent until Sound on', function () {
  var b = boot(), E = b.E, A = E.AudioEngine;
  E.Sound.stopAll();
  // Play: the real Scheduler starts, with a pattern and a recorded note and a tone actor
  E.SeqState.setPattern('kick', [0, 4, 8, 12]); E.SeqState.setPattern('rim', [4]); E.SeqState.setPattern('hat', [0, 2]);
  E.State.notes.push({ t: 0, hz: 220, vel: 0.8, bright: 0.5, dur: 0.5 });
  var th = E.newTheatre(); th = E.addLayer(th, 'Back').theatre;
  th = E.addActor(th, { name: 'Tone', kind: 'sound', t0: 0, dur: 2, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } }).theatre;
  E.State.theatre = th;
  E.Scheduler.start(b.ctx.currentTime, 0);
  A.triggerNow('kick'); A.triggerKey(300, 0.9, 0.5); A.playTone(b.ctx.currentTime, 261, 'sine', 1, 1);
  E.Scheduler.stop();
  assert.equal(started(b).length, 0, 'no source was started while the sound is cut');
  assert.equal(masterOf(b).gain.value, 0, 'the master gain stays 0');
  assert.equal(E.Sound.isCut(), true, 'still cut');
  // only the explicit action reopens it
  E.Sound.soundOn();
  assert.equal(E.Sound.isCut(), false);
  assert.equal(masterOf(b).gain.value, 0.62);
  A.triggerNow('kick');
  assert.ok(started(b).length > 0, 'after Sound on a pad sounds again');
});

test('counterexample: the earlier "Play or a touch reopens it" behaviour would have re-enabled the sound', function () {
  var b = boot(), E = b.E;
  E.Sound.stopAll();
  assert.equal(masterOf(b).gain.value, 0);
  // BEFORE: Play (and a touch on the Seam) called arm(), i.e. reopened the bus implicitly. Modelled with soundOn() on Play.
  function oldPlay() { E.Sound.soundOn(); }
  oldPlay();
  assert.equal(masterOf(b).gain.value, 0.62, 'BEFORE: Play made sound again without the artist asking');
  // AFTER: the real Play handler never calls soundOn (static check)
  var play = html.slice(html.indexOf("document.getElementById('btn-play').addEventListener"), html.indexOf("document.getElementById('btn-pause')"));
  assert.equal(/soundOn|arm\(\)|Sound\.sync/.test(play), false, 'the Play handler does not reopen the sound');
  var onPlay = html.slice(html.indexOf('function seamOnPlay'), html.indexOf('/** The performance list changed'));
  assert.equal(/\.arm\(\)/.test(onPlay), false, 'seamOnPlay does not arm the Seam bus');
  var down = html.slice(html.indexOf("seamCanvas.addEventListener('pointerdown'"), html.indexOf("seamCanvas.addEventListener('pointerdown'") + 700);
  assert.equal(/\.arm\(\)/.test(down), false, 'a touch on the Seam does not arm the bus');
});

test('pause and seek stop voices without cutting the sound', function () {
  var b = boot(), E = b.E;
  triggerEverything(b);
  E.AudioEngine.stopVoices();
  assert.equal(started(b).length, 0);
  assert.equal(E.Sound.isCut(), false, 'pause is not Stop sound');
  assert.equal(masterOf(b).gain.value, 0.62);
});

test('sound cut before the audio graph exists: the master starts at 0 and Sound.sync keeps it there', function () {
  var E = load(), ctx = new FakeCtx();
  E.setCtx(ctx);
  E.Sound.stopAll();   // no master yet: nothing to duck, but the state is cut
  E.AudioEngine.init(ctx);
  assert.equal(E.AudioEngine.getMaster().gain.value, 0);
  E.Sound.sync();
  assert.equal(E.AudioEngine.getMaster().gain.value, 0);
});

test('the Seam voice bank is one group of Stop sound: it is cut with the rest and stays closed', function () {
  var b = boot(), E = b.E;
  var vs = E.createSeamVoices(b.ctx, E.AudioEngine.getMaster());
  E.Sound.registerGroup('seam', function () { vs.stopAll(); });
  vs.handle('live', { kind: 'mark', clock: 0, hz: 220, vel: 0.5 });
  assert.equal(vs.isSilenced(), false);
  E.Sound.stopAll();
  assert.equal(vs.isSilenced(), true, 'the Seam bus closed with everything else');
  vs.handle('live', { kind: 'mark', clock: 0, hz: 220, vel: 0.5 });
  assert.equal(vs.voiceCount(), 0, 'a touch while cut makes no voice');
});

// ---- sound actors: data ----

var T = (function () {
  return new Function(html.slice(s1, s2) + '\nreturn { validateProject: validateProject, validateTheatre: validateTheatre, migrateTheatre: migrateTheatre, newTheatre: newTheatre,' +
    ' addLayer: addLayer, addActor: addActor, editInstance: editInstance, editDef: editDef, makeInstance: makeInstance, soundActorEvents: soundActorEvents,' +
    ' actorControlsFor: actorControlsFor, newSoundPayload: newSoundPayload, setLayerFlag: setLayerFlag, THEATRE_KINDS: THEATRE_KINDS };')();
})();
function ok(r) { assert.equal(r.ok, true, r.error); return r; }
function toneActor(over) {
  var t = ok(T.addLayer(T.newTheatre(), 'Back')).theatre;
  var spec = { name: 'Tone', kind: 'sound', t0: 1, dur: 4, ref: { type: 'sound', id: 'tone', sound: T.newSoundPayload() } };
  Object.keys(over || {}).forEach(function (k) { spec[k] = over[k]; });
  var r = ok(T.addActor(t, spec));
  return { t: r.theatre, id: r.id };
}

test('sound payload: optional, validated only when present, only on sound actors, versioned', function () {
  assert.equal(T.validateTheatre(toneActor().t).length, 0, 'a valid tone');
  var bare = toneActor({ ref: { type: 'sound', id: 'tone' } });
  assert.equal(T.validateTheatre(bare.t).length, 0, 'a sound actor with no tone stays valid (old projects)');
  function bad(mut, re) {
    var w = toneActor(); mut(w.t.actors[0].ref.sound);
    var errs = T.validateTheatre(w.t);
    assert.ok(errs.length && re.test(errs[0]), JSON.stringify(errs));
  }
  bad(function (s) { s.v = 2; }, /sound\.v/);
  bad(function (s) { s.wave = 'noise'; }, /sound\.wave/);
  bad(function (s) { s.note = 60.5; }, /sound\.note/);
  bad(function (s) { s.note = 200; }, /sound\.note/);
  bad(function (s) { s.note = NaN; }, /sound\.note/);
  var w = toneActor(); w.t.actors[0].ref.sound = 'loud';
  assert.ok(/sound/.test(T.validateTheatre(w.t)[0]));
  var p = ok(T.addLayer(T.newTheatre(), 'Back')).theatre;
  var r = T.addActor(p, { name: 'Moon', kind: 'photo', ref: { type: 'media', id: 'm', sound: T.newSoundPayload() } });
  assert.equal(r.ok, false, 'the tone is refused on other kinds');
});

test('sound payload: edits validate before they mutate; instances share the tone through their def', function () {
  var w = toneActor();
  var before = JSON.stringify(w.t);
  var bad = T.editInstance(w.t, w.id, { ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'saw', note: 60 } } });
  assert.equal(bad.ok, false);
  assert.equal(JSON.stringify(w.t), before, 'the input theatre is untouched');
  var good = ok(T.editInstance(w.t, w.id, { ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'square', note: 67 } } }));
  assert.equal(good.theatre.actors[0].ref.sound.note, 67);
  var inst = ok(T.makeInstance(good.theatre, w.id));
  var defId = inst.theatre.actors.filter(function (a) { return a.defId; })[0].defId;
  var edited = ok(T.editDef(inst.theatre, defId, { ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'triangle', note: 72 } } }));
  var ev = T.soundActorEvents(edited.theatre, 0, 100, false);
  assert.ok(ev.length >= 2 && ev.every(function (e) { return e.wave === 'triangle'; }), 'every instance plays the shared tone');
});

test('sound payload: round-trips through validateProject, and an old project without it loads unchanged', function () {
  var w = toneActor();
  var doc = { version: 1, bpm: 96, sceneText: 'WIDE | 6 | A', shots: [{ index: 0, type: 'WIDE', duration: 6, text: 'A', start: 0 }],
    keyframes: { v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1 }], v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }] },
    overlayStrokes: [], stepPattern: { kick: [0, 4], rim: [4], hat: [0, 2] }, trackMutes: { v1: false, v2: false, a1: false, a2: false }, theatre: w.t };
  var v = T.validateProject(doc);
  assert.equal(v.ok, true, JSON.stringify(v.errors));
  var again = JSON.parse(JSON.stringify(doc));
  assert.deepEqual(again.theatre.actors[0].ref.sound, { v: 1, wave: 'sine', note: 60 });
  assert.equal(T.validateProject(again).ok, true);
  var m = T.migrateTheatre(again);
  assert.equal(m.doc, again, 'a version 1 theatre is returned as the same object (no silent rewrite)');
  // version 0 theatre (no version, no defs, no loop) with a tone: migrated to 1 and the tone is kept as is
  var v0 = { theatre: { layers: [{ id: 'layer-1', name: 'Back', hidden: false, locked: false }],
    actors: [{ id: 'actor-1', name: 'Tone', kind: 'sound', layerId: 'layer-1', t0: 0, dur: 2, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } }] } };
  var mm = T.migrateTheatre(v0);
  assert.equal(mm.ok && mm.migrated, true);
  assert.deepEqual(mm.doc.theatre.actors[0].ref.sound, { v: 1, wave: 'sine', note: 60 });
  assert.equal(T.validateTheatre(mm.doc.theatre).length, 0);
  assert.equal(v0.theatre.version, undefined, 'migration does not mutate the input');
  // a bad payload is refused by the whole project validator (Open validates before it mutates)
  again.theatre.actors[0].ref.sound.wave = 'noise';
  assert.equal(T.validateProject(again).ok, false);
});

test('actorControlsFor: no inert control is offered (Loop, Volume, tone only where the engine plays them)', function () {
  T.THEATRE_KINDS.forEach(function (k) {
    var c = T.actorControlsFor(k);
    assert.equal(c.volume, k === 'sound', k + ' volume');
    assert.equal(c.loop, k === 'sound', k + ' loop');
    assert.equal(c.tone, k === 'sound', k + ' tone');
    assert.equal(c.transform, k !== 'sound' && k !== 'instrument', k + ' transform');
  });
  ['video', 'instrument', 'composition'].forEach(function (k) {
    var c = T.actorControlsFor(k);
    assert.equal(c.loop || c.volume, false, 'BEFORE these showed Loop and Volume stored-only; now ' + k + ' offers neither');
  });
  assert.deepEqual(T.actorControlsFor('nonsense'), { transform: false, volume: false, loop: false, tone: false, look: false });
});

test('soundActorEvents: window, loop, level, hidden layer, tone already running at the playhead', function () {
  var w = toneActor({ t0: 1, dur: 4 });
  var ev = T.soundActorEvents(w.t, 0, 10, false);
  assert.equal(ev.length, 1);
  assert.deepEqual([ev[0].at, ev[0].len, ev[0].wave], [1, 4, 'sine']);
  assert.ok(Math.abs(ev[0].hz - 261.6256) < 0.01, 'note 60 is middle C');
  assert.equal(T.soundActorEvents(w.t, 0, 1, false).length, 0, 'not yet started');
  assert.equal(T.soundActorEvents(w.t, 5, 10, false).length, 0, 'already over');
  // seek into the window: nothing without includeSounding, the remainder with it
  assert.equal(T.soundActorEvents(w.t, 3, 3.1, false).length, 0);
  var late = T.soundActorEvents(w.t, 3, 3.1, true);
  assert.equal(late.length, 1); assert.deepEqual([late[0].at, late[0].len, late[0].late], [3, 2, true]);
  // loop: one tone every innerDur, the last one cut by the window end
  var lp = toneActor({ t0: 0, dur: 5, loop: { on: true, innerDur: 2 } });
  var evs = T.soundActorEvents(lp.t, 0, 10, false);
  assert.deepEqual(evs.map(function (e) { return [e.at, e.len]; }), [[0, 2], [2, 2], [4, 1]]);
  // loop off: the same actor sounds once for the whole window (BEFORE: loop was stored and nothing played at all)
  var noLoop = toneActor({ t0: 0, dur: 5, loop: { on: false, innerDur: 2 } });
  assert.equal(T.soundActorEvents(noLoop.t, 0, 10, false).length, 1);
  // volume is the actor level
  var q = toneActor({ opacity: 0.25 });
  assert.equal(T.soundActorEvents(q.t, 0, 10, false)[0].level, 0.25);
  // hidden layer is silent, like it is not shown
  var hid = toneActor();
  var hide = ok(T.setLayerFlag(hid.t, hid.t.layers[0].id, 'hidden', true));
  assert.equal(T.soundActorEvents(hide.theatre, 0, 10, false).length, 0);
  // no tone: silent
  assert.equal(T.soundActorEvents(toneActor({ ref: { type: 'sound', id: 'tone' } }).t, 0, 10, false).length, 0);
  // bad ranges
  assert.deepEqual(T.soundActorEvents(w.t, 5, 5, false), []);
  assert.deepEqual(T.soundActorEvents(null, 0, 1, false), []);
});

test('sound actors reach the engine through the single AudioContext and stop with pause, seek and Stop sound', function () {
  var b = boot(), E = b.E;
  var w = toneActor({ t0: 0, dur: 3 });
  E.State.theatre = w.t;
  E.Scheduler.start(b.ctx.currentTime, 0);
  var tones = started(b, function (n) { return n.kind === 'osc'; });
  assert.ok(tones.length >= 1, 'the actor tone started when Play began inside its window');
  E.Scheduler.stop();
  assert.equal(started(b).length, 0, 'pause stops the tone');
  E.Scheduler.start(b.ctx.currentTime, 1);   // seek into the window: the rest of the tone sounds
  assert.ok(started(b, function (n) { return n.kind === 'osc'; }).length >= 1);
  E.Sound.stopAll();
  assert.equal(started(b).length, 0, 'Stop sound stops it');
  E.Scheduler.start(b.ctx.currentTime, 0);
  assert.equal(started(b).length, 0, 'Play while cut starts nothing');
  E.Scheduler.stop();
});

// ---- wiring (static) ----

test('wiring: one AudioContext, one governor, three buttons share the toggle, honest labels', function () {
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1, 'exactly one new Ctor( per HTML');
  assert.equal((html.match(/new (?:window\.)?(?:AudioContext|webkitAudioContext)\(/g) || []).length, 0, 'no other context');
  assert.equal((html.match(/createSoundGovernor\(\{/g) || []).length, 1);
  assert.equal(/seamStopSound/.test(html), false, 'the Seam-only handler is gone');
  ['btn-seam-stop', 'seam-stop', 'fs-stop'].forEach(function (id) {
    assert.ok(new RegExp("getElementById\\('" + id + "'\\)\\.addEventListener\\('click', soundToggle\\)").test(html), id + ' calls soundToggle');
  });
  assert.equal(/silence every Seam voice|Seam voices only/.test(html), false, 'no label says Seam only');
  assert.ok(/syncSoundButtons/.test(html) && /'Sound on'/.test(html), 'the buttons become Sound on');
  assert.ok(/window\.__stageAudioState = function/.test(html), 'read-only debug hook for the browser bench');
  // every start of a source goes through the governor
  var eng = html.slice(html.indexOf('var AudioEngine = (function'), html.indexOf('SECTION 4 — STEP SEQUENCER'));
  assert.equal((eng.match(/\.start\(/g) || []).length, 1, 'only startVoice starts sources in the engine');
  assert.ok(/if \(!Sound\.track\(kind, source\)\) return;/.test(eng));
  // media group mutes video elements, the Seam is a group, the tone actor kind exists
  assert.ok(/Sound\.registerGroup\('media'/.test(html) && /Sound\.registerGroup\('seam'/.test(html));
  assert.ok(/id="btn-tone-actor"/.test(html), 'the Sound workshop can add a tone actor');
});

test('speed control is not offered: the clock cannot scale time safely (documented limit)', function () {
  assert.equal(/id="[^"]*(speed|rate)[^"]*"/i.test(html.slice(html.indexOf('<body'))), false, 'no speed control in the markup');
  // the clock reads audioCtx.currentTime 1:1 and the scheduler, notes, video seek and the Seam derive from it
  var clock = html.slice(html.indexOf('var Clock = (function'), html.indexOf('SECTION 3 — AUDIO ENGINE'));
  assert.ok(/audioCtx\.currentTime - startAudioTime/.test(clock));
  assert.equal(/playbackRate|rate/.test(clock), false);
});

// ---- Round 7 browser-review items (static; the measured geometry belongs to the browser bench) ----

test('B1 quick edit: direct actions first, Name and Layer, numbers in a closed section of the same surface', function () {
  var src = html.slice(html.indexOf('function buildQuickEdit()'), html.indexOf('function qeSetTone'));
  var iActions = src.indexOf("'Duplicate'"), iName = src.indexOf("qeAdd('name'"), iLayer = src.indexOf("qeAdd('layer'"), iNumbers = src.indexOf("createElement('details')"), iIn = src.indexOf("qeAdd('in'");
  assert.ok(iActions > 0 && iActions < iName && iName < iLayer && iLayer < iNumbers && iNumbers < iIn, 'order: actions, name, layer, Numbers, then the numeric fields');
  assert.ok(src.indexOf("'Open ' + workshopForKind") < iName && src.indexOf("'Make instance'") < iName && src.indexOf("'Split at playhead'") < iName && src.indexOf("'Delete'") < iName);
  assert.ok(/if \(QE\.numbersOpen\) det\.open = true;/.test(src), 'Numbers is open only when the artist opened it');
  assert.ok(/QE\.numbersOpen: false|numbersOpen: false/.test(html), 'closed by default');
  assert.ok(/<summary>|createElement\('summary'\)/.test(src) && /'Numbers'/.test(src));
  assert.equal((html.match(/id="quick-edit"/g) || []).length, 1, 'still one surface, no new panel');
});

test('B2 quick edit placement: anchored on the actor box, avoids the timeline, falls back to the sheet', function () {
  var src = html.slice(html.indexOf('function buildQuickEdit()'), html.indexOf('function qeSetTone'));
  assert.ok(/actorScreenRect\(a\)/.test(src) && /qeAvoid\(\)/.test(src));
  var f = html.slice(html.indexOf('function floatPlace'), html.indexOf('var moreEl'));
  assert.ok(/placeFloating\(a, [^)]*FLOAT_MARGIN, av\)/.test(f), 'avoid rects reach placeFloating');
});

test('B3 top bar: below 900 px it sheds width so it stays one row, the Stop sound button states the audio state', function () {
  var css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  // Round 8: the bar is one row of icons that never wraps; narrow widths shrink the icon buttons instead of dropping any
  assert.ok(/#topbar \{[^}]*flex-wrap: nowrap/.test(css), 'one row');
  assert.ok(/@media \(max-width: 700px\)/.test(css) && /#topbar \.icon-btn \{ width: 34px/.test(css), 'narrow widths shrink the icon buttons');
  assert.ok(/\.sr \{ position: absolute; width: 1px/.test(css), 'the audio state chip is read by screen readers, not shown');
  var bar = html.slice(html.indexOf('<header id="topbar"'), html.indexOf('<div id="shell">'));
  ['btn-play', 'btn-pause', 'time-readout', 'btn-undo', 'btn-redo', 'btn-seam-stop', 'btn-more', 'btn-save-quick', 'btn-fullscreen'].forEach(function (id) { assert.ok(bar.indexOf('id="' + id + '"') !== -1, id + ' stays in the bar'); });
  assert.equal(bar.indexOf('id="ws-switch"'), -1, 'the workspace text switcher is gone');
});

test('Stage Inspector: sound payload errors are invalid, a tone-less sound actor is a warning, the base stays clean', function () {
  var insp = require('./tools/stage-inspector.cjs');
  var cp = insp.counterproof();
  assert.equal(cp.baseValid, true); assert.equal(cp.baseClean, true);
  ['theatre-bad-sound-wave', 'theatre-bad-sound-version', 'theatre-sound-silent'].forEach(function (id) {
    var r = cp.results.filter(function (x) { return x.id === id; })[0];
    assert.ok(r && r.detected, id + ' is detected');
  });
});
