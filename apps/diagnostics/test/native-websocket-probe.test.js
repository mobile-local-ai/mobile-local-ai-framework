import test from 'node:test';
import assert from 'node:assert/strict';
import { probeNativeWebSocket } from '../src/native-websocket-probe.js';

test('native WebSocket client can connect to a local RFC 6455 test server', async () => {
  assert.deepEqual(await probeNativeWebSocket('127.0.0.1', 1000), {
    state: 'open',
    originHeader: 'absent',
    requestErrorCode: 'none',
    requestErrorMessage: 'none',
  });
});
