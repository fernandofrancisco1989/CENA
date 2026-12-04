'use strict';
/**
 * stage-inspector-mcp.cjs - dependency-free MCP server (newline-delimited JSON-RPC 2.0 over stdio).
 * Read-only: it never writes files and only reads the single path a caller passes to a tool.
 *
 * Tools: stage_validate, stage_relations, stage_counterproof.
 * Run: node tools/stage-inspector-mcp.cjs
 */
var inspector = require('./stage-inspector.cjs');

var PROTOCOL = '2024-11-05';
var DOC_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string', description: 'Path of a Stage project .json file to read (read-only).' },
    document: { type: 'object', description: 'A Stage project document passed inline instead of a path.' }
  }
};
var TOOLS = [
  { name: 'stage_validate', description: 'Validate a Stage project with the app\'s own validateProject and return {valid, errors, summary}. Read-only.', inputSchema: DOC_SCHEMA },
  { name: 'stage_relations', description: 'Report temporal relations (take overlaps, notes or Seam performances past the end, shot starts) and integrity warnings. Read-only.', inputSchema: DOC_SCHEMA },
  { name: 'stage_counterproof', description: 'Break a synthetic valid project in a fixed list of ways and show that each break is detected. Uses no input files.', inputSchema: { type: 'object', properties: {} } }
];

function loadDoc(args) {
  args = args || {};
  if (args.document !== undefined) return args.document;
  if (typeof args.path === 'string') return inspector.readDocument(args.path);
  throw new Error('Pass "path" or "document".');
}

function callTool(name, args) {
  if (name === 'stage_validate') {
    var r = inspector.inspect(loadDoc(args));
    return { valid: r.valid, errors: r.errors, summary: r.summary };
  }
  if (name === 'stage_relations') {
    var q = inspector.inspect(loadDoc(args));
    return { valid: q.valid, relations: q.relations, warnings: q.warnings };
  }
  if (name === 'stage_counterproof') return inspector.counterproof();
  return undefined;
}

function reply(id, result) { return { jsonrpc: '2.0', id: id, result: result }; }
function fail(id, code, message) { return { jsonrpc: '2.0', id: id, error: { code: code, message: message } }; }

/** handle(msg) -> response object, or null for notifications. */
function handle(msg) {
  if (typeof msg !== 'object' || msg === null || Array.isArray(msg) || typeof msg.method !== 'string') {
    return fail(msg && msg.id !== undefined ? msg.id : null, -32600, 'Invalid Request');
  }
  var isNote = msg.id === undefined || msg.id === null;
  if (isNote) return null;
  switch (msg.method) {
    case 'initialize':
      return reply(msg.id, { protocolVersion: PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'stage-inspector', version: '1.0.0' } });
    case 'ping':
      return reply(msg.id, {});
    case 'tools/list':
      return reply(msg.id, { tools: TOOLS });
    case 'tools/call': {
      var p = msg.params || {};
      if (!TOOLS.some(function (t) { return t.name === p.name; })) return fail(msg.id, -32602, 'Unknown tool: ' + p.name);
      try {
        var out = callTool(p.name, p.arguments);
        return reply(msg.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], isError: false });
      } catch (e) {
        return reply(msg.id, { content: [{ type: 'text', text: String(e && e.message || e) }], isError: true });
      }
    }
    default:
      return fail(msg.id, -32601, 'Method not found: ' + msg.method);
  }
}

function serve() {
  var buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', function (chunk) {
    buf += chunk;
    var nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      var line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      var res;
      try { res = handle(JSON.parse(line)); } catch (e) { res = fail(null, -32700, 'Parse error'); }
      if (res) process.stdout.write(JSON.stringify(res) + '\n');
    }
  });
}

module.exports = { handle: handle, TOOLS: TOOLS };
if (require.main === module) serve();
