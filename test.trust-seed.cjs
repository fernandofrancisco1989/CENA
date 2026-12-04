'use strict';
/**
 * test.trust-seed.cjs - Approval / inverted-expectation verification for the four TRUST fixes
 * against the updated index.html (keeping historical 14a1cc6 probes intact elsewhere).
 */
var path = require('node:path');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');

var html = textio.readText(path.join(__dirname, 'index.html'));
var HDR = '/* ═══════════════════════════════════════════════════\n   SECTION ';
var s1 = html.indexOf(HDR + '1 — PURE LOGIC');
var s2 = html.indexOf(HDR + '2 — CLOCK');
assert.ok(s1 > 0 && s2 > s1);

var NAMES = [
  'newTheatre', 'addLayer', 'removeLayer', 'addActor', 'removeActor', 'duplicateActor',
  'splitActorAt', 'makeInstance', 'makeIndependentCopy', 'setLayerFlag', 'theatreFindActor',
  'theatreFindLayer', 'validateTheatre', 'soundActorEvents', 'centrifugePlayingNowIds',
  'centrifugeMaterial', 'centrifugeVariant', 'centrifugeSpin', 'centrifugeCompareSlice',
  'centrifugePreviewTheatre', 'centrifugeApply', 'resolveActorLineage', 'createSoundGovernor',
  'SEED_FORMAT', 'SEED_VERSION', 'SEED_MAX_SLOTS', 'SEED_MAX_DEPTH', 'SEED_COMPATIBLE_KINDS',
  'buildLivingSeed', 'buildLivingSeedFromVariant', 'validateLivingSeed', 'openLivingSeed', 'seedReplaceSlot',
  'seedWithdrawSlot', 'seedMarkSlotMissing', 'seedRepairSlot', 'seedPortableMaterialError', 'seedExtractRelations', 'seedDerive',
  'seedToPreviewTheatre', 'applyLivingSeed',
  'theatreTidyApply', 'clipBudgetCheck', 'clipDerivativeSpec', 'clipExportName', 'editInstance'
];
var lib = new Function(html.slice(s1, s2) + '\nvar o={};' + NAMES.map(function (n) {
  return 'try{o.' + n + '=' + n + ';}catch(e){}';
}).join('') + 'return o;')();

function extractFn(name) {
  var start = html.indexOf('function ' + name + '(');
  var end = html.indexOf('\nfunction ', start + 20);
  assert.ok(start > 0 && end > start, 'extract ' + name);
  return html.slice(start, end);
}

var PNG_A = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
var PNG_B = 'data:image/png;base64,QkJCQg==';

function buildAsyncHarness(initialTheatre) {
  var State = { theatre: initialTheatre };
  var status = [], errors = [], downloads = [], deepEdited = [], selected = [];
  var pending = null, busyToken = null;
  var code = [
    'var { clipBudgetCheck, clipDerivativeSpec, clipExportName, addActor, theatreFindDef } = lib;',
    'var independentRenderers, clipHistoryUris, clipHistoryKeys, clipHistoryCounter, clipPreviewCleanup, clipImportEpoch = 0, clipUiEpoch = 0, clipProjectSeq = 1;',
    'var clipTheatreProject = new WeakMap();',
    'var clipRenderBusy = null;',
    'var Clock = { getTotalDuration: function () { return 10; } };',
    'var document = { getElementById: function () { return { getAttribute: function () { return "media"; } }; } };',
    'function currentClipKind() { return "photo"; }',
    'function clipSessionBytes() { return 0; }',
    'function clipStatus(s) { status.push(s); }',
    'function showError(s) { errors.push(s); }',
    'function clipDataUriToBlob(u) { return u; }',
    'function downloadBlob(blob, name, mime) { downloads.push({ name: name, mime: mime }); }',
    'function renderPhotoDerivative(src, cb, token) { busyToken = token; pending = cb; if (token) { token.cancel = function () { cb({ ok: false, cancelled: true, error: "Render cancelled. Nothing was added." }); }; } }',
    'function theatreDo(label, op) { var prev = State.theatre; var r = op(prev); if (r.ok) { clipBindProjectToken(prev, r.theatre); State.theatre = r.theatre; } return r; }',
    'function theatreActorById(id) { return lib.theatreFindActor(State.theatre, id); }',
    'function setSel(s) { selected.push(s); }',
    'function deepEdit(id) { deepEdited.push(id); }',
    'function clipDerivativeLabel(o) { return o.width + " x " + o.height + " PNG"; }',
    'function releaseClipElement() {}',
    extractFn('clipProjectToken'),
    extractFn('clipBindProjectToken'),
    extractFn('clipOriginSignature'),
    extractFn('closeClipPreview'),
    extractFn('resetIndependentClips'),
    extractFn('runClipDerivative'),
    extractFn('addClipDerivative'),
    'return {',
    '  run: function (a, src, mode, b1, b2) { return runClipDerivative(a, src, mode, b1, b2); },',
    '  closePreview: function () { return closeClipPreview(); },',
    '  resetClips: function () { return resetIndependentClips(); },',
    '  complete: function (o) { return pending(o); },',
    '  cancelBusy: function () { if (clipRenderBusy && clipRenderBusy.cancel) clipRenderBusy.cancel(); },',
    '  epoch: function () { return clipUiEpoch; },',
    '  importEpoch: function () { return clipImportEpoch; },',
    '  doOp: function (fn) { return theatreDo("op", fn); },',
    '  busy: function () { return clipRenderBusy; }',
    '};'
  ].join('\n');
  var h = new Function('lib', 'State', 'status', 'errors', 'downloads', 'deepEdited', 'selected', code)(
    lib, State, status, errors, downloads, deepEdited, selected
  );
  return { h: h, State: State, status: status, errors: errors, downloads: downloads, deepEdited: deepEdited, selected: selected };
}

function makeProject(name, uri) {
  var t = lib.addLayer(lib.newTheatre()).theatre;
  var r = lib.addActor(t, { name: name, kind: 'photo', t0: 0, dur: 2, ref: { type: 'embedded-media', id: name, dataUri: uri || PNG_A } });
  assert.ok(r.ok);
  return r;
}

function makeBtn(title) {
  var lbl = { textContent: title };
  return { title: title, disabled: false, querySelector: function () { return lbl; }, setAttribute: function () {} };
}

test('TRUST #1: late async derivative from A never applies into B (with or without closeClipPreview)', function () {
  var A = makeProject('Source A', PNG_A);
  var B = makeProject('Target B', PNG_B);
  var run1 = buildAsyncHarness(A.theatre);
  var aActor = lib.theatreFindActor(A.theatre, A.id);
  run1.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  run1.h.closePreview();
  run1.State.theatre = B.theatre;
  run1.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(run1.State.theatre.actors.length, 1, 'Project B must not receive A derivative after close + project swap');
  assert.equal(run1.State.theatre.actors[0].name, 'Target B');
  assert.equal(run1.deepEdited.length, 0);

  // Also without closeClipPreview
  var run2 = buildAsyncHarness(A.theatre);
  run2.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  run2.State.theatre = B.theatre;
  run2.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(run2.State.theatre.actors.length, 1, 'Project B must not receive A derivative on direct swap');

  // Export mode also rejects stale cross-project callback
  var run3 = buildAsyncHarness(A.theatre);
  run3.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'export', makeBtn('Export'), makeBtn('Add'));
  run3.State.theatre = B.theatre;
  run3.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(run3.downloads.length, 0, 'Stale export after project swap must not trigger download');
});

