import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { probeTcpPort } from '../src/transport-probe.js';

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('reports a loopback TCP listener as open', async (t) => {
  const server = createServer((socket) => socket.end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  assert.equal(await probeTcpPort('127.0.0.1', server.address().port), 'open');
});

test('reports a closed loopback TCP port', async () => {
  assert.equal(await probeTcpPort('127.0.0.1', await freePort()), 'ECONNREFUSED');
});
