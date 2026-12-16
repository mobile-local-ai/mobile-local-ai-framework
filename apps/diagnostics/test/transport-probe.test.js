import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { probeTcpPort, probeWebSocketUpgrade } from '../src/transport-probe.js';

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

test('probes a standards-compliant websocket upgrade without Origin', async (t) => {
  const server = createServer((socket) => {
    let request = '';
    socket.on('data', (chunk) => {
      request += chunk.toString();
      if (!request.includes('\r\n\r\n')) return;
      assert.doesNotMatch(request, /^Origin:/im);
      const key = /^Sec-WebSocket-Key: (.+)$/im.exec(request)[1].trim();
      const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
      socket.end(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  assert.deepEqual(await probeWebSocketUpgrade('127.0.0.1', server.address().port), { state: 'upgrade-accepted', compression: 'none' });
});

test('reports only the status of a rejected websocket upgrade', async (t) => {
  const server = createServer((socket) => socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  assert.deepEqual(await probeWebSocketUpgrade('127.0.0.1', server.address().port), { state: 'http:403', compression: 'unknown' });
});
