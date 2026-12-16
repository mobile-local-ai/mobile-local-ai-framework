import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocketServer } from 'ws';

async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const { port } = server.address(); await new Promise((resolve) => server.close(resolve)); return port;
}

function nextMessage(socket, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', onMessage); reject(new Error('Timed out waiting for mock App Server message')); }, timeoutMs);
    function onMessage(data) {
      const message = JSON.parse(data.toString());
      if (!predicate(message)) return;
      clearTimeout(timer); socket.off('message', onMessage); resolve(message);
    }
    socket.on('message', onMessage);
  });
}

test('approval UI returns schema-shaped one-shot decisions and rejects unsupported methods', async (t) => {
  const uiPort = await freePort(); let appPort = await freePort(); while (appPort === uiPort) appPort = await freePort();
  const appServer = new WebSocketServer({ host: '127.0.0.1', port: appPort });
  await once(appServer, 'listening');
  const appClientRequest = new Promise((resolve) => appServer.on('connection', (candidate) => {
    candidate.on('message', function onFirstMessage(data) {
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (message.method !== 'initialize') return;
      candidate.off('message', onFirstMessage);
      resolve({ socket: candidate, message });
    });
  }));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(uiPort), APP_SERVER_PORT: String(appPort), APP_SERVER_EXTERNAL: '1' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  t.after(async () => {
    child.kill();
    await new Promise((resolve) => appServer.close(resolve));
  });

  const origin = `http://127.0.0.1:${uiPort}`;
  let page;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { page = await fetch(origin); break; } catch { await delay(100); }
  }
  assert.ok(page, 'diagnostics UI should start');
  const html = await page.text();
  const tokenLiteral = /window\.phase0Token=("[^"\\]*(?:\\.[^"\\]*)*")/.exec(html)?.[1];
  assert.ok(tokenLiteral, 'browser session credential should be present only in the private page response');
  const token = JSON.parse(tokenLiteral);
  const api = async (path, options = {}) => fetch(`${origin}${path}`, {
    ...options,
    headers: { authorization: `Bearer ${token}`, origin, 'content-type': 'application/json', ...(options.headers || {}) },
  });

  const { socket, message: initialize } = await appClientRequest;
  socket.send(JSON.stringify({ id: initialize.id, result: { serverInfo: { name: 'mock', version: '0' } } }));
  const modelList = await nextMessage(socket, (message) => message.method === 'model/list');
  socket.send(JSON.stringify({ id: modelList.id, result: { data: [] } }));
  socket.send(JSON.stringify({ method: 'remoteControl/status/changed', params: { status: 'disabled', installationId: 'mock-private-installation', environmentId: 'mock-private-environment' } }));
  socket.send(JSON.stringify({ method: 'account/updated', params: { authMode: 'mock-private-auth', planType: 'mock-private-plan' } }));

  socket.send(JSON.stringify({ id: 'cmd-1', method: 'item/commandExecution/requestApproval', params: { kind: 'command', command: 'echo approval fixture', cwd: '/workspace', reason: 'Mock test' } }));
  let approvals = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    approvals = await (await api('/api/approvals')).json();
    if (approvals.length) break;
    await delay(50);
  }
  assert.equal(approvals[0].canAccept, true);
  assert.equal(approvals[0].command, 'echo approval fixture');
  const eventRows = await (await api('/api/events')).json();
  assert.equal(JSON.stringify(eventRows).includes('echo approval fixture'), false, 'approval payload must not enter the diagnostic log');
  const serializedEvents = JSON.stringify(eventRows);
  for (const value of ['mock-private-installation', 'mock-private-environment', 'mock-private-auth', 'mock-private-plan']) {
    assert.equal(serializedEvents.includes(value), false, `diagnostic log must redact ${value}`);
  }
  const acceptedResponse = nextMessage(socket, (message) => message.id === 'cmd-1');
  assert.equal((await api('/api/approval', { method: 'POST', body: JSON.stringify({ id: 'cmd-1', decision: 'accept' }) })).status, 200);
  assert.deepEqual((await acceptedResponse).result, { decision: 'accept' });

  socket.send(JSON.stringify({ id: 'file-1', method: 'item/fileChange/requestApproval', params: { reason: 'Mock file change', grantRoot: '/workspace' } }));
  for (let attempt = 0; attempt < 50; attempt++) {
    approvals = await (await api('/api/approvals')).json();
    if (approvals.length) break;
    await delay(50);
  }
  assert.equal(approvals[0].canAccept, false);
  const refusedFileApproval = await api('/api/approval', { method: 'POST', body: JSON.stringify({ id: 'file-1', decision: 'accept' }) });
  assert.equal(refusedFileApproval.status, 400);
  const declinedResponse = nextMessage(socket, (message) => message.id === 'file-1');
  assert.equal((await api('/api/approval', { method: 'POST', body: JSON.stringify({ id: 'file-1', decision: 'decline' }) })).status, 200);
  assert.deepEqual((await declinedResponse).result, { decision: 'decline' });

  const unsupportedResponse = nextMessage(socket, (message) => message.id === 'permissions-1');
  socket.send(JSON.stringify({ id: 'permissions-1', method: 'item/permissions/requestApproval', params: {} }));
  assert.equal((await unsupportedResponse).error.code, -32601);
});
