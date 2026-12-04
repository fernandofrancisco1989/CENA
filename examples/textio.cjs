'use strict';
// Text IO helpers so tests and generators behave the same with LF and CRLF checkouts.
var fs = require('fs');

// Read a text file as UTF-8 with CRLF and lone CR normalised to LF.
function readText(p) {
  return fs.readFileSync(p, 'utf8').replace(/\r\n?/g, '\n');
}

// Write text with LF endings only, whatever the input contained.
function writeText(p, s) {
  fs.writeFileSync(p, String(s).replace(/\r\n?/g, '\n'));
}

module.exports = { readText: readText, writeText: writeText };
