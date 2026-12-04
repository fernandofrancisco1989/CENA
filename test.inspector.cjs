'use strict';
/**
 * test.inspector.cjs - Stage Inspector (FEAT-006): validation, temporal relations, counterproofs,
 * read-only behaviour and the MCP stdio server. Required from test.cjs.
 * Harness tests only: no MCP client (Kiro or other) is involved.
 */
var path = require('node:path');
var fs = require('node:fs');
var os = require('node:os');
var crypto = require('node:crypto');
var cp = require('node:child_process');
var test = require('node:test');
var assert = require('node:assert/strict');
var textio = require('./examples/textio.cjs');
var inspector = require('./tools/stage-inspector.cjs');

var DOG = path.join(__dirname, 'examples', 'dog-who-conducted-the-moon.stage.json');
var CLI = path.join(__dirname, 'tools', 'stage-inspector.cjs');
var MCP = path.join(__dirname, 'tools', 'stage-inspector-mcp.cjs');

function sha(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function dog() { return JSON.parse(textio.readText(DOG)); }
function kinds(r) { return r.relations.map(function (x) { return x.kind; }); }
function codes(r) { return r.warnings.map(function (x) { return x.code; }); }
function tmpFile(obj) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-inspector-'));
  var f = path.join(dir, 'doc.json');
  fs.writeFileSync(f, JSON.stringify(obj));
  return f;
}

test('inspector: the Dog piece is valid with a summary and no findings', function () {
  var r = inspector.inspect(dog());
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, []);
  assert.equal(r.summary.shots, 6);
  assert.equal(r.summary.takes, 4);
  assert.equal(r.summary.totalDuration, 36);
  assert.deepEqual(r.relations, []);
  assert.deepEqual(r.warnings, []);
});

test('inspector: synthetic project is valid and clean, with notes, takes and a seam performance counted', function () {
  var r = inspector.inspect(inspector.syntheticProject());
  assert.equal(r.valid, true, r.errors.join('; '));
  assert.equal(r.summary.takes, 2);
  assert.equal(r.summary.notes, 2);
  assert.equal(r.summary.seamPerformances, 1);
  assert.deepEqual(r.relations.concat(r.warnings), []);
});

test('inspector: the validator is extracted from index.html, not copied', function () {
  var src = textio.readText(CLI);
  assert.equal(/function validateProject\(/.test(src), false);
  assert.ok(src.indexOf('SECTION 1') !== -1);
  assert.ok(src.indexOf("require('../examples/textio.cjs')") !== -1);
});

test('inspector counterproofs: every synthetic break is detected', function () {
  var res = inspector.counterproof();
  assert.equal(res.baseValid, true);
  assert.equal(res.baseClean, true);
  assert.ok(res.results.length >= 14);
  res.results.forEach(function (x) { assert.equal(x.detected, true, x.id + ' was not detected'); });
  assert.equal(res.allDetected, true);
});

test('inspector: each named counterexample is reported the way it should be', function () {
  var d = inspector.syntheticProject(); d.takes[0].t0 = 4; d.takes[0].t1 = 1;
  var r = inspector.inspect(d);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(function (e) { return /takes\[0\].*t0 <= t1/.test(e); }));

  d = inspector.syntheticProject(); d.takes[1].t0 = 3;
  r = inspector.inspect(d);
  assert.equal(r.valid, true, 'overlap is a relation, not a schema error: takes are non-destructive layers');
  assert.deepEqual(kinds(r), ['take-overlap']);
  assert.equal(r.relations[0].from, 3);
  assert.equal(r.relations[0].to, 4);

  d = inspector.syntheticProject(); d.notes[1].t = 99;
  assert.ok(kinds(inspector.inspect(d)).indexOf('note-beyond-total') !== -1);

  d = inspector.syntheticProject(); d.notes[1].t = 11.5; d.notes[1].dur = 2;
  assert.ok(kinds(inspector.inspect(d)).indexOf('note-tail-beyond-total') !== -1);

  d = inspector.syntheticProject(); d.seam.performances[0].touches[0].y = -0.5;
  r = inspector.inspect(d);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(function (e) { return /seam/i.test(e); }));

  d = inspector.syntheticProject(); d.keyframes.v1[0].ease = 'wobble';
  r = inspector.inspect(d);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(function (e) { return /ease/.test(e); }));

  d = inspector.syntheticProject(); d.takes[1].id = d.takes[0].id; d.notes.reverse();
  r = inspector.inspect(d);
  assert.ok(codes(r).indexOf('duplicate-take-id') !== -1);
  assert.ok(codes(r).indexOf('unsorted-notes') !== -1);
});

test('inspector: a document that is not an object is reported invalid without throwing', function () {
  [null, 5, 'x', [], undefined].forEach(function (v) {
    var r = inspector.inspect(v);
    assert.equal(r.valid, false);
    assert.ok(r.errors.length > 0);
  });
});

test('inspector: inspect never mutates its input', function () {
  var d = inspector.syntheticProject(); d.takes[1].t0 = 3; d.notes.reverse();
  var before = JSON.stringify(d);
  inspector.inspect(d);
  inspector.counterproof(d);
  assert.equal(JSON.stringify(d), before);
});

