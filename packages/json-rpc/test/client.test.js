import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonRpcClient } from '../src/client.js';

class FakeSocket extends EventTarget {
  readyState = 1;
  sent = [];
  send(value) { this.sent.push(JSON.parse(value)); }
  reply(value) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) })); }
}

test('correlates out-of-order responses and emits notifications', async () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  const a = client.request('a'); const b = client.request('b');
  assert.deepEqual(socket.sent.map((m) => m.method), ['a', 'b']);
  const events = []; client.subscribe((event) => events.push(event));
  socket.reply({ id: 2, result: 'second' }); socket.reply({ method: 'item/agentMessage/delta', params: { delta: 'x' } }); socket.reply({ id: 1, result: 'first' });
  assert.deepEqual(await Promise.all([a, b]), ['first', 'second']);
  assert.equal(events[0].method, 'item/agentMessage/delta');
});

test('rejects pending work when disconnected and times out', async () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket, { timeoutMs: 10 });
  await assert.rejects(client.request('slow'), /timed out/);
  const pending = client.request('disconnect'); socket.dispatchEvent(new Event('close'));
  await assert.rejects(pending, /closed/);
});

test('routes JSON-RPC server requests separately and accepts an explicit response', () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  const notifications = []; const requests = [];
  client.subscribe((event) => notifications.push(event));
  client.subscribeServerRequests((request) => requests.push(request));
  socket.reply({ id: 'server-request-1', method: 'host/request', params: { request: 'fixture' } });
  assert.equal(notifications.length, 0);
  assert.equal(requests[0].id, 'server-request-1');
  assert.equal(client.respondToServerRequest('server-request-1', { accepted: true }), true);
  assert.deepEqual(socket.sent.at(-1), { id: 'server-request-1', result: { accepted: true } });
  assert.equal(client.respondToServerRequest('server-request-1', {}), false);
});

test('allows an explicit fail-closed rejection of a server request', () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  client.subscribeServerRequests((request) => client.rejectServerRequest(request.id, -32001, 'User declined request'));
  socket.reply({ id: 26, method: 'host/approval-fixture', params: {} });
  assert.deepEqual(socket.sent, [{ id: 26, error: { code: -32001, message: 'User declined request' } }]);
});

test('rejects unsupported server requests by default', () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  const events = []; client.subscribe((event) => events.push(event));
  socket.reply({ id: 22, method: 'unknown/request', params: { secret: 'not logged' } });
  assert.deepEqual(socket.sent, [{ id: 22, error: { code: -32601, message: 'Client does not support server requests' } }]);
  assert.deepEqual(events, [{ method: 'jsonrpc/serverRequestRejected', params: { id: 22, method: 'unknown/request', reason: 'unsupported' } }]);
  assert.equal(JSON.stringify(events).includes('secret'), false);
});

test('automatically rejects unanswered server requests after the approval timeout', async () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket, { serverRequestTimeoutMs: 5 });
  client.subscribeServerRequests(() => {});
  socket.reply({ id: 23, method: 'host/approval-fixture', params: {} });
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.deepEqual(socket.sent, [{ id: 23, error: { code: -32000, message: 'Server request timed out without approval' } }]);
});

test('clears pending server requests when the connection closes', () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  client.subscribeServerRequests(() => {});
  socket.reply({ id: 24, method: 'host/request', params: {} });
  socket.dispatchEvent(new Event('close'));
  assert.equal(client.respondToServerRequest(24, {}), false);
  assert.deepEqual(socket.sent, []);
});

test('rejects a server request if its handler throws', () => {
  const socket = new FakeSocket(); const client = new JsonRpcClient(socket);
  client.subscribeServerRequests(() => { throw new Error('private detail'); });
  socket.reply({ id: 25, method: 'host/request', params: { private: 'data' } });
  assert.deepEqual(socket.sent, [{ id: 25, error: { code: -32603, message: 'Client failed to handle server request' } }]);
});