test('TRUST #1: cancel, deleted/modified origin invalidate apply; panel close without cancel/switch applies safely without stealing focus', function () {
  var A = makeProject('Source A', PNG_A);
  var aActor = lib.theatreFindActor(A.theatre, A.id);

  // Cancel prevents late completion even inside A
  var cRun = buildAsyncHarness(A.theatre);
  cRun.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  cRun.h.cancelBusy();
  cRun.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(cRun.State.theatre.actors.length, 1, 'Cancelled render never inserts derivative');
  assert.match(cRun.status.join(' '), /cancelled/i);

  // resetIndependentClips cancels active busy render
  var rRun = buildAsyncHarness(A.theatre);
  rRun.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  rRun.h.resetClips();
  rRun.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(rRun.State.theatre.actors.length, 1);

  // Modified origin in same project invalidates stale derivative
  var mRun = buildAsyncHarness(A.theatre);
  mRun.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  mRun.h.doOp(function (t) { return lib.editInstance(t, A.id, { dur: 3.5 }); });
  mRun.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(mRun.State.theatre.actors.length, 1, 'Edited origin invalidates stale derivative');

  // Deleted origin in same project invalidates stale derivative
  var dRun = buildAsyncHarness(A.theatre);
  dRun.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  dRun.h.doOp(function (t) { return lib.removeActor(t, A.id); });
  dRun.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(dRun.State.theatre.actors.length, 0);

  // Closing preview panel WITHOUT cancelling and WITHOUT changing A or leaving project A applies cleanly without deepEdit
  var pRun = buildAsyncHarness(A.theatre);
  pRun.h.run(aActor, { type: 'photo', uri: PNG_A, ref: aActor.ref }, 'add', makeBtn('Export'), makeBtn('Add'));
  pRun.h.doOp(function (t) { return lib.addActor(t, { name: 'Unrelated C', kind: 'text', t0: 4, dur: 1, ref: { type: 'text', id: 'txt' } }); });
  pRun.h.closePreview();
  pRun.h.complete({ ok: true, kind: 'photo', dataUri: PNG_A, mime: 'image/png', ext: 'png', width: 1, height: 1 });
  assert.equal(pRun.State.theatre.actors.length, 3, 'Closing preview panel (not cancelling) completes verified render in same project');
  assert.equal(pRun.deepEdited.length, 0, 'Must not hijack closed panel UI');
  assert.match(pRun.status.join(' '), /after closing preview/i);
});

test('TRUST #2: persistent non-recycled IDs across delete/save/reopen and origin-cut lineage (missing + ambiguous legacy)', function () {
  var t = lib.addLayer(lib.newTheatre(), 'Original').theatre;
  var a = lib.addActor(t, { name: 'Human pulse', kind: 'sound', t0: 1, dur: 4, loop: { on: true, innerDur: 0.5 }, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } });
  assert.ok(a.ok);
  assert.equal(a.id, 'actor-1');
  var v = lib.centrifugeVariant(a.theatre, [a.id], 'inversion', 7, { total: 10, bpm: 120 });
  assert.ok(v.ok);
  var made = lib.centrifugeApply(a.theatre, v.variant);
  assert.ok(made.ok);
  var childId = made.ids[0];
  assert.notEqual(childId, 'actor-1');

  var removed = lib.removeActor(made.theatre, a.id);
  assert.ok(removed.ok);
  var reopened = JSON.parse(JSON.stringify(removed.theatre));
  assert.deepEqual(lib.validateTheatre(reopened), []);

  var unrelated = lib.addActor(reopened, { name: 'Unrelated new material', kind: 'sound', t0: 0, dur: 1, ref: { type: 'sound', id: 'new-tone', sound: { v: 1, wave: 'square', note: 72 } } });
  assert.ok(unrelated.ok);
  assert.notEqual(unrelated.id, 'actor-1', 'Removed parent ID must never be recycled');
  assert.equal(unrelated.id, 'actor-3');
  assert.equal(lib.theatreFindActor(unrelated.theatre, 'actor-1'), null);

  var lin = lib.resolveActorLineage(unrelated.theatre, childId);
  assert.ok(lin.ok);
  assert.equal(lin.entries.length, 1);
  assert.equal(lin.entries[0].status, 'missing');
  assert.equal(lin.entries[0].actor, null);
  assert.equal(lin.entries[0].origin.id, 'actor-1');
  assert.equal(lin.entries[0].origin.name, 'Human pulse');
  assert.equal(lin.entries[0].origin.kind, 'sound');
  assert.equal(lin.entries[0].origin.t0, 1);
  assert.equal(lin.entries[0].origin.dur, 4);

  // Layer IDs also do not recycle after removeLayer
  var lr = lib.addLayer(unrelated.theatre, 'Temp');
  assert.ok(lr.ok);
  var lrDel = lib.removeLayer(lr.theatre, lr.id);
  assert.ok(lrDel.ok);
  var lrNext = lib.addLayer(JSON.parse(JSON.stringify(lrDel.theatre)), 'Next');
  assert.ok(lrNext.ok);
  assert.notEqual(lrNext.id, lr.id);

  // Legacy data without nextIds or lineage snapshot marks existing parent as ambiguous rather than claiming certainty
  var legacy = {
    version: 1,
    layers: [{ id: 'layer-1', name: 'L', hidden: false, locked: false }, { id: 'layer-2', name: 'C', hidden: false, locked: false }],
    actors: [
      { id: 'actor-1', name: 'Maybe unrelated', kind: 'sound', defId: null, layerId: 'layer-1', t0: 0, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'sound', id: 'new-tone', sound: { v: 1, wave: 'square', note: 72 } } },
      { id: 'actor-2', name: 'Legacy child', kind: 'sound', defId: null, layerId: 'layer-2', t0: 2, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } }, centrifuge: { version: 1, recipe: 'inversion', seed: 7, parents: ['actor-1'] } }
    ],
    defs: []
  };
  assert.deepEqual(lib.validateTheatre(legacy), []);
  var legLin = lib.resolveActorLineage(legacy, 'actor-2');
  assert.equal(legLin.entries[0].status, 'ambiguous');
  // Even if legacy had deleted actor-1 and only kept centrifuge.parents:['actor-1'], adding never recycles actor-1
  var legacyMissingParent = JSON.parse(JSON.stringify(legacy));
  legacyMissingParent.actors = legacyMissingParent.actors.filter(function (x) { return x.id !== 'actor-1'; });
  var addedOnLegacy = lib.addActor(legacyMissingParent, { name: 'After legacy', kind: 'text', ref: { type: 'text', id: 't' } });
  assert.ok(addedOnLegacy.ok);
  assert.notEqual(addedOnLegacy.id, 'actor-1');
});

test('TRUST #3: cf-add-playing excludes hidden layers while preserving visible selection and explicit hidden selection', function () {
  var t = lib.addLayer(lib.newTheatre(), 'L1').theatre;
  var a = lib.addActor(t, { name: 'Pulse', kind: 'sound', t0: 1, dur: 4, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } });
  assert.ok(a.ok);
  var hidden = lib.setLayerFlag(a.theatre, a.theatre.layers[0].id, 'hidden', true);
  assert.ok(hidden.ok);

  assert.deepEqual(lib.centrifugePlayingNowIds(hidden.theatre, 2), [], 'pure eligibility excludes hidden layer');
  assert.deepEqual(lib.centrifugePlayingNowIds(a.theatre, 2), [a.id], 'pure eligibility includes visible layer at playhead');
  assert.deepEqual(lib.centrifugePlayingNowIds(a.theatre, 9), [], 'pure eligibility excludes outside window');

  // Test the actual DOM handler extracted standalone (same slice as audit_centrifuge_probe.cjs)
  var callbacks = {}, elements = {};
  var documentStub = { getElementById: function (id) { return elements[id] || (elements[id] = { value: '', addEventListener: function (ev, fn) { callbacks[id + ':' + ev] = fn; } }); } };
  var chosenIds = null;
  var initCode = extractFn('centrifugeInit');
  function runClick(th, now) {
    chosenIds = [];
    new Function('document', 'State', 'Clock', 'centrifugeAdd', 'centrifugeSay', 'centrifugeSpinClick', 'centrifugeApplyChosen', 'promptInit', 'openPop', 'centrifugeRender', 'CENTRIFUGE_MATERIAL_KINDS', initCode + '\ncentrifugeInit();')(
      documentStub, { theatre: th }, { now: function () { return now; } },
      function (ids) { chosenIds = ids; return ids.length; },
      function () {}, function () {}, function () {}, function () {}, function () {}, function () {},
      ['photo', 'video', 'drawing', 'text', 'sound', 'instrument']
    );
    callbacks['cf-add-playing:click']();
    return chosenIds;
  }
  assert.deepEqual(runClick(hidden.theatre, 2), [], 'cf-add-playing excludes hidden layer');
  assert.deepEqual(runClick(a.theatre, 2), [a.id], 'cf-add-playing still selects visible layer');

  // Explicit selection of hidden layer remains allowed with a note
  var mat = lib.centrifugeMaterial(hidden.theatre, [a.id]);
  assert.ok(mat.ok);
  assert.ok(mat.notes.some(function (n) { return /hidden/i.test(n); }));
});

