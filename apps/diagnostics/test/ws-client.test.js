import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import WebSocket, { WebSocketServer } from 'ws';
import { JsonRpcClient } from '@mobile-local-ai/json-rpc';

test('ws client completes local WebSocket JSON-RPC request without Undici', async (t) => {
  const httpServer = createServer();
  const wsServer = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  httpServer.on('upgrade', (request, socket, head) => {
    wsServer.handleUpgrade(request, socket, head, (serverSocket) => {
      serverSocket.on('message', (raw) => {
        const requestMessage = JSON.parse(raw.toString());
        serverSocket.send(JSON.stringify({ id: requestMessage.id, result: { initialized: true } }));
      });
    });
  });
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const client = new WebSocket(`ws://127.0.0.1:${httpServer.address().port}`, { perMessageDeflate: false });
  const rpc = new JsonRpcClient(client);
  t.after(() => {
    client.terminate();
    wsServer.close();
    httpServer.close();
  });
  await new Promise((resolve, reject) => {
    client.addEventListener('open', resolve, { once: true });
    client.addEventListener('error', (event) => reject(event.error || new Error('WebSocket connection failed')), { once: true });
  });
  assert.deepEqual(await rpc.request('initialize', {}), { initialized: true });
  client.close();
});