test('inspector CLI: Dog piece reports VALID with a summary and exit 0', function () {
  var out = cp.spawnSync(process.execPath, [CLI, DOG], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /^VALID /);
  assert.match(out.stdout, /6 shots, 4 takes/);
});

test('inspector CLI: invalid file exits 1, usage and unreadable input exit 2, --counterproof exits 0', function () {
  var d = inspector.syntheticProject(); d.takes[0].t0 = 9;
  var f = tmpFile(d);
  var bad = cp.spawnSync(process.execPath, [CLI, f], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /^INVALID /);
  assert.equal(cp.spawnSync(process.execPath, [CLI], { encoding: 'utf8' }).status, 2);
  assert.equal(cp.spawnSync(process.execPath, [CLI, path.join(os.tmpdir(), 'no-such-stage-file.json')], { encoding: 'utf8' }).status, 2);
  assert.equal(cp.spawnSync(process.execPath, [CLI, os.tmpdir()], { encoding: 'utf8' }).status, 2, 'a directory is not read');
  var proof = cp.spawnSync(process.execPath, [CLI, '--counterproof'], { encoding: 'utf8' });
  assert.equal(proof.status, 0, proof.stdout);
  assert.match(proof.stdout, /all counterproofs detected/);
  var js = cp.spawnSync(process.execPath, [CLI, '--json', DOG], { encoding: 'utf8' });
  assert.equal(JSON.parse(js.stdout).valid, true);
});

test('inspector is read-only: inputs keep their bytes and mtime, and nothing new appears beside them', function () {
  var f = tmpFile(inspector.syntheticProject());
  var dir = path.dirname(f);
  var files = [DOG, f];
  var before = files.map(function (p) { return { h: sha(p), m: fs.statSync(p).mtimeMs }; });
  var listing = fs.readdirSync(dir).join(',');
  files.forEach(function (p) { cp.spawnSync(process.execPath, [CLI, p], { encoding: 'utf8' }); });
  cp.spawnSync(process.execPath, [CLI, '--counterproof'], { encoding: 'utf8' });
  files.forEach(function (p, i) {
    assert.equal(sha(p), before[i].h);
    assert.equal(fs.statSync(p).mtimeMs, before[i].m);
  });
  assert.equal(fs.readdirSync(dir).join(','), listing);
  ['stage-inspector.cjs', 'stage-inspector-mcp.cjs'].forEach(function (n) {
    var src = textio.readText(path.join(__dirname, 'tools', n));
    assert.equal(/writeFile|appendFile|createWriteStream|unlink|rmSync|mkdirSync|renameSync|copyFile|child_process/.test(src), false, n + ' has no write or spawn calls');
  });
});

/* ───────── MCP over stdio ───────── */

function mcpSession(messages) {
  var input = messages.map(function (m) { return typeof m === 'string' ? m : JSON.stringify(m); }).join('\n') + '\n';
  var out = cp.spawnSync(process.execPath, [MCP], { input: input, encoding: 'utf8', timeout: 20000 });
  assert.equal(out.status, 0, out.stderr);
  return out.stdout.split('\n').filter(Boolean).map(function (l) { return JSON.parse(l); });
}
function textOf(res) { return JSON.parse(res.result.content[0].text); }

test('inspector MCP: initialize, tools/list and tools/call answer over stdio', function () {
  var bad = inspector.syntheticProject(); bad.takes[1].t0 = 3;
  var f = tmpFile(bad);
  var res = mcpSession([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'stage_validate', arguments: { path: DOG } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'stage_relations', arguments: { path: f } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'stage_counterproof', arguments: {} } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'stage_validate', arguments: { document: { version: 2 } } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'stage_validate', arguments: { path: path.join(os.tmpdir(), 'no-such-stage-file.json') } } },
    { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'nope' } },
    { jsonrpc: '2.0', id: 9, method: 'no/such' },
    'this is not json'
  ]);
  assert.equal(res.length, 10, 'the notification gets no response');
  var by = {}; res.forEach(function (r) { by[r.id === undefined ? 'null' : r.id] = r; });
  assert.equal(by[1].result.serverInfo.name, 'stage-inspector');
  assert.ok(by[1].result.capabilities.tools);
  assert.deepEqual(by[2].result.tools.map(function (t) { return t.name; }), ['stage_validate', 'stage_relations', 'stage_counterproof']);
  assert.equal(by[3].result.isError, false);
  assert.equal(textOf(by[3]).valid, true);
  assert.equal(textOf(by[3]).summary.takes, 4);
  assert.deepEqual(textOf(by[4]).relations.map(function (x) { return x.kind; }), ['take-overlap']);
  assert.equal(textOf(by[5]).allDetected, true);
  assert.equal(textOf(by[6]).valid, false);
  assert.equal(by[7].result.isError, true);
  assert.equal(by[8].error.code, -32602);
  assert.equal(by[9].error.code, -32601);
  assert.equal(by.null.error.code, -32700);
});

test('inspector MCP: tool calls leave the input file untouched', function () {
  var f = tmpFile(inspector.syntheticProject());
  var h = sha(f), m = fs.statSync(f).mtimeMs;
  mcpSession([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'stage_validate', arguments: { path: f } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'stage_relations', arguments: { path: f } } }
  ]);
  assert.equal(sha(f), h);
  assert.equal(fs.statSync(f).mtimeMs, m);
});