test('TRUST #4: inversion preserves loop and all 8 attacks while original remains intact', function () {
  var t = lib.addLayer(lib.newTheatre(), 'Original').theatre;
  var a = lib.addActor(t, { name: 'Human pulse', kind: 'sound', t0: 1, dur: 4, loop: { on: true, innerDur: 0.5 }, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60, fadeIn: 0.1, fadeOut: 0.1 } } });
  assert.ok(a.ok);
  var beforeJson = JSON.stringify(a.theatre);

  var v = lib.centrifugeVariant(a.theatre, [a.id], 'inversion', 7, { total: 10, bpm: 120 });
  assert.ok(v.ok, v.error);
  var made = lib.centrifugeApply(a.theatre, v.variant);
  assert.ok(made.ok, made.error);
  assert.deepEqual(lib.validateTheatre(made.theatre), []);

  var derived = lib.theatreFindActor(made.theatre, made.ids[0]);
  assert.deepEqual(derived.loop, { on: true, innerDur: 0.5 });
  var beforeEvents = lib.soundActorEvents(a.theatre, 0, 10, false);
  var afterEvents = lib.soundActorEvents(made.theatre, 0, 10, false).filter(function (e) { return e.actorId === derived.id; });
  assert.equal(beforeEvents.length, 8);
  assert.equal(afterEvents.length, 8, 'Inversion preserves all 8 0.5 s attacks');
  afterEvents.forEach(function (ev, idx) {
    assert.equal(ev.at, 5 + idx * 0.5);
    assert.equal(ev.len, 0.5);
  });
  assert.equal(lib.theatreFindActor(made.theatre, a.id).t0, 1, 'Original untouched');
  assert.equal(JSON.stringify(a.theatre), beforeJson);

  // Rhythm declares when it replaces internal loops with single beat hits
  var rv = lib.centrifugeVariant(a.theatre, [a.id], 'rhythm', 7, { total: 10, bpm: 120 });
  assert.ok(rv.ok);
  assert.ok(rv.variant.notes.some(function (n) { return /loop/i.test(n); }));
});

test('TRUST #2 regression: legacy ambiguous lineage never promotes after unrelated edit or save/reopen; lineage.origins positive case preserved', function () {
  var legacy = {
    version: 1,
    layers: [{ id: 'layer-1', name: 'L', hidden: false, locked: false }, { id: 'layer-2', name: 'C', hidden: false, locked: false }],
    actors: [
      { id: 'actor-1', name: 'Maybe unrelated', kind: 'sound', defId: null, layerId: 'layer-1', t0: 0, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'sound', id: 'new-tone', sound: { v: 1, wave: 'square', note: 72 } } },
      { id: 'actor-2', name: 'Legacy child', kind: 'sound', defId: null, layerId: 'layer-2', t0: 2, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } }, centrifuge: { version: 1, recipe: 'inversion', seed: 7, parents: ['actor-1'] } }
    ],
    defs: []
  };
  assert.deepEqual(lib.validateTheatre(legacy), []);

  var before = lib.resolveActorLineage(legacy, 'actor-2');
  assert.ok(before.ok);
  assert.equal(before.entries[0].status, 'ambiguous');
  assert.equal(before.entries[0].origin, null);

  var edited = lib.addActor(legacy, { name: 'Unrelated note', kind: 'text', t0: 4, dur: 1, ref: { type: 'text', id: 'txt-1' } });
  assert.ok(edited.ok);
  assert.equal(edited.id, 'actor-3');
  assert.deepEqual(edited.theatre.nextIds, { actor: 4 });
  assert.deepEqual(lib.validateTheatre(edited.theatre), []);

  var after = lib.resolveActorLineage(edited.theatre, 'actor-2');
  assert.ok(after.ok);
  assert.equal(after.entries[0].status, 'ambiguous', 'Acquiring nextIds from an unrelated edit must not promote unproven legacy lineage');
  assert.equal(after.entries[0].origin, null);
  assert.equal(after.entries[0].actor.id, 'actor-1');

  var reopened = JSON.parse(JSON.stringify(edited.theatre));
  assert.deepEqual(lib.validateTheatre(reopened), []);
  var afterReopen = lib.resolveActorLineage(reopened, 'actor-2');
  assert.ok(afterReopen.ok);
  assert.equal(afterReopen.entries[0].status, 'ambiguous');
  assert.equal(afterReopen.entries[0].origin, null);
  assert.equal(afterReopen.entries[0].actor.id, 'actor-1');

  // Partial lineage.origins in a project with nextIds: only the parent with a link-specific origin cut is present
  var partial = JSON.parse(JSON.stringify(reopened));
  var pChild = lib.theatreFindActor(partial, 'actor-2');
  pChild.centrifuge.parents = ['actor-1', 'actor-3'];
  pChild.lineage = { v: 1, origins: [{ id: 'actor-1', name: 'Maybe unrelated', kind: 'sound', refId: 'new-tone', t0: 0, dur: 1 }] };
  assert.deepEqual(lib.validateTheatre(partial), []);
  var partRes = lib.resolveActorLineage(partial, 'actor-2');
  assert.ok(partRes.ok);
  assert.equal(partRes.entries.length, 2);
  assert.equal(partRes.entries[0].parentId, 'actor-1');
  assert.equal(partRes.entries[0].status, 'present');
  assert.ok(partRes.entries[0].origin);
  assert.equal(partRes.entries[1].parentId, 'actor-3');
  assert.equal(partRes.entries[1].status, 'ambiguous');
  assert.equal(partRes.entries[1].origin, null);

  // Positive case with lineage.origins existing (created via centrifugeVariant + centrifugeApply)
  var t = lib.addLayer(lib.newTheatre(), 'Original').theatre;
  var a = lib.addActor(t, { name: 'Human pulse', kind: 'sound', t0: 1, dur: 4, loop: { on: true, innerDur: 0.5 }, ref: { type: 'sound', id: 'tone', sound: { v: 1, wave: 'sine', note: 60 } } });
  assert.ok(a.ok);
  var v = lib.centrifugeVariant(a.theatre, [a.id], 'inversion', 7, { total: 10, bpm: 120 });
  assert.ok(v.ok);
  var made = lib.centrifugeApply(a.theatre, v.variant);
  assert.ok(made.ok);
  var childId = made.ids[0];

  var posBefore = lib.resolveActorLineage(made.theatre, childId);
  assert.ok(posBefore.ok);
  assert.equal(posBefore.entries[0].status, 'present');
  assert.equal(posBefore.entries[0].actor.id, 'actor-1');
  assert.equal(posBefore.entries[0].origin.id, 'actor-1');
  assert.equal(posBefore.entries[0].origin.name, 'Human pulse');

  var posEdited = lib.addActor(made.theatre, { name: 'Side voice', kind: 'text', t0: 0, dur: 1, ref: { type: 'text', id: 'side' } });
  assert.ok(posEdited.ok);
  var posReopened = JSON.parse(JSON.stringify(posEdited.theatre));
  assert.deepEqual(lib.validateTheatre(posReopened), []);
  var posAfter = lib.resolveActorLineage(posReopened, childId);
  assert.ok(posAfter.ok);
  assert.equal(posAfter.entries[0].status, 'present');
  assert.equal(posAfter.entries[0].origin.id, 'actor-1');
  assert.equal(posAfter.entries[0].origin.name, 'Human pulse');

  // Mismatch guard: tampering parent ref.id (even to empty or another ref.id) or kind makes lineage ambiguous
  var tamperedEmpty = JSON.parse(JSON.stringify(made.theatre));
  lib.theatreFindActor(tamperedEmpty, a.id).ref.id = '';
  var resTamperEmpty = lib.resolveActorLineage(tamperedEmpty, childId);
  assert.ok(resTamperEmpty.ok);
  assert.equal(resTamperEmpty.entries[0].status, 'ambiguous');

  var tamperedDiff = JSON.parse(JSON.stringify(made.theatre));
  lib.theatreFindActor(tamperedDiff, a.id).ref.id = 'other-tone';
  var resTamperDiff = lib.resolveActorLineage(tamperedDiff, childId);
  assert.ok(resTamperDiff.ok);
  assert.equal(resTamperDiff.entries[0].status, 'ambiguous');
});

