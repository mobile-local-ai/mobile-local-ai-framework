import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { observeWebSocketHandshake } from '../src/websocket-observer.js';

test('observes only safe WebSocket request metadata for the target loopback endpoint', async (t) => {
  const server = createServer();
  let upgradedSocket;
  server.on('upgrade', (request, socket) => {
    upgradedSocket = socket;
    const key = request.headers['sec-websocket-key'];
    const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let client;
  t.after(() => {
    client?.close();
    upgradedSocket?.destroy();
    server.close();
  });

  const port = server.address().port;
  const observer = observeWebSocketHandshake('127.0.0.1', port);
  client = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise((resolve, reject) => {
    client.addEventListener('open', resolve, { once: true });
    client.addEventListener('error', () => reject(new Error('mock WebSocket handshake failed')), { once: true });
  });

  assert.deepEqual(observer.snapshot(), {
    clientRequest: 'observed',
    originHeader: 'absent',
    compressionRequested: 'permessage-deflate',
    responseStatus: 'unknown',
    responseCompression: 'unknown',
    requestError: 'none',
    requestErrorCode: 'unknown',
    requestErrorMessage: 'unknown',
  });
  observer.stop();
});
