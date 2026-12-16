const COMMAND_APPROVAL = 'item/commandExecution/requestApproval';
const FILE_APPROVAL = 'item/fileChange/requestApproval';
const MAX_COMMAND_LENGTH = 8_192;
const MAX_CONTEXT_LENGTH = 2_048;

function boundedText(value, limit = MAX_CONTEXT_LENGTH) {
  if (typeof value !== 'string') return '';
  return value.length <= limit ? value : `${value.slice(0, limit)}… [truncated]`;
}

/** Return a browser-safe, bounded view of a supported request, or null. */
export function presentApprovalRequest(request) {
  if (!request || !(typeof request.id === 'string' || Number.isSafeInteger(request.id))) return null;
  if (request.method === COMMAND_APPROVAL) {
    const params = request.params;
    if (!params || typeof params !== 'object') return null;
    const command = typeof params.command === 'string' ? params.command : '';
    const cwd = typeof params.cwd === 'string' ? params.cwd : '';
    const kind = params.kind ?? 'command';
    const canAccept = kind === 'command'
      && command.length > 0 && command.length <= MAX_COMMAND_LENGTH
      && cwd.length > 0 && cwd.length <= MAX_CONTEXT_LENGTH;
    return {
      id: request.id,
      type: 'command',
      kind: boundedText(kind, 80),
      command: boundedText(command, MAX_COMMAND_LENGTH),
      cwd: boundedText(cwd),
      reason: boundedText(params.reason),
      networkContext: params.networkApprovalContext && typeof params.networkApprovalContext === 'object'
        ? boundedText(`${params.networkApprovalContext.protocol || ''} ${params.networkApprovalContext.host || ''}`)
        : '',
      canAccept,
    };
  }
  if (request.method === FILE_APPROVAL) {
    const params = request.params;
    if (!params || typeof params !== 'object') return null;
    return {
      id: request.id,
      type: 'fileChange',
      reason: boundedText(params.reason),
      grantRoot: boundedText(params.grantRoot),
      canAccept: false,
    };
  }
  return null;
}

/** Build only one-request decisions. Session grants and policy amendments are intentionally absent. */
export function approvalResponse(request, decision) {
  if (!request || !['accept', 'decline', 'cancel'].includes(decision)) return null;
  if (request.method === COMMAND_APPROVAL) {
    const view = presentApprovalRequest(request);
    if (!view || (decision === 'accept' && !view.canAccept)) return null;
    return { decision };
  }
  if (request.method === FILE_APPROVAL && decision !== 'accept') return { decision };
  return null;
}
