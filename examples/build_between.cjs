'use strict';
/**
 * build_between.cjs - writes between.html (repo root).
 * Extracts the pure engine functions it needs by name from index.html (the app
 * keeps them inside an IIFE) and embeds them verbatim between the
 * BETWEEN_ENGINE_BEGIN / BETWEEN_ENGINE_END markers of examples/between.template.html.
 * The Seam drawing (SEAM_DRAW_BEGIN / SEAM_DRAW_END, index.html SECTION 13d) is copied the same way.
 * The Seam engine is copied whole from the SEAM_ENGINE_BEGIN / SEAM_ENGINE_END block of index.html SECTION 1.
 * Run: node examples/build_between.cjs   (output is reproducible)
 */
var fs = require('node:fs');
var path = require('node:path');
var textio = require('./textio.cjs');
var readText = textio.readText;
var writeText = textio.writeText;

var root = path.join(__dirname, '..');
var index = readText(path.join(root, 'index.html'));
var template = readText(path.join(__dirname, 'between.template.html'));

/* Order matters: SCALE_INTERVALS is a dependency of isScaleName and scaleNotes. */
var NAMES = ['SCALE_INTERVALS', 'isScaleName', 'scaleNotes', 'quantizeToScale', 'midiToHz', 'euclidean', 'easeValue'];

function extract(name) {
  var isVar = name === 'SCALE_INTERVALS';
  var head = isVar ? 'var ' + name + ' = {' : 'function ' + name + '(';
  var start = index.indexOf('\n' + head);
  if (start === -1) throw new Error('engine symbol not found in index.html: ' + name);
  start += 1;
  var end = index.indexOf(isVar ? '\n};\n' : '\n}\n', start);
  if (end === -1) throw new Error('could not find the end of ' + name);
  end += isVar ? 4 : 3;
  /* Keep the doc comment directly above a function, if there is one. */
  var before = index.slice(0, start);
  if (before.endsWith('*/\n')) {
    var c = before.lastIndexOf('/**');
    if (c !== -1 && before.slice(c).indexOf('\n\n') === -1) start = c;
  }
  return index.slice(start, end).replace(/\s+$/, '');
}

var engine = NAMES.map(extract).join('\n\n');

/* The Seam engine itself lives in index.html SECTION 1 between SEAM_ENGINE_BEGIN and SEAM_ENGINE_END. */
var SEAM_BEGIN = '/* SEAM_ENGINE_BEGIN */\n', SEAM_END = '\n/* SEAM_ENGINE_END */';
var sb = index.indexOf(SEAM_BEGIN), se = index.indexOf(SEAM_END);
if (sb === -1 || se <= sb) throw new Error('SEAM_ENGINE markers missing in index.html');
var seamEngine = index.slice(sb + SEAM_BEGIN.length, se);
var DRAW_BEGIN = '/* SEAM_DRAW_BEGIN */\n', DRAW_END = '\n/* SEAM_DRAW_END */';
var db = index.indexOf(DRAW_BEGIN), de = index.indexOf(DRAW_END);
if (db === -1 || de <= db) throw new Error('SEAM_DRAW markers missing in index.html');
var seamDraw = index.slice(db, de + DRAW_END.length);
var DRAW_PLACEHOLDER = '/*SEAM_DRAW_PLACEHOLDER*/';
if (template.indexOf(DRAW_PLACEHOLDER) === -1) throw new Error('draw placeholder missing in template');
var SEAM_PLACEHOLDER = '/*SEAM_ENGINE_PLACEHOLDER*/';
if (template.indexOf(SEAM_PLACEHOLDER) === -1) throw new Error('seam placeholder missing in template');
var PLACEHOLDER = '/*BETWEEN_ENGINE_PLACEHOLDER*/';
if (template.indexOf(PLACEHOLDER) === -1) throw new Error('placeholder missing in template');
var out = template.replace(PLACEHOLDER, function () { return engine; })
  .replace(SEAM_PLACEHOLDER, function () { return seamEngine; })
  .replace(DRAW_PLACEHOLDER, function () { return seamDraw; });
writeText(path.join(root, 'between.html'), out);
console.log('wrote between.html (' + out.length + ' bytes, ' + NAMES.length + ' engine symbols + the Seam engine block)');
