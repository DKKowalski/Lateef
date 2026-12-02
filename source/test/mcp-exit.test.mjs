import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// A client that finishes closes the server's input; the server must then end its session and exit promptly,
// or the client waits on it (one benchmark run waited 31 minutes).
test('the MCP server exits soon after its client closes its input, even with an open session', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lateef-exit-')), env = { ...process.env, LATEEF_STATE_DIR: dir };
  // A free port of its own, so the test never meets a companion that is already running.
  const port = await new Promise(done => { const probe = createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); }); });
  await writeFile(join(dir, 'state.json'), JSON.stringify({ instanceId: randomBytes(32).toString('hex'), adminToken: randomBytes(32).toString('hex'), port, pairs: [] }), { mode: 0o600 });
  const child = spawn(process.execPath, [resolve('bin/lateef.mjs'), 'mcp'], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  const send = message => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  let buffer = ''; const replies = new Map();
  child.stdout.on('data', chunk => { buffer += chunk; let at; while ((at = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, at); buffer = buffer.slice(at + 1); try { const reply = JSON.parse(line); if (reply.id) replies.set(reply.id, reply); } catch {} } });
  const answer = async id => { for (let i = 0; i < 200 && !replies.has(id); i++) await new Promise(r => setTimeout(r, 50)); return replies.get(id); };
  try {
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'exit-test', version: '1' } } });
    assert.ok(await answer(1), 'initialized');
    send({ method: 'notifications/initialized' });
    send({ id: 2, method: 'tools/call', params: { name: 'browser_tabs', arguments: { action: 'list' } } }); // opens a session (no browser is paired)
    assert.ok(await answer(2), 'tool answered');
    const exited = new Promise(resolve => child.once('exit', () => resolve(true)));
    const started = Date.now(); child.stdin.end();
    assert.equal(await Promise.race([exited, new Promise(resolve => setTimeout(() => resolve(false), 8000))]), true, 'exited within 8 s');
    assert.ok(Date.now() - started < 8000);
  } finally {
    child.kill('SIGKILL');
    try { execFileSync(process.execPath, [resolve('bin/lateef.mjs'), 'stop'], { env, stdio: 'ignore' }); } catch {}
    await rm(dir, { recursive: true, force: true });
  }
});
