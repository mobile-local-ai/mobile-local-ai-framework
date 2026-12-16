import test from 'node:test';
import assert from 'node:assert/strict';
import { approvalResponse, presentApprovalRequest } from '../src/approval-policy.js';

test('presents a bounded command request and permits only one-shot decisions', () => {
  const request = {
    id: 'req-1', method: 'item/commandExecution/requestApproval',
    params: { kind: 'command', command: 'echo safe', cwd: '/workspace', reason: 'Requested by user', networkApprovalContext: { protocol: 'https', host: 'example.test' } },
  };
  assert.deepEqual(presentApprovalRequest(request), {
    id: 'req-1', type: 'command', kind: 'command', command: 'echo safe', cwd: '/workspace', reason: 'Requested by user', networkContext: 'https example.test', canAccept: true,
  });
  assert.deepEqual(approvalResponse(request, 'accept'), { decision: 'accept' });
  assert.deepEqual(approvalResponse(request, 'decline'), { decision: 'decline' });
  assert.equal(approvalResponse(request, 'acceptForSession'), null);
  assert.deepEqual(approvalResponse(request, 'cancel'), { decision: 'cancel' });
});

test('never presents writeStdin or incomplete command requests as acceptable', () => {
  const stdin = { id: 2, method: 'item/commandExecution/requestApproval', params: { kind: 'writeStdin', command: 'secret input', cwd: '/workspace' } };
  const incomplete = { id: 3, method: 'item/commandExecution/requestApproval', params: { command: 'echo unsafe' } };
  assert.equal(presentApprovalRequest(stdin).canAccept, false);
  assert.equal(approvalResponse(stdin, 'accept'), null);
  assert.equal(presentApprovalRequest(incomplete).canAccept, false);
  assert.deepEqual(approvalResponse(incomplete, 'decline'), { decision: 'decline' });
});

test('file-change requests can only be declined because target paths are absent', () => {
  const request = { id: 4, method: 'item/fileChange/requestApproval', params: { reason: 'Write access requested', grantRoot: '/workspace' } };
  assert.equal(presentApprovalRequest(request).canAccept, false);
  assert.equal(approvalResponse(request, 'accept'), null);
  assert.deepEqual(approvalResponse(request, 'decline'), { decision: 'decline' });
});

test('unknown methods and malformed approval ids fail closed', () => {
  assert.equal(presentApprovalRequest({ id: 1, method: 'item/permissions/requestApproval', params: {} }), null);
  assert.equal(approvalResponse({ id: 1, method: 'item/tool/call', params: {} }, 'accept'), null);
  assert.equal(presentApprovalRequest({ id: {}, method: 'item/fileChange/requestApproval', params: {} }), null);
});

test('oversized commands are truncated for display and cannot be accepted', () => {
  const request = { id: 5, method: 'item/commandExecution/requestApproval', params: { command: 'x'.repeat(9000), cwd: '/workspace' } };
  const view = presentApprovalRequest(request);
  assert.equal(view.canAccept, false);
  assert.match(view.command, /truncated/);
  assert.equal(approvalResponse(request, 'accept'), null);
});
