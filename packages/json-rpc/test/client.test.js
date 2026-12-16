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
