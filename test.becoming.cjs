'use strict';
/**
 * test.becoming.cjs - Round 9 FEAT-001, THE ROOM THAT HAD THREE TIMES: take.sound, one recorded gesture that moves a
 * visual channel and bends one sound parameter of the recorded notes. Pure logic is extracted from SECTION 1 of index.html.
 * Nothing here says anything about how it sounds or looks in a browser.
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var b0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e0 = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b0, e0) + '\nreturn { validateProject: validateProject, validateTakeSound: validateTakeSound, takeSoundValue: takeSoundValue,' +
  ' takeSample: takeSample, applyTakeSoundToNote: applyTakeSoundToNote, takesHaveSound: takesHaveSound, composeChannels: composeChannels,' +
  ' exportableProject: exportableProject, buildPlayerHtml: buildPlayerHtml, normalizeTakes: normalizeTakes };')();
var dog = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json')));
var room = JSON.parse(textio.readText(path.join(__dirname, 'examples', 'room-three-times.json')));
function clone(o) { return JSON.parse(JSON.stringify(o)); }

test('take.sound: valid relations are accepted, bad ones rejected with a named field', function () {
  assert.equal(P.validateProject(room).ok, true);
  [['param', 'volume'], ['from', 'scale'], ['amount', 1.5], ['amount', 'x'], ['amount', -0.1]].forEach(function (c) {
    var d = clone(room); d.takes[0].sound[c[0]] = c[1];
    var r = P.validateProject(d);
    assert.equal(r.ok, false, c.join('='));
    assert.ok(r.errors.join(' ').indexOf('takes[0].sound.' + c[0]) !== -1, r.errors.join(' '));
  });
  var d2 = clone(room); d2.takes[0].sound = 'pitch';
  assert.equal(P.validateProject(d2).ok, false);
  var d3 = clone(room); delete d3.takes[0].channels.x;
  assert.match(P.validateProject(d3).errors.join(' '), /does not record/);
});

test('older projects: the Dog piece and a take without sound still validate and are unchanged', function () {
  assert.equal(P.validateProject(dog).ok, true);
  var d = clone(room); delete d.takes[0].sound;
  assert.equal(P.validateProject(d).ok, true);
  var before = JSON.stringify(dog);
  P.exportableProject(dog);
  assert.equal(JSON.stringify(dog), before);
});

test('one take gives the picture and the sound from the same samples', function () {
  var tk = room.takes[0];
  var mid = P.takeSample(tk, 9);
  assert.ok(mid.visual.x > 0.4 && mid.visual.x < 0.6, 'x at mid take');
  assert.equal(mid.sound.param, 'pitch');
  assert.ok(Math.abs(mid.sound.value - mid.visual.x) < 1e-9, 'the sound value is the visual x sample');
  assert.equal(P.takeSample(tk, 3).sound, null, 'outside the window there is no sound relation');
  assert.equal(P.takeSample(Object.assign(clone(tk), { enabled: false }), 9).sound, null);
});

test('pitch, gain and filter move the note in the right direction; originals are not modified', function () {
  var take = clone(room.takes[0]);
  var note = { t: 7.4, hz: 261.63, vel: 0.8, bright: 0.5, src: 'keys' };
  var snapNote = JSON.stringify(note), snapTake = JSON.stringify(take);
  var v = P.takeSoundValue(take, note.t);
  var pitch = P.applyTakeSoundToNote(note, [take]);
  assert.equal(pitch.hz > note.hz, v > 0.5);
  assert.ok(Math.abs(pitch.hz / note.hz - Math.pow(2, (v - 0.5))) < 1e-9, 'amount 0.5 spans one half octave');
  take.sound.param = 'gain';
  var g = P.applyTakeSoundToNote(note, [take]);
  assert.ok(g.vel <= note.vel && g.hz === note.hz);
  take.sound.param = 'filter';
  var f = P.applyTakeSoundToNote(note, [take]);
  assert.ok(f.bright >= 0 && f.bright <= 1 && f.hz === note.hz);
  assert.equal(JSON.stringify(note), snapNote);
  assert.equal(JSON.stringify(take), snapTake.replace('"pitch"', '"filter"'));
  var out = P.applyTakeSoundToNote({ t: 2, hz: 440, vel: 0.8, bright: 0.5 }, [clone(room.takes[0])]);
  assert.deepEqual(out, { hz: 440, vel: 0.8, bright: 0.5 }, 'a note outside the take is untouched');
  assert.deepEqual(P.applyTakeSoundToNote(note, []), { hz: 261.63, vel: 0.8, bright: 0.5 }, 'removing the relation restores the original');
});

test('a take with the relation does not alter any visual channel', function () {
  var plain = clone(room.takes); delete plain[0].sound;
  var a = P.composeChannels(room.channels, room.takes), c = P.composeChannels(room.channels, plain);
  assert.deepEqual(a, c);
});

test('Save and Open: JSON round trip and normalizeTakes keep the relation; invalid relations are dropped on normalize, never invented', function () {
  var again = JSON.parse(JSON.stringify(room));
  assert.deepEqual(again.takes[0].sound, room.takes[0].sound);
  var nt = P.normalizeTakes(clone(room.takes));
  assert.deepEqual(nt.takes[0].sound, room.takes[0].sound);
  var bad = clone(room.takes); bad[0].sound.param = 'nope';
  assert.equal(P.normalizeTakes(bad).takes[0].sound, undefined);
});

test('player export: notes inside the take are bent, others and the originals are not; no external URLs', function () {
  var snap = JSON.stringify(room);
  var ex = P.exportableProject(room);
  assert.equal(JSON.stringify(room), snap);
  assert.equal(ex.takes.length, 0);
  assert.equal(ex.notes.length, room.notes.length);
  var changed = ex.notes.filter(function (n, i) { return n.hz !== room.notes[i].hz; }).length;
  assert.ok(changed >= 1, 'at least one note is bent');
  var page = P.buildPlayerHtml(room);
  var bentHz = ex.notes.find(function (n, i) { return n.hz !== room.notes[i].hz; }).hz;
  assert.ok(page.indexOf(String(bentHz)) !== -1, 'the bent pitch is in the exported page');
  assert.equal((page.match(/https?:\/\//g) || []).length, 0);
  var off = clone(room); delete off.takes[0].sound;
  assert.deepEqual(P.exportableProject(off).notes, room.notes, 'no relation, no change to the notes');
});

test('index.html keeps exactly one new Ctor( and the scheduler and Bake respect the relation', function () {
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1);
  assert.match(html, /applyTakeSoundToNote\(n, State\.takes\)/);
  assert.match(html, /takesHaveSound\(State\.takes\)\) \{ showError/);
});
