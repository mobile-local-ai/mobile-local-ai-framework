import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const { port } = server.address(); await new Promise((resolve) => server.close(resolve)); return port;
}

test('loopback UI rejects missing credentials and untrusted origins', async (t) => {
  const port = await freePort(); let appPort = await freePort(); while (appPort === port) appPort = await freePort();
  const child = spawn(process.execPath, ['src/server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), APP_SERVER_PORT: String(appPort), APP_SERVER_EXTERNAL: '1' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  t.after(() => child.kill());
  let output = '';
  child.stdout.setEncoding('utf8'); child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.setEncoding('utf8'); child.stderr.on('data', (chunk) => { output += chunk; });
  const origin = `http://127.0.0.1:${port}`;
  let response;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { response = await fetch(origin); break; } catch { await delay(100); }
  }
  assert.ok(response, `diagnostics server should start: ${output}`);
  const html = await response.text();
  assert.match(html, /Phase 0 diagnostics/);
  assert.match(html, /id="copyDiagnostics">Copy diagnostics/);
  assert.match(html, /id="copyFallback"[^>]*readonly/);
  const browserResponse = await fetch(`${origin}/app.js`);
  const browserScript = await browserResponse.text();
  assert.match(browserScript, /navigator\.clipboard\?\.writeText/);
  assert.match(browserScript, /Automatic copy unavailable/);
  assert.doesNotThrow(() => new Function(browserScript));
  let token;
  for (let attempt = 0; attempt < 40 && !token; attempt++) {
    token = /window\.phase0Token=("[^"]+")/.exec(html)?.[1];
    if (!token) await delay(50);
  }
  const secret = token && JSON.parse(token);
  const deniedNoOrigin = await fetch(`${origin}/api/events`);
  assert.equal(deniedNoOrigin.status, 403);
  const authenticatedOriginlessRead = await fetch(`${origin}/api/events`, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(authenticatedOriginlessRead.status, 200);
  const deniedApprovalsNoToken = await fetch(`${origin}/api/approvals`);
  assert.equal(deniedApprovalsNoToken.status, 403);
  const authenticatedApprovalsRead = await fetch(`${origin}/api/approvals`, { headers: { authorization: `Bearer ${secret}` } });
  assert.equal(authenticatedApprovalsRead.status, 200);
  assert.deepEqual(await authenticatedApprovalsRead.json(), []);
  const deniedApprovalsOrigin = await fetch(`${origin}/api/approvals`, { headers: { origin: 'http://evil.example', authorization: `Bearer ${secret}` } });
  assert.equal(deniedApprovalsOrigin.status, 403);
  const deniedOrigin = await fetch(`${origin}/api/events`, { headers: { origin: 'http://evil.example', authorization: `Bearer ${secret}` } });
  assert.equal(deniedOrigin.status, 403);
  const rejectedQuery = await fetch(`${origin}/api/events?credential=mock-private-query`, { headers: { origin: 'http://evil.example' } });
  assert.equal(rejectedQuery.status, 403);
  const deniedToken = await fetch(`${origin}/api/events`, { headers: { origin, authorization: 'Bearer wrong' } });
  assert.equal(deniedToken.status, 403);
  const deniedOriginlessMutation = await fetch(`${origin}/api/action`, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'start', text: 'Must be rejected' }) });
  assert.equal(deniedOriginlessMutation.status, 403);
  const deniedOriginlessApproval = await fetch(`${origin}/api/approval`, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, decision: 'accept' }) });
  assert.equal(deniedOriginlessApproval.status, 403);
  assert.equal(output.includes('mock-private-query'), false, 'request query values must not be logged');
  assert.doesNotMatch(output, /phase0Token|Bearer [A-Za-z0-9_-]+/);
});
