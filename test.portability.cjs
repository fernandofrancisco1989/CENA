'use strict';
// Portability: the generators and the test inputs must behave the same when the
// working tree is checked out with CRLF line endings (Windows autocrlf).
// This is a Linux temp-copy simulation, not a run on real Windows.
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');
var cp = require('node:child_process');
var textio = require('./examples/textio.cjs');

var TEXT = /\.(html|md|json|cjs)$/;

function copyTree(from, to, crlf) {
  fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from, { withFileTypes: true }).forEach(function (e) {
    if (e.name === '.git') return;
    var s = path.join(from, e.name), t = path.join(to, e.name);
    if (e.isDirectory()) return copyTree(s, t, crlf);
    if (crlf && TEXT.test(e.name)) fs.writeFileSync(t, textio.readText(s).replace(/\n/g, '\r\n'));
    else fs.copyFileSync(s, t);
  });
}

test('textio.readText maps CRLF and lone CR to LF', function () {
  var p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'textio-')), 'a.txt');
  fs.writeFileSync(p, 'a\r\nb\rc\nd');
  assert.equal(textio.readText(p), 'a\nb\nc\nd');
  textio.writeText(p, 'x\r\ny');
  assert.equal(fs.readFileSync(p, 'utf8'), 'x\ny');
});

test('generators on a CRLF checkout produce the same LF files as on an LF checkout', function () {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crlf-gen-'));
  try {
    copyTree(__dirname, tmp, true);
    ['build_between.cjs', 'build_composition.cjs'].forEach(function (g) {
      cp.execFileSync(process.execPath, [path.join(tmp, 'examples', g)], { stdio: 'pipe' });
    });
    ['between.html', 'index.html',
      path.join('examples', 'dog-who-conducted-the-moon.stage.json'),
      path.join('examples', 'dog-who-conducted-the-moon.player.html')].forEach(function (f) {
      var got = fs.readFileSync(path.join(tmp, f), 'utf8');
      assert.ok(got.indexOf('\r') === -1, f + ' must be written with LF only');
      assert.equal(got, fs.readFileSync(path.join(__dirname, f), 'utf8'), f);
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the three main test files pass in a CRLF temp copy', function () {
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crlf-test-'));
  try {
    copyTree(__dirname, tmp, true);
    var r = cp.spawnSync(process.execPath,
      ['--test', 'test.cjs', 'test.counterproof.cjs', 'test.between.cjs'],
      { cwd: tmp, encoding: 'utf8' });
    assert.equal(r.status, 0, (r.stdout + r.stderr).slice(-2000));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
