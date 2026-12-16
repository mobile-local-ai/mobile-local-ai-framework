import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export function probeNativeWebSocket(host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    let client;
    let upgradedSocket;
    let originHeader = 'unknown';
    const server = createServer();
    const finish = (state) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      client?.close();
      upgradedSocket?.destroy();
      server.close();
      resolve({ state, originHeader });
    };
    const timer = setTimeout(() => finish('timeout'), timeoutMs);
    server.once('error', (error) => finish(error.code || 'server-error'));
    server.on('upgrade', (request, socket) => {
      upgradedSocket = socket;
      originHeader = request.headers.origin === undefined ? 'absent' : 'present';
      const key = request.headers['sec-websocket-key'];
      if (typeof key !== 'string') return finish('invalid-client-handshake');
      const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    });
    server.listen(0, host, () => {
      client = new WebSocket(`ws://${host}:${server.address().port}`);
      client.addEventListener('open', () => finish('open'), { once: true });
      client.addEventListener('error', (event) => finish(`error:${event.error?.name || 'unknown'}`), { once: true });
    });
  });
}