test('Milestone 2 Audio: Sound.stopKind isolates cf-preview without cutting Sound governor or stopping actors; single AudioContext invariant holds', function () {
  var masterGain = { gain: { value: 0.62, cancelScheduledValues: function () {} } };
  var gov = lib.createSoundGovernor({ getMaster: function () { return masterGain; }, level: 0.62 });
  var stops = { prev1: 0, prev2: 0, act1: 0, act2: 0 };
  assert.equal(gov.track('cf-preview', { stop: function () { stops.prev1++; } }), true);
  assert.equal(gov.track('cf-preview', { stop: function () { stops.prev2++; } }), true);
  assert.equal(gov.track('actor', { stop: function () { stops.act1++; } }), true);
  assert.equal(gov.track('actor', { stop: function () { stops.act2++; } }), true);

  var cleared = gov.stopKind('cf-preview');
  assert.equal(cleared, 2);
  assert.equal(stops.prev1, 1);
  assert.equal(stops.prev2, 1);
  assert.equal(stops.act1, 0, 'stopKind(cf-preview) must not stop stage actor voices');
  assert.equal(stops.act2, 0);
  assert.equal(gov.isCut(), false, 'stopKind must not trigger global cut state');
  assert.equal(masterGain.gain.value, 0.62, 'stopKind must leave master gain intact');

  var rest = gov.stopVoices();
  assert.equal(rest.actor, 2);
  assert.equal(rest['cf-preview'], 0);

  // Sound governor global Stop Sound group registration & single AudioContext invariant
  assert.ok(/Sound\.registerGroup\('cf-preview',\s*centrifugeStopPreview\)/.test(html), 'cf-preview registers with global Sound governor');
  assert.equal((html.match(/new Ctor\(/g) || []).length, 1, 'Exactly one AudioContext constructor call');
});

test('Milestone 2 Gestures & AV Preview: 3-vs-5 compare, isolated preview theatre, anchors, pause gap, intensity, and panel invariants', function () {
  var t = lib.addLayer(lib.newTheatre(), 'L1').theatre;
  var a1 = lib.addActor(t, { name: 'Pinned Photo', kind: 'photo', t0: 0.5, dur: 1.5, x: 0.22, y: 0.31, scale: 1.4, rot: -12, opacity: 0.85, ref: { type: 'embedded-media', id: 'p1', dataUri: PNG_A } });
  assert.ok(a1.ok);
  var a2 = lib.addActor(a1.theatre, { name: 'Moving Sound', kind: 'sound', t0: 1.0, dur: 2.0, x: 0.7, y: 0.6, loop: { on: true, innerDur: 0.5 }, ref: { type: 'sound', id: 's1', sound: { v: 1, wave: 'sine', note: 64 } } });
  assert.ok(a2.ok);
  var beforeJson = JSON.stringify(a2.theatre);

  var spun = lib.centrifugeSpin(a2.theatre, [a1.id, a2.id], 11, { total: 16, bpm: 120, sessionBytes: 0 });
  assert.ok(spun.ok, spun.error);
  assert.equal(spun.variants.length, 5);

  var slice3 = lib.centrifugeCompareSlice(spun.variants, false, -1);
  assert.equal(slice3.length, 3);
  var chosenSlice = lib.centrifugeCompareSlice(spun.variants, false, 1);
  assert.equal(chosenSlice.length, 3);
  assert.ok(chosenSlice.some(function (e) { return e.index === 1; }), 'chosen variant remains visible in 3-card sample');
  assert.equal(lib.centrifugeCompareSlice(spun.variants, true, -1).length, 5, 'All 5 toggle reveals all 5 variants');

  // Preview theatre matches Apply without mutating input theatre
  var preview = lib.centrifugePreviewTheatre(spun.variants[3], { maxDur: 4.0 });
  assert.ok(preview.ok);
  assert.deepEqual(lib.validateTheatre(preview.theatre), []);
  assert.equal(preview.theatre.actors.length, spun.variants[3].specs.length);
  assert.ok(preview.window.dur <= 4.0);
  assert.equal(JSON.stringify(a2.theatre), beforeJson);

  // Anchors: actor anchor stays pinned and pause anchor opens breathing gap without changing source theatre
  var anchored = lib.centrifugeVariant(a2.theatre, [a1.id, a2.id], 'collage', 11, {
    total: 16, bpm: 120, intensity: 0.75,
    anchors: [{ kind: 'actor', id: a1.id }, { kind: 'pause', t0: 2.0, dur: 0.8 }]
  });
  assert.ok(anchored.ok, anchored.error);
  var pinnedPiece = anchored.variant.specs.find(function (sp) { return sp.name === 'Pinned Photo'; });
  assert.ok(pinnedPiece);
  assert.equal(pinnedPiece.t0, 0.5);
  assert.equal(pinnedPiece.dur, 1.5);
  assert.equal(pinnedPiece.x, 0.22);
  assert.equal(pinnedPiece.y, 0.31);
  assert.equal(pinnedPiece.scale, 1.4);
  assert.equal(pinnedPiece.rot, -12);
  assert.equal(pinnedPiece.opacity, 0.85);
  anchored.variant.specs.forEach(function (sp) {
    if (sp.name !== 'Pinned Photo') {
      assert.equal(sp.t0 < 2.8 && sp.t0 + sp.dur > 2.0, false, 'Unanchored piece avoids pause anchor window [2.0, 2.8)');
    }
  });

  // Intensity = 0 preserves original positions/timings on inversion-like / collage variations
  var zeroInt = lib.centrifugeVariant(a2.theatre, [a1.id, a2.id], 'inversion', 11, { total: 16, bpm: 120, intensity: 0 });
  assert.ok(zeroInt.ok);
  assert.equal(zeroInt.variant.specs[0].t0, 0.5);
  assert.equal(zeroInt.variant.specs[0].x, 0.22);
  assert.equal(zeroInt.variant.specs[0].y, 0.31);
  assert.deepEqual(zeroInt.variant.specs[1].loop, { on: true, innerDur: 0.5 });

  // Panel structural, CSS & wording invariants
  var posSpin = html.indexOf('id="cf-spin"'), posApply = html.indexOf('id="cf-apply"'),
      posPrompt = html.indexOf('id="cf-prompt"'), posVars = html.indexOf('id="cf-variants"'),
      posSeed = html.indexOf('id="cf-seed-box"');
  assert.ok(posSpin > 0 && posApply > posSpin && posPrompt > posApply && posVars > posPrompt && posSeed > posVars);
  var panelSlice = html.slice(html.indexOf('id="centrifuge-panel"'), html.indexOf('id="prompt-panel"'));
  assert.equal(/\b(AI|assistant|intelligen|smart|chat)\b/i.test(panelSlice), false, 'Centrifuge panel stays calm tool language');
  var cfCssStart = html.indexOf('#centrifuge-panel .cf-row');
  var cfCssEnd = html.indexOf('#lab-items #stage-tools', cfCssStart);
  assert.ok(cfCssStart > 0 && cfCssEnd > cfCssStart);
  var cfCss = html.slice(cfCssStart, cfCssEnd);
  assert.equal(/box-shadow|gradient\(/i.test(cfCss), false, 'Centrifuge CSS keeps flat graphite aesthetic without box-shadow or gradients');
});

test('Milestone 2 Living Seed v0 passage: photo + drawing + sound save/reopen, compatible replace, honest void withdraw, incompatible refusal, repair, discrete genealogy <= 4 without Living Link', function () {
  var t0 = lib.addLayer(lib.newTheatre(), 'Passage').theatre;
  var p = lib.addActor(t0, { name: 'Photo A', kind: 'photo', t0: 0, dur: 1.5, ref: { type: 'embedded-media', id: 'img-a', dataUri: PNG_A } });
  var d = lib.addActor(p.theatre, { name: 'Stroke A', kind: 'drawing', t0: 2.0, dur: 1.5, ref: { type: 'drawing', id: 'draw-a', strokes: [[{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }]] } });
  var s = lib.addActor(d.theatre, { name: 'Pulse A', kind: 'sound', t0: 4.0, dur: 4.0, loop: { on: true, innerDur: 0.5 }, ref: { type: 'sound', id: 'snd-a', sound: { v: 1, wave: 'sine', note: 60 } } });
  assert.ok(p.ok && d.ok && s.ok);

  var built = lib.buildLivingSeed(s.theatre, [p.id, d.id, s.id], { name: 'First Essay' });
  assert.ok(built.ok, built.error);
  var seed = built.seed;
  assert.equal(seed.format, lib.SEED_FORMAT);
  assert.equal(seed.version, lib.SEED_VERSION);
  assert.deepEqual(seed.slots.map(function (sl) { return sl.accepts[0]; }), ['photo', 'drawing', 'sound'], 'Preserves exact entry order');
  assert.equal(seed.pauseSec, 0.5, 'Captures initial pause between slots');
  assert.equal(seed.createdFrom.depth, 0);
  assert.equal(seed.createdFrom.livingLink, false);
  assert.ok(seed.relations.some(function (r) { return r.kind === 'entry-order' && r.slots.length === 3; }));
  assert.ok(seed.relations.some(function (r) { return r.kind === 'pause' && r.sec === 0.5; }));
  assert.ok(seed.relations.some(function (r) { return r.kind === 'repetition' && r.slotId === 'slot-3' && r.innerDur === 0.5; }));

  // Save & reopen roundtrip
  var reopened = JSON.parse(JSON.stringify(seed));
  assert.deepEqual(lib.validateLivingSeed(reopened), { ok: true, errors: [] });

  // Compatible replace of photo keeps entry order, pause, repetition, and 8 sound attacks
  var repl = lib.seedReplaceSlot(reopened, 'slot-1', { kind: 'photo', name: 'Photo B', ref: { type: 'embedded-media', id: 'img-b', dataUri: PNG_B } });
  assert.ok(repl.ok, repl.error);
  assert.equal(repl.seed.slots[0].name, 'Photo B');
  assert.equal(repl.seed.slots[0].material.ref.dataUri, PNG_B);
  assert.equal(repl.seed.pauseSec, 0.5);
  assert.deepEqual(repl.seed.slots[2].loop, { on: true, innerDur: 0.5 });
  var prevRepl = lib.seedToPreviewTheatre(repl.seed, { total: 20 });
  assert.ok(prevRepl.ok, prevRepl.error);
  assert.equal(lib.soundActorEvents(prevRepl.theatre, 0, 20, false).length, 8, 'Sound repetition keeps all 8 attacks after replacing photo');

  // Incompatible replacement is refused with concrete error and leaves seed untouched
  var beforeReplJson = JSON.stringify(repl.seed);
  var badRepl = lib.seedReplaceSlot(repl.seed, 'slot-1', { kind: 'sound', name: 'Wrong sound', ref: { type: 'sound', id: 'bad', sound: { v: 1, wave: 'sine', note: 62 } } });
  assert.equal(badRepl.ok, false);
  assert.match(badRepl.error, /Cannot place sound in slot/i);
  assert.equal(JSON.stringify(repl.seed), beforeReplJson, 'Refused replacement must never mutate seed');

  // Withdraw slot-2 (drawing) opens honest void without auto-filling neighbor material
  var wd = lib.seedWithdrawSlot(repl.seed, 'slot-2');
  assert.ok(wd.ok, wd.error);
  assert.equal(wd.seed.slots[1].state, 'void');
  assert.equal(wd.seed.slots[1].material, null);
  var prevWd = lib.seedToPreviewTheatre(wd.seed, { total: 20 });
  assert.ok(prevWd.ok);
  assert.deepEqual(prevWd.voids, ['slot-2']);
  assert.equal(prevWd.theatre.actors.length, 2, 'Only bound slots render; withdrawn slot stays an empty gap');
  assert.equal(prevWd.theatre.actors[0].t0, 0);
  assert.equal(prevWd.theatre.actors[1].t0, 4.0, 'Gap for slot-2 stays open at original timing');

  // Sequential mode also preserves open void timing gap
  var seqWd = lib.seedToPreviewTheatre(wd.seed, { pauseSec: 1.0, total: 20 });
  assert.ok(seqWd.ok);
  assert.equal(seqWd.theatre.actors[0].t0, 0);
  assert.equal(seqWd.theatre.actors[1].t0, 5.0, 'Sequential timing advances across withdrawn slot-2 (1.5+1.0 + 1.5+1.0 = 5.0)');

  // Missing source state & repair
  var mkMissing = lib.seedMarkSlotMissing(wd.seed, 'slot-1', 'External file removed.');
  assert.ok(mkMissing.ok);
  assert.equal(mkMissing.seed.slots[0].state, 'missing');
  var badRepair = lib.seedRepairSlot(mkMissing.seed, 'slot-1', { kind: 'text', name: 'Note', ref: { type: 'text', id: 'txt' } });
  assert.equal(badRepair.ok, false);
  assert.match(badRepair.error, /Cannot place text in slot/i);
  var repaired = lib.seedRepairSlot(mkMissing.seed, 'slot-1', { kind: 'photo', name: 'Photo C', ref: { type: 'embedded-media', id: 'img-c', dataUri: PNG_A } });
  assert.ok(repaired.ok, repaired.error);
  assert.equal(repaired.seed.slots[0].state, 'bound');
  assert.equal(repaired.seed.slots[1].state, 'void', 'Repair preserves honest void in sibling slot');

  // Apply on clean stage creates independent editable actors in 1 step
  var stageHost = lib.addLayer(lib.newTheatre(), 'Host').theatre;
  var applied = lib.applyLivingSeed(stageHost, repaired.seed, { total: 20, sessionBytes: 0 });
  assert.ok(applied.ok, applied.error);
  assert.deepEqual(lib.validateTheatre(applied.theatre), []);
  assert.equal(applied.ids.length, 2);
  assert.deepEqual(applied.voids, ['slot-2']);
  var placedPhoto = lib.theatreFindActor(applied.theatre, applied.ids[0]);
  assert.equal(placedPhoto.name, 'Photo C');
  assert.deepEqual(placedPhoto.seedRef, { v: 1, seedId: repaired.seed.id, slotId: 'slot-1' });
  var placedSound = lib.theatreFindActor(applied.theatre, applied.ids[1]);
  assert.equal(lib.soundActorEvents(applied.theatre, 0, 20, false).filter(function (e) { return e.actorId === placedSound.id; }).length, 8);

  // Discrete genealogy depth <= 4, cycle check, Living Link strictly disabled
  var cur = repaired.seed;
  for (var depth = 1; depth <= lib.SEED_MAX_DEPTH; depth++) {
    var drv = lib.seedDerive(cur, { name: 'Gen ' + depth });
    assert.ok(drv.ok, drv.error);
    assert.equal(drv.seed.createdFrom.depth, depth);
    assert.equal(drv.seed.createdFrom.parentSeedId, cur.id);
    assert.equal(drv.seed.createdFrom.livingLink, false);
    assert.equal(drv.seed.createdFrom.ancestors.length, depth);
    cur = drv.seed;
  }
  var tooDeep = lib.seedDerive(cur, {});
  assert.equal(tooDeep.ok, false);
  assert.match(tooDeep.error, /depth is limited to 4/i);

  var cyclic = lib.seedDerive(reopened, { id: reopened.id });
  assert.equal(cyclic.ok, false);
  assert.match(cyclic.error, /cycle/i);

  var linkAttempt = JSON.parse(JSON.stringify(reopened));
  linkAttempt.createdFrom.livingLink = true;
  assert.equal(lib.validateLivingSeed(linkAttempt).ok, false);

  // Reopened Seed with explicit pauseSec and repeat > 1 keeps drawing, sound, pause, order, repeat & relations on photo replace
  var multiBuilt = lib.buildLivingSeed(s.theatre, [p.id, d.id, s.id], { name: 'Repeated Passage', pauseSec: 0.5, repeat: 2 });
  assert.ok(multiBuilt.ok, multiBuilt.error);
  var multiReopened = JSON.parse(JSON.stringify(multiBuilt.seed));
  var multiReplaced = lib.seedReplaceSlot(multiReopened, 'slot-1', { kind: 'photo', name: 'Photo B', ref: { type: 'embedded-media', id: 'img-b2', dataUri: PNG_B } });
  assert.ok(multiReplaced.ok, multiReplaced.error);
  assert.deepEqual(multiReplaced.seed.slots.map(function (sl) { return sl.accepts[0]; }), ['photo', 'drawing', 'sound']);
  assert.equal(multiReplaced.seed.slots[1].name, 'Stroke A');
  assert.equal(multiReplaced.seed.slots[2].name, 'Pulse A');
  assert.equal(multiReplaced.seed.pauseSec, 0.5);
  assert.equal(multiReplaced.seed.repeat, 2);
  assert.deepEqual(multiReplaced.seed.slots[2].loop, { on: true, innerDur: 0.5 });
  assert.ok(multiReplaced.seed.relations.some(function (r) { return r.kind === 'repetition' && r.slotId === 'slot-3' && r.repeat === 2 && r.innerDur === 0.5; }));
  var multiPreview = lib.seedToPreviewTheatre(multiReplaced.seed, { pauseSec: 0.5, repeat: 2, total: 30 });
  assert.ok(multiPreview.ok);
  assert.equal(multiPreview.theatre.actors.length, 6, '2 repeats x 3 slots');
  assert.equal(lib.soundActorEvents(multiPreview.theatre, 0, 30, false).length, 16, '8 sound attacks x 2 repeats preserved');
});




test('M2-SEED-ORIGIN: per-spec originActorId survives variant reorder and repetition without positional guesswork', function () {
  var t = lib.addLayer(lib.newTheatre(), 'Sources').theatre;
  var lid = t.layers[0].id;
  t = lib.addActor(t, { layerId: lid, name: 'Photo A', kind: 'photo', t0: 0, dur: 2, ref: { type: 'embedded-media', id: 'p-1', dataUri: PNG_A } }).theatre;
  t = lib.addActor(t, { layerId: lid, name: 'Draw B', kind: 'drawing', t0: 1, dur: 2, ref: { type: 'drawing', id: 'd-1', strokes: [[{ x: 0.1, y: 0.1 }, { x: 0.8, y: 0.7 }]] } }).theatre;
  t = lib.addActor(t, { layerId: lid, name: 'Sound C', kind: 'sound', t0: 0.5, dur: 2, ref: { type: 'sound', id: 's-1', sound: { v: 1, wave: 'triangle', note: 62 } } }).theatre;

  var spin = lib.centrifugeSpin(t, ['actor-1', 'actor-2', 'actor-3'], 11, { total: 16, bpm: 120 });
  assert.ok(spin.ok, spin.error);

  var expectedByKind = { photo: 'actor-1', drawing: 'actor-2', sound: 'actor-3' };
  var collage = spin.variants.find(function (v) { return v.recipe === 'collage'; });
  var repetition = spin.variants.find(function (v) { return v.recipe === 'repetition'; });
  assert.ok(collage && repetition);

  var sCol = lib.buildLivingSeedFromVariant(collage, { id: 'seed-col-11' });
  assert.ok(sCol.ok, sCol.error);
  sCol.seed.slots.forEach(function (sl) {
    assert.equal(sl.originActorId, expectedByKind[sl.accepts[0]]);
  });
  var uniqueColOrigins = Array.from(new Set(sCol.seed.slots.map(function (s) { return s.originActorId; })));
  assert.deepEqual(sCol.seed.createdFrom.actorIds, uniqueColOrigins);

  var sRep = lib.buildLivingSeedFromVariant(repetition, { id: 'seed-rep-11' });
  assert.ok(sRep.ok, sRep.error);
  assert.ok(sRep.seed.slots.length >= 3);
  var repKind = sRep.seed.slots[0].accepts[0];
  sRep.seed.slots.forEach(function (sl) {
    assert.equal(sl.originActorId, expectedByKind[repKind]);
  });
  assert.deepEqual(sRep.seed.createdFrom.actorIds, [expectedByKind[repKind]]);

  var syntheticNoOrigin = {
    recipe: 'collage',
    seed: 11,
    parents: ['actor-1', 'actor-2', 'actor-3'],
    specs: [
      { kind: 'drawing', name: 'Unknown Spec', t0: 0, dur: 1, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, loop: null, ref: { type: 'drawing', id: 'd-u', strokes: [[{ x: 0.2, y: 0.2 }, { x: 0.7, y: 0.7 }]] } }
    ]
  };
  var sUnk = lib.buildLivingSeedFromVariant(syntheticNoOrigin, { id: 'seed-unk' });
  assert.ok(sUnk.ok, sUnk.error);
  assert.equal(sUnk.seed.slots[0].originActorId, null);
  assert.deepEqual(sUnk.seed.createdFrom.actorIds, []);
});

test('M2-SEED-LATE-REPLACE: stale async Photo file callbacks never mutate a switched, closed, withdrawn, or superseded Seed', function () {
  var cfIdx = html.indexOf('var CF = {');
  var cfEnd = html.indexOf('\nvar cfPreviewSeq', cfIdx);
  assert.ok(cfIdx > 0 && cfEnd > cfIdx);
  var cfBlock = html.slice(cfIdx, cfEnd);

  function makeFakeEl(tag, id) {
    var listeners = {};
    var attrs = {};
    return {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: id || '',
      className: '',
      children: [],
      attributes: attrs,
      hidden: id === 'centrifuge-panel',
      disabled: false,
      open: false,
      value: '',
      files: [],
      _text: '',
      _html: '',
      get textContent() { return this._text; },
      set textContent(v) { this._text = String(v); if (v === '') this.children = []; },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = String(v); },
      setAttribute: function (k, v) { attrs[k] = String(v); },
      getAttribute: function (k) { return attrs[k]; },
      appendChild: function (ch) { this.children.push(ch); return ch; },
      addEventListener: function (ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); },
      click: function () { this.dispatch('click'); },
      dispatch: function (ev) {
        (listeners[ev] || []).forEach(function (fn) { fn({ type: ev }); });
      }
    };
  }
  function walkFind(root, pred) {
    var out = [];
    if (!root) return out;
    if (pred(root)) out.push(root);
    (root.children || []).forEach(function (ch) {
      out = out.concat(walkFind(ch, pred));
    });
    return out;
  }

  var ids = {};
  ['cf-seed-box', 'cf-seed-slots', 'cf-seed-meta', 'cf-seed-preview', 'cf-seed-place',
    'cf-seed-save', 'cf-seed-open', 'cf-seed-file', 'cf-seed-derive', 'cf-seed-pause',
    'cf-seed-repeat', 'cf-seed-capture', 'cf-seed-preview-wrap', 'cf-seed-thumb',
    'cf-seed-strip', 'centrifuge-panel', 'rail-lab', 'add-items', 'rail-add',
    'lab-items', 'prompt-panel', 'stagehand-panel', 'stagehand'].forEach(function (id) {
    ids[id] = makeFakeEl('DIV', id);
  });

  var fakeDocument = {
    activeElement: null,
    getElementById: function (id) { return ids[id] || null; },
    createElement: function (tag) { return makeFakeEl(tag, ''); },
    querySelector: function () { return null; }
  };

  var fileReadQueue = [];
  var seedFileQueue = [];
  var says = [], errors = [];
  var nextSrcId = 0;

  function FakeFileReader() {
    this.onload = null;
    this.onerror = null;
    this.result = '';
    seedFileQueue.push(this);
  }
  FakeFileReader.prototype.readAsText = function (f) { this._file = f; };

  var POPS = {
    centrifuge: { el: ids['centrifuge-panel'], btn: ids['rail-lab'], w: 360 }
  };

  var harnessCode = [
    cfBlock,
    extractFn('openPop'),
    extractFn('closePop'),
    extractFn('resetIndependentClips'),
    extractFn('centrifugeSeedRender'),
    extractFn('centrifugeSeedInit'),
    'return { CF: CF, openPop: openPop, closePop: closePop, resetIndependentClips: resetIndependentClips, centrifugeTouchSeed: centrifugeTouchSeed, render: centrifugeSeedRender, init: centrifugeSeedInit };'
  ].join('\n');

  var State = { theatre: lib.addLayer(lib.newTheatre(), 'L').theatre };
  var Clock = { getTotalDuration: function () { return 10; } };
  var libKeys = [
    'buildLivingSeed', 'buildLivingSeedFromVariant', 'validateLivingSeed', 'openLivingSeed',
    'seedReplaceSlot', 'seedWithdrawSlot', 'seedMarkSlotMissing', 'seedRepairSlot', 'seedDerive',
    'seedToPreviewTheatre', 'applyLivingSeed', 'seedExtractRelations', 'theatreFindDef'
  ];

  var api = new Function(
    'document', 'POPS', 'State', 'Clock', 'CENTRIFUGE_MATERIAL_KINDS', 'MEDIA_MAX_BYTES',
    'clipBudgetCheck', 'clipSessionBytes', 'clipNewSourceId', 'readFileAsDataUri', 'FileReader',
    'centrifugeDrawThumb', 'centrifugeStopPreview', 'centrifugePlayPreview', 'centrifugeRender',
    'centrifugeActiveAnchors', 'centrifugeSay', 'showError', 'downloadBlob', 'clipExportName',
    'theatreDo', 'setSel', 'closeSurfaces', 'floatPlace', 'rectOf', 'renderStagehand',
    'independentRenderers', 'clipHistoryUris', 'clipHistoryKeys', 'clipHistoryCounter',
    'clipImportEpoch', 'clipRenderBusy', 'closeClipPreview', 'releaseClipElement',
    libKeys.join(','),
    harnessCode
  ).apply(null, [
    fakeDocument, POPS, State, Clock, ['photo', 'drawing', 'sound', 'video'], 8 * 1024 * 1024,
    function () { return { ok: true }; }, function () { return 0; }, function () { return 'src-' + (++nextSrcId); },
    function (file, cb) { fileReadQueue.push({ file: file, cb: cb }); }, FakeFileReader,
    function () {}, function () {}, function () {}, function () {},
    function () { return []; }, function (msg) { says.push(msg); }, function (msg) { errors.push(msg); },
    function () {}, function (n) { return n; }, function () { return { ok: false }; }, function () {},
    function () {}, function () {}, function () {}, function () {},
    new Map(), new Map(), new Map(), 0, 0, null, function () {}, function () {}
  ].concat(libKeys.map(function (k) { return lib[k]; })));

  api.init();
  api.openPop('centrifuge', ids['rail-lab']);

  function makeSeed(id, name, photoName) {
    var t = lib.addLayer(lib.newTheatre(), 'L').theatre;
    var a = lib.addActor(t, { layerId: 'layer-1', name: photoName, kind: 'photo', t0: 0, dur: 2, ref: { type: 'embedded-media', id: id + '-m', dataUri: PNG_A } });
    return lib.buildLivingSeed(a.theatre, [a.id], { id: id, name: name }).seed;
  }

  var seedA = makeSeed('seed-A', 'Seed A', 'Photo A');
  var seedB = makeSeed('seed-B', 'Seed B', 'Target B');

  function startPhotoUpload(filename) {
    api.CF.openPickerSlot = 'slot-1';
    api.render();
    var finps = walkFind(ids['cf-seed-slots'], function (el) { return el.tagName === 'INPUT' && el.type === 'file'; });
    assert.equal(finps.length, 1);
    finps[0].files = [{ name: filename, type: 'image/png', size: 128 }];
    finps[0].dispatch('change');
  }

  // (a) A starts Photo file... -> open B via #cf-seed-file -> A finishes late -> B must remain intact
  api.centrifugeTouchSeed(seedA);
  startPhotoUpload('late-from-A.png');
  assert.equal(fileReadQueue.length, 1);

  ids['cf-seed-file'].files = [{ name: 'seed-B.stage-seed.json' }];
  ids['cf-seed-file'].dispatch('change');
  assert.equal(seedFileQueue.length, 1);
  seedFileQueue[0].result = JSON.stringify(seedB);
  seedFileQueue[0].onload();
  assert.equal(api.CF.seedDoc.id, 'seed-B');

  says.length = 0;
  fileReadQueue.shift().cb(PNG_B);
  assert.equal(api.CF.seedDoc.id, 'seed-B');
  assert.equal(api.CF.seedDoc.slots[0].name, 'Target B');
  assert.ok(!says.some(function (s) { return s.indexOf('Relations preserved') >= 0; }));

  // (b) B starts Photo file... -> closePop('centrifuge') -> reopen -> pre-close callback fires -> dropped
  startPhotoUpload('pre-close.png');
  assert.equal(fileReadQueue.length, 1);
  api.closePop('centrifuge');
  assert.equal(api.CF.panelOpen, false);
  api.openPop('centrifuge', ids['rail-lab']);
  fileReadQueue.shift().cb(PNG_B);
  assert.equal(api.CF.seedDoc.slots[0].name, 'Target B');

  // (c) Start Photo file... -> Withdraw slot-1 -> stale callback completes -> slot stays void
  startPhotoUpload('before-withdraw.png');
  assert.equal(fileReadQueue.length, 1);
  var wdBtns = walkFind(ids['cf-seed-slots'], function (el) { return el.className === 'cf-slot-withdraw'; });
  assert.equal(wdBtns.length, 1);
  wdBtns[0].click();
  assert.equal(api.CF.seedDoc.slots[0].state, 'void');
  fileReadQueue.shift().cb(PNG_B);
  assert.equal(api.CF.seedDoc.slots[0].state, 'void');
  assert.equal(api.CF.seedDoc.slots[0].material, null);

  // (d) Superseding request on fresh Seed C: req1 -> req2 -> req2 completes -> stale req1 ignored
  var seedC = makeSeed('seed-C', 'Seed C', 'Photo C');
  api.centrifugeTouchSeed(seedC);
  startPhotoUpload('req1-stale.png');
  startPhotoUpload('req2-winner.png');
  assert.equal(fileReadQueue.length, 2);
  var q1 = fileReadQueue.shift(), q2 = fileReadQueue.shift();
  q2.cb(PNG_B);
  assert.equal(api.CF.seedDoc.slots[0].name, 'req2-winner');
  q1.cb(PNG_A);
  assert.equal(api.CF.seedDoc.slots[0].name, 'req2-winner');
  assert.equal(api.CF.seedDoc.slots[0].material.ref.dataUri, PNG_B);

  // (e) Direct Seed open late callback dropped when centrifuge popover closed
  ids['cf-seed-file'].files = [{ name: 'late-open.stage-seed.json' }];
  ids['cf-seed-file'].dispatch('change');
  var lateFr = seedFileQueue[seedFileQueue.length - 1];
  api.closePop('centrifuge');
  lateFr.result = JSON.stringify(seedA);
  lateFr.onload();
  assert.equal(api.CF.seedDoc.id, 'seed-C');
  assert.equal(errors.length, 0);
});

