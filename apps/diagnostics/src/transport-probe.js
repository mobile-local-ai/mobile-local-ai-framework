import { createConnection } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';

export function probeTcpPort(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result, socket) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(result);
    };
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => finish('timeout', socket), timeoutMs);
    socket.once('connect', () => finish('open', socket));
    socket.once('error', (error) => finish(error.code || 'error', socket));
  });
}

// Send a minimal RFC 6455 upgrade without an Origin header. App Server's
// loopback listener rejects browser Origins, so this distinguishes a server
// policy rejection from a Node WebSocket client handshake incompatibility.
export function probeWebSocketUpgrade(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    let response = '';
    const key = randomBytes(16).toString('base64');
    const expectedAccept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    const socket = createConnection({ host, port });
    const finish = (state, compression = 'unknown') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({ state, compression });
    };
    const timer = setTimeout(() => finish('timeout'), timeoutMs);
    socket.once('connect', () => socket.write([
      'GET / HTTP/1.1', `Host: ${host}:${port}`, 'Upgrade: websocket',
      'Connection: Upgrade', `Sec-WebSocket-Key: ${key}`,
      'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits',
      'Accept: */*', 'Cache-Control: no-cache', 'Pragma: no-cache', '', '',
    ].join('\r\n')));
    socket.on('data', (chunk) => {
      response += chunk.toString('latin1');
      if (response.length > 8192) return finish('response-too-large');
      const headerEnd = response.indexOf('\r\n\r\n');
      if (headerEnd < 0) return;
      const headers = response.slice(0, headerEnd).split('\r\n');
      const status = /^HTTP\/1\.[01] (\d{3})/.exec(headers[0])?.[1];
      if (status !== '101') return finish(status ? `http:${status}` : 'invalid-response');
      const accept = headers.find((line) => /^sec-websocket-accept:/i.test(line))?.split(':', 2)[1]?.trim();
      if (accept !== expectedAccept) return finish('invalid-upgrade');
      const extension = headers.find((line) => /^sec-websocket-extensions:/i.test(line))?.split(':').slice(1).join(':').trim().toLowerCase();
      finish('upgrade-accepted', !extension ? 'none' : (extension.includes('permessage-deflate') ? 'permessage-deflate' : 'other'));
    });
    socket.once('error', (error) => finish(error.code || 'error'));
  });
}
