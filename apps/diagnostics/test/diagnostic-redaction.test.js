import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDiagnosticEvent } from '../src/diagnostic-redaction.js';

test('redacts account and device identifiers while preserving useful connection status', () => {
  const event = sanitizeDiagnosticEvent({
    method: 'remoteControl/status/changed',
    params: { status: 'disabled', serverName: 'localhost', installationId: 'private-installation', environmentId: 'private-environment' },
  });
  assert.equal(event.params.status, 'disabled');
  assert.equal(event.params.serverName, 'localhost');
  assert.equal(event.params.installationId, '[redacted]');
  assert.equal(event.params.environmentId, '[redacted]');
  assert.equal(JSON.stringify(event).includes('private-installation'), false);
});

test('redacts authentication mode, plan, credential and URL fields recursively', () => {
  const event = sanitizeDiagnosticEvent({ method: 'account/updated', params: {
    authMode: 'chatgpt', planType: 'private-plan', nested: { bearerToken: 'private-token', authorizationUrl: 'https://example.test/private' },
  } });
  const encoded = JSON.stringify(event);
  for (const secret of ['chatgpt', 'private-plan', 'private-token', 'https://example.test/private']) assert.equal(encoded.includes(secret), false);
  assert.equal(event.params.authMode, '[redacted]');
  assert.equal(event.params.nested.bearerToken, '[redacted]');
});

test('bounds object recursion and handles malformed events', () => {
  let value = 'end';
  for (let depth = 0; depth < 12; depth++) value = { value };
  assert.match(JSON.stringify(sanitizeDiagnosticEvent({ method: 'test/event', params: value })), /depth limit/);
  assert.deepEqual(sanitizeDiagnosticEvent(null), { method: 'bridge/invalidDiagnosticEvent', params: {} });
});