test('M2-SEED-DEPENDENCY: detects non-portable session refs on capture/open, demotes to missing, never binds Session B clipV1, repairs cleanly', function () {
  var leg = lib.addActor(lib.addLayer(lib.newTheatre(), 'Session A').theatre, {
    layerId: 'layer-1', name: 'Session A Photo', kind: 'photo', t0: 0, dur: 2,
    ref: { type: 'media', id: 'clipV1' }
  }).theatre;

  // Without snapshot -> explicit missing state, never silently portable
  var bNoSnap = lib.buildLivingSeed(leg, ['actor-1'], { id: 'seed-leg-nosnap' });
  assert.ok(bNoSnap.ok, bNoSnap.error);
  assert.equal(bNoSnap.seed.slots[0].state, 'missing');
  assert.equal(bNoSnap.seed.slots[0].material, null);
  assert.ok(bNoSnap.seed.slots[0].missingReason && bNoSnap.seed.slots[0].missingReason.indexOf('clipV1') >= 0);

  // In Session B, drawActorBody must never resolve missing slot to Session B's State.clipV1
  var prevLeg = lib.seedToPreviewTheatre(bNoSnap.seed, { total: 10 });
  assert.ok(prevLeg.ok);
  assert.equal(prevLeg.theatre.actors.length, 0);
  assert.deepEqual(prevLeg.missing, ['slot-1']);
  var appLeg = lib.applyLivingSeed(lib.addLayer(lib.newTheatre(), 'Session B').theatre, bNoSnap.seed, { total: 10, sessionBytes: 0 });
  assert.equal(appLeg.ok, false);

  // With snapshot -> resolves into embedded-media cleanly
  var bWithSnap = lib.buildLivingSeed(leg, ['actor-1'], {
    id: 'seed-leg-snap',
    mediaSnapshots: { clipV1: { type: 'image', mime: 'image/png', name: 'snap.png', dataUri: PNG_A } }
  });
  assert.ok(bWithSnap.ok, bWithSnap.error);
  assert.equal(bWithSnap.seed.slots[0].state, 'bound');
  assert.equal(bWithSnap.seed.slots[0].material.ref.type, 'embedded-media');
  assert.equal(bWithSnap.seed.slots[0].material.ref.dataUri, PNG_A);

  // Opening tampered/old JSON with legacy {type:'media',id:'clipV1'} or embedded-media without dataUri:
  var tMulti = lib.addLayer(lib.newTheatre(), 'A').theatre;
  tMulti = lib.addActor(tMulti, { layerId: 'layer-1', name: 'P', kind: 'photo', t0: 0, dur: 1.5, ref: { type: 'embedded-media', id: 'm1', dataUri: PNG_A } }).theatre;
  tMulti = lib.addActor(tMulti, { layerId: 'layer-1', name: 'D', kind: 'drawing', t0: 1.9, dur: 1.5, ref: { type: 'drawing', id: 'd1', strokes: [[{ x: 0.1, y: 0.2 }, { x: 0.8, y: 0.7 }]] } }).theatre;
  var multiSeed = lib.buildLivingSeed(tMulti, ['actor-1', 'actor-2'], { id: 'seed-multi', pauseSec: 0.4, repeat: 2 }).seed;

  var rawClipRef = JSON.parse(JSON.stringify(multiSeed));
  rawClipRef.slots[0].material.ref = { type: 'media', id: 'clipV1' };
  assert.equal(lib.validateLivingSeed(rawClipRef).ok, false);
  var openedClip = lib.openLivingSeed(rawClipRef);
  assert.ok(openedClip.ok);
  assert.deepEqual(openedClip.missing, ['slot-1']);
  assert.equal(openedClip.seed.slots[0].state, 'missing');
  assert.equal(openedClip.seed.slots[0].material, null);
  assert.equal(openedClip.seed.slots[1].state, 'bound');
  assert.equal(openedClip.seed.pauseSec, 0.4);
  assert.equal(openedClip.seed.repeat, 2);

  var rawNoData = JSON.parse(JSON.stringify(multiSeed));
  rawNoData.slots[0].material.ref = { type: 'embedded-media', id: 'no-uri' };
  assert.equal(lib.validateLivingSeed(rawNoData).ok, false);
  var openedNoData = lib.openLivingSeed(rawNoData);
  assert.ok(openedNoData.ok);
  assert.deepEqual(openedNoData.missing, ['slot-1']);
  assert.equal(openedNoData.seed.slots[0].state, 'missing');

  // seedRepairSlot refuses non-portable source then accepts portable embedded-media
  var refusedRepair = lib.seedRepairSlot(openedClip.seed, 'slot-1', { kind: 'photo', name: 'Bad', ref: { type: 'media', id: 'clipV1' } });
  assert.equal(refusedRepair.ok, false);
  var fixedRepair = lib.seedRepairSlot(openedClip.seed, 'slot-1', { kind: 'photo', name: 'Good', ref: { type: 'embedded-media', id: 'fixed-1', dataUri: PNG_B } });
  assert.ok(fixedRepair.ok, fixedRepair.error);
  assert.equal(fixedRepair.seed.slots[0].state, 'bound');
  assert.equal(fixedRepair.seed.slots[0].material.ref.dataUri, PNG_B);
});

