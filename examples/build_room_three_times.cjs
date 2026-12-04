'use strict';
/**
 * build_room_three_times.cjs - writes examples/room-three-times.json, the small saved piece of Round 9.
 * It uses only things the instrument really has: a drawn star actor (theatre), recorded notes, and one recorded
 * gesture take whose own x movement also bends the pitch of the notes that sound inside it (take.sound).
 *   node examples/build_room_three_times.cjs
 */
var fs = require('fs');
var path = require('path');
var textio = require('./textio.cjs');

var html = textio.readText(path.join(__dirname, '..', 'index.html'));
var b = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 1 — PURE LOGIC');
var e = html.indexOf('/* ═══════════════════════════════════════════════════\n   SECTION 2 — CLOCK');
var P = new Function(html.slice(b, e) + '\nreturn { validateProject: validateProject, newTheatre: newTheatre, addLayer: addLayer, addActor: addActor,' +
  ' theatreActorFromStrokes: theatreActorFromStrokes, channelsFromKeyframes: channelsFromKeyframes, makeTake: makeTake };')();

function ok(r) { if (!r.ok) throw new Error(r.error); return r; }
function r4(v) { return Math.round(v * 10000) / 10000; }

var star = [];
for (var j = 0; j <= 10; j++) {
  var rr = j % 2 ? 0.045 : 0.1, an = -Math.PI / 2 + j * Math.PI / 5;
  star.push({ x: r4(0.5 + Math.cos(an) * rr), y: r4(0.5 + Math.sin(an) * rr) });
}
var th = ok(P.addLayer(P.newTheatre(), 'Room')).theatre;
var spec = P.theatreActorFromStrokes([star], 'Paper star', 16 / 9, 640);
spec.dur = 18;
th = ok(P.addActor(th, spec)).theatre;

var keyframes = {
  v1: [{ t: 0, x: 0.5, y: 0.5, scale: 1 }, { t: 18, x: 0.5, y: 0.5, scale: 1 }],
  v2: [{ t: 0, x: 0.3, y: 0.6, scale: 1 }, { t: 18, x: 0.3, y: 0.6, scale: 1 }]
};
// One gesture, recorded once: the star crosses the room from left to right between 6 s and 12 s.
var xs = [], ys = [];
for (var k = 0; k <= 12; k++) {
  var u = k / 12;
  xs.push({ t: r4(6 + u * 6), v: r4(0.15 + u * 0.7) });
  ys.push({ t: r4(6 + u * 6), v: r4(0.5 - Math.sin(u * Math.PI) * 0.18) });
}
var take = P.makeTake('v1', 6, 12, { x: xs, y: ys }, { id: 'take-1', label: 'Star crosses 1', minDt: 0 });
take.sound = { param: 'pitch', from: 'x', amount: 0.5 };

var notes = [];
[6.2, 7.4, 8.6, 9.8, 11.0].forEach(function (t, i) {
  notes.push({ t: t, hz: [220, 261.63, 329.63, 261.63, 220][i], vel: 0.8, bright: 0.5, src: 'keys', dur: 0.6 });
});

var doc = {
  version: 1, bpm: 90,
  sceneText: 'WIDE | 6 | The room has a paper star in it.\nMEDIUM | 6 | The star crosses the room and the note follows it.\nCLOSE | 6 | The room has had the star three times.',
  shots: [
    { index: 0, type: 'WIDE', duration: 6, text: 'The room has a paper star in it.', start: 0 },
    { index: 1, type: 'MEDIUM', duration: 6, text: 'The star crosses the room and the note follows it.', start: 6 },
    { index: 2, type: 'CLOSE', duration: 6, text: 'The room has had the star three times.', start: 12 }
  ],
  keyframes: keyframes,
  channels: { v1: P.channelsFromKeyframes(keyframes.v1), v2: P.channelsFromKeyframes(keyframes.v2) },
  takes: [take],
  notes: notes,
  overlayStrokes: [],
  stepPattern: { kick: [0, 8], rim: [], hat: [] },
  trackMutes: { a1: false, a2: true },
  theatre: th
};
var v = P.validateProject(doc);
if (!v.ok) throw new Error(v.errors.join('\n'));
fs.writeFileSync(path.join(__dirname, 'room-three-times.json'), JSON.stringify(doc, null, 2) + '\n');
console.log('wrote examples/room-three-times.json');
