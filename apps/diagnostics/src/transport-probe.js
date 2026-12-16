import { createConnection } from 'node:net';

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
