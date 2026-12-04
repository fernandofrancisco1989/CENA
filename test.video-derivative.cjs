'use strict';
/** test.video-derivative.cjs - video derivative budget, retry, download vs embed, terminal status, guards. Controlled logic with a stubbed renderer (no browser). */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');
var html = textio.readText(path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC'), s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);
var NAMES = ['newTheatre', 'addLayer', 'addActor', 'theatreFindActor', 'theatreFindDef', 'clipBudgetCheck', 'clipDerivativeSpec', 'clipExportName',
  'dataUriBytes', 'MEDIA_MAX_BYTES', 'CLIP_VIDEO_PROFILES', 'clipMB', 'validateTheatre', 'editInstance', 'makeInstance', 'duplicateActor', 'removeActor', 'removeLayer', 'splitActorAt', 'makeIndependentCopy', 'setLayerFlag', 'theatreFindLayer'];
var lib = new Function(html.slice(s1, s2) + '\nvar o={};' + NAMES.map(function (n) { return 'try{o.' + n + '=' + n + ';}catch(e){}'; }).join('') + 'return o;')();
function extractFn(name) {
  var start = html.indexOf('function ' + name + '(');
  var end = html.indexOf('\nfunction ', start + 20);
  assert.ok(start > 0 && end > start, 'extract ' + name);
  return html.slice(start, end);
}
var MB = 1048576;
function uriOfBytes(n) { return 'data:video/webm;base64,' + 'A'.repeat(Math.ceil(n / 3) * 4); }
function project() {
  var t = lib.addLayer(lib.newTheatre()).theatre;
  var r = lib.addActor(t, { name: 'Clip', kind: 'video', t0: 0, dur: 9.4, sourceIn: 0.64, ref: { type: 'embedded-media', id: 'c', dataUri: 'data:video/webm;base64,AAAA', sourceDuration: 12 } });
  assert.ok(r.ok);
  return { t: r.theatre, id: r.id };
}
function btn(title) { var l = { textContent: title }; return { title: title, disabled: false, querySelector: function () { return l; }, setAttribute: function () {}, lbl: l }; }
function harness(theatre) {
  var State = { theatre: theatre }, status = [], errors = [], downloads = [], renders = [], cur = null;
  var code = [
    'var { clipBudgetCheck, clipDerivativeSpec, clipExportName, addActor, dataUriBytes, MEDIA_MAX_BYTES, CLIP_VIDEO_PROFILES, clipMB } = lib;',
    'var independentRenderers, clipHistoryUris, clipHistoryKeys, clipHistoryCounter, clipPreviewCleanup, clipImportEpoch = 0, clipUiEpoch = 0, clipProjectSeq = 1;',
    'var clipTheatreProject = new WeakMap(); var clipRenderBusy = null;',
    'var Clock = { getTotalDuration: function () { return 20; } };',
    'var document = { getElementById: function () { return { getAttribute: function () { return "media"; } }; } };',
    'function currentClipKind() { return "video"; }',
    'function clipSessionBytes() { return 0; }',
    'function clipStatus(s) { status.push(s); }',
    'function showError(s) { errors.push(s); }',
    'function clipDataUriToBlob(u) { return u; }',
    'function downloadBlob(b, name, mime) { downloads.push({ name: name, mime: mime, uri: b }); }',
    'function renderVideoDerivative(a, src, cb, token, prof) { var r = { prof: prof, cb: cb, token: token }; renders.push(r); token.cancel = function () { cb({ ok: false, cancelled: true, error: "Render cancelled. Nothing was added." }); }; }',
    'function theatreDo(l, op) { var prev = State.theatre; var r = op(prev); if (r.ok) { clipBindProjectToken(prev, r.theatre); State.theatre = r.theatre; } return r; }',
    'function theatreActorById(id) { return lib.theatreFindActor(State.theatre, id); }',
    'function setSel() {} function deepEdit() {}',
    'function clipDerivativeLabel(o) { return o.width + " x " + o.height + " " + (o.mime.split("/")[1] || "").toUpperCase(); }',
    'function releaseClipElement() {}',
    extractFn('clipProjectToken'), extractFn('clipBindProjectToken'), extractFn('clipOriginSignature'), extractFn('closeClipPreview'),
    extractFn('runClipDerivative'), extractFn('addClipDerivative'),
    'return { run: function (a, src, mode, b1, b2) { return runClipDerivative(a, src, mode, b1, b2); }, busy: function () { return clipRenderBusy; } };'
  ].join('\n');
  var h = new Function('lib', 'State', 'status', 'errors', 'downloads', 'renders', code)(lib, State, status, errors, downloads, renders);
  return { h: h, State: State, status: status, errors: errors, downloads: downloads, renders: renders };
}
function out(bytes, prof) { return { ok: true, kind: 'video', dataUri: uriOfBytes(bytes), mime: 'video/webm', ext: 'webm', width: 1280, height: 720, duration: 9.4 }; }
function start(mode, p) {
  var H = harness(p.t), a = lib.theatreFindActor(p.t, p.id), bE = btn('Export video'), bA = btn('Add as new');
  H.h.run(a, { type: 'video', uri: a.ref.dataUri, ref: a.ref }, mode, bE, bA);
  H.bE = bE; H.bA = bA; H.a = a;
  return H;
}
function lastStatus(H) { return H.status[H.status.length - 1]; }
function noRendering(H) { assert.ok(!/^Rendering/.test(lastStatus(H)), 'terminal status must not say Rendering: ' + lastStatus(H)); }
function videoCount(H) { return H.State.theatre.actors.length; }

test('profiles: explicit bitrate constant, retry smaller than first, 10 s fits 8 MiB at retry size', function () {
  var P = lib.CLIP_VIDEO_PROFILES;
  assert.equal(P.length, 2);
  assert.ok(P[1].maxSide < P[0].maxSide && P[1].bps < P[0].bps);
  assert.ok(P[1].bps / 8 * 10 < 8 * MB, '10 s at the retry bitrate stays under 8 MiB');
  assert.ok(/videoBitsPerSecond:\s*prof\.bps/.test(html), 'recorder gets an explicit bitrate');
});

test('under budget on the first try: added once, size stated, no retry', function () {
  var H = start('add', project());
  assert.equal(H.renders.length, 1);
  assert.equal(H.renders[0].prof.maxSide, 1280);
  H.renders[0].cb(out(3 * MB));
  assert.equal(H.renders.length, 1);
  assert.equal(videoCount(H), 2);
  assert.match(lastStatus(H), /3\.00 MB/);
  assert.match(lastStatus(H), /silent \(video audio is not recorded\)|Undo removes only the new clip/);
  noRendering(H);
  assert.equal(H.h.busy(), null);
  assert.equal(H.bA.disabled, false);
});

test('over budget then the one retry fits: added, says what changed, status truthful', function () {
  var H = start('add', project());
  H.renders[0].cb(out(9 * MB));
  assert.equal(H.renders.length, 2, 'exactly one retry');
  assert.equal(H.renders[1].prof.maxSide, 854);
  assert.equal(videoCount(H), 1, 'nothing added yet');
  assert.match(lastStatus(H), /9\.00 MB/);
  H.renders[1].cb(out(2 * MB));
  assert.equal(videoCount(H), 2);
  var s = lastStatus(H);
  assert.match(s, /854 px, 24 fps/);
  assert.match(s, /2\.00 MB/);
  assert.match(s, /Duration and framing are unchanged/);
  assert.match(s, /silent \(video audio is not recorded\)/);
  assert.doesNotMatch(s, /original had no audio/i);
  noRendering(H);
  assert.equal(H.h.busy(), null);
  var added = H.State.theatre.actors[1];
  assert.equal(added.dur, H.a.dur, 'duration unchanged');
});

test('over budget and the retry is still too big: refused with measured size, original intact, export offered', function () {
  var H = start('add', project());
  H.renders[0].cb(out(9 * MB));
  H.renders[1].cb(out(8.5 * MB));
  assert.equal(H.renders.length, 2, 'no third attempt');
  assert.equal(videoCount(H), 1);
  assert.equal(H.State.theatre.actors[0].dur, 9.4);
  assert.equal(H.State.theatre.actors[0].sourceIn, 0.64);
  var s = lastStatus(H);
  assert.match(s, /9\.00 MB/);
  assert.match(s, /8\.50 MB/);
  assert.match(s, /Export video/);
  assert.match(s, /unchanged/);
  noRendering(H);
  assert.ok(H.errors.length >= 1);
  assert.equal(H.h.busy(), null);
  assert.equal(H.bA.disabled, false);
  assert.equal(H.bE.disabled, false);
  assert.equal(H.downloads.length, 0);
});

test('Export video over the embed budget downloads, with measured size, container and "not added"', function () {
  var H = start('export', project());
  H.renders[0].cb(out(9 * MB));
  assert.equal(H.renders.length, 1, 'export does not retry or shrink');
  assert.equal(H.downloads.length, 1);
  assert.match(H.downloads[0].name, /\.webm$/);
  var s = lastStatus(H);
  assert.match(s, /9\.00 MB/);
  assert.match(s, /WEBM/);
  assert.match(s, /not added to the project/);
  assert.match(s, /silent \(video audio is not recorded\)/);
  assert.equal(videoCount(H), 1);
  noRendering(H);
  assert.equal(H.h.busy(), null);
});

test('render errors end with the error, never Rendering', function () {
  var H = start('add', project());
  H.renders[0].cb({ ok: false, error: 'The recorder produced no data.' });
  assert.equal(lastStatus(H), 'The recorder produced no data.');
  assert.equal(H.h.busy(), null);
  var H2 = start('add', project());
  H2.renders[0].cb(out(9 * MB));
  H2.renders[1].cb({ ok: false, error: 'The recorder reported an error. Nothing was added.' });
  assert.match(lastStatus(H2), /recorder reported an error/);
  noRendering(H2);
  assert.equal(videoCount(H2), 1);
});

test('cancel during first render and during the retry: nothing added, status truthful, buttons restored', function () {
  var H = start('add', project());
  H.h.busy().cancel();
  assert.match(lastStatus(H), /cancelled/);
  assert.equal(videoCount(H), 1);
  assert.equal(H.h.busy(), null);
  var H2 = start('add', project());
  H2.renders[0].cb(out(9 * MB));
  H2.h.busy().cancel();
  assert.equal(H2.renders.length, 2);
  assert.match(lastStatus(H2), /cancelled/);
  noRendering(H2);
  assert.equal(videoCount(H2), 1);
  assert.equal(H2.h.busy(), null);
  H2.renders[1].cb(out(1 * MB));
  assert.equal(videoCount(H2), 1, 'late result after cancel is ignored');
});

test('project switch before the first result or during the retry: late derivative refused', function () {
  var A = project(), B = project();
  var H = start('add', A);
  H.State.theatre = B.t;
  H.renders[0].cb(out(3 * MB));
  assert.equal(H.State.theatre.actors.length, 1);
  assert.match(lastStatus(H), /project changed/);
  var H2 = start('add', A);
  H2.renders[0].cb(out(9 * MB));
  H2.State.theatre = B.t;
  H2.renders[1].cb(out(2 * MB));
  assert.equal(H2.State.theatre.actors.length, 1);
  assert.match(lastStatus(H2), /project changed/);
  var H3 = start('export', A);
  H3.State.theatre = B.t;
  H3.renders[0].cb(out(9 * MB));
  assert.equal(H3.downloads.length, 0);
});

test('project switch after an over-budget first result does not start a retry', function () {
  var A = project(), B = project();
  var H = start('add', A);
  H.State.theatre = B.t;
  H.renders[0].cb(out(9 * MB));
  assert.equal(H.renders.length, 1);
  assert.equal(H.State.theatre.actors.length, 1);
});

test('wording: the silent note describes the derivative, not the source', function () {
  assert.doesNotMatch(html, /Rendered video has no sound/);
  assert.doesNotMatch(html, /The video has no sound\./);
  assert.match(html, /This derivative is silent \(video audio is not recorded\)/);
});