test('M2-PREVIEW-VIDEO-SEEK: single video seek per draw without warmup seek to sourceIn, preserving stage actor renderer on release', function () {
  var seeks = [], draws = [], released = [];
  var videoStub = {
    tagName: 'VIDEO', src: '', seeking: false, readyState: 2, duration: 20, videoWidth: 64, videoHeight: 48, _ct: 0,
    get currentTime() { return this._ct; },
    set currentTime(v) { this.seeking = true; this._ct = v; seeks.push(Number(v.toFixed(3))); },
    pause: function () {}, removeAttribute: function () {}, load: function () {}, addEventListener: function () {}
  };
  var noop = function () {};
  var ctxStub = {
    save: noop, restore: noop, globalAlpha: 1, translate: noop, rotate: noop,
    clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop, moveTo: noop,
    lineTo: noop, stroke: noop, fill: noop, arc: noop, fillText: noop, clip: noop, closePath: noop,
    drawImage: function (el) { draws.push(Number(el.currentTime.toFixed(3))); }
  };
  var canvasStub = { width: 160, height: 100, getContext: function () { return ctxStub; } };
  var stageEl = { tag: 'stage-actor' };
  var rends = new Map([['actor-1|k-stage', { el: stageEl }]]);

  var mod = new Function(
    'independentRenderers', 'releaseClipElement', 'document', 'clipElementFromHistory', 'clipHistoryKey',
    'clipSourceKey', 'clipSourceUri', 'clipElementMatchesSource', 'centrifugeRepaintThumbs',
    'actorStageBox', 'drawAudioGlyph', 'clipVideoDrawBox', 'clipAppliedFilter', 'drawMediaWithFx',
    'CENTRIFUGE_MATERIAL_KINDS', 'CF', 'CLOCK',
    [
      extractFn('independentStageClip'), extractFn('drawActorBody'), extractFn('centrifugeBestSampleTime'),
      extractFn('centrifugeDrawThumb'), extractFn('centrifugeReleasePreviewClips'),
      'return { centrifugeDrawThumb: centrifugeDrawThumb, centrifugeReleasePreviewClips: centrifugeReleasePreviewClips };'
    ].join('\n')
  )(
    rends, function (el) { released.push(el); }, { createElement: function (tg) { return tg === 'video' ? videoStub : {}; } },
    function () { return null; }, function () { return null; }, function (a) { return (a.ref && a.ref.id) || 'k'; },
    function (a) { return a.ref && a.ref.dataUri; }, function () { return true; }, noop,
    function (a, ts) { return { cx: 0.5, cy: 0.5, h: 0.5, opacity: 1, rot: 0, inner: ts }; }, noop,
    function () { return { dx: -32, dy: -24, dw: 64, dh: 48 }; }, function () { return 'none'; },
    function (ctx, el, x, y, w, h) { ctx.drawImage(el, x, y, w, h); },
    ['photo', 'drawing', 'sound', 'video'], {}, {}
  );

  var vVar = {
    recipe: 'collage', seed: 1,
    specs: [{ kind: 'video', name: 'vid', t0: 0, dur: 5, sourceIn: 3, loop: { on: true, innerDur: 2 }, x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, ref: { type: 'embedded-media', id: 'v-1', dataUri: 'data:video/webm;base64,AAAA' } }]
  };
  [1, 1.1, 1.2, 1.3, 1.4].forEach(function (ts) {
    videoStub.seeking = false;
    mod.centrifugeDrawThumb(canvasStub, vVar, ts, false);
  });
  assert.deepEqual(seeks, [4, 4.1, 4.2, 4.3, 4.4]);
  assert.deepEqual(draws, [4, 4.1, 4.2, 4.3, 4.4]);

  mod.centrifugeReleasePreviewClips();
  assert.equal(rends.has('actor-1|k-stage'), true);
  assert.equal(rends.size, 1);
  assert.equal(released.length, 1);
  assert.equal(released[0], videoStub);
});

test('Audio contract: Sound.stopKind cuts only tracked preview nodes while centrifugeStopPreview and stopAll stop session and groups', function () {
  var master = { gain: { value: 0.62, cancelScheduledValues: function () {} } };
  var gov = lib.createSoundGovernor({ getMaster: function () { return master; }, level: 0.62 });
  var previewStopped = 0, actorStopped = 0, groupStopped = 0;
  gov.registerGroup('preview-scheduler', function () { groupStopped++; });
  assert.equal(gov.track('cf-preview', { stop: function () { previewStopped++; } }), true);
  assert.equal(gov.track('actor', { stop: function () { actorStopped++; } }), true);

  var nKind = gov.stopKind('cf-preview');
  assert.equal(nKind, 1);
  assert.equal(previewStopped, 1);
  assert.equal(actorStopped, 0);
  assert.equal(groupStopped, 0);
  assert.equal(gov.isCut(), false);

  gov.stopAll();
  assert.equal(actorStopped, 1);
  assert.equal(groupStopped, 1);
  assert.equal(gov.isCut(), true);
  assert.equal(master.gain.value, 0);
});
