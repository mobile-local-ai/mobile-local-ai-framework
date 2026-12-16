import { channel } from 'node:diagnostics_channel';

const requestCreated = channel('undici:request:create');
const headersSent = channel('undici:client:sendHeaders');
const responseHeaders = channel('undici:request:headers');
const requestFailed = channel('undici:request:error');

export function observeWebSocketHandshake(host, port) {
  const state = {
    clientRequest: 'not-observed',
    originHeader: 'unknown',
    compressionRequested: 'unknown',
    responseStatus: 'unknown',
    responseCompression: 'unknown',
    requestError: 'none',
    requestErrorCode: 'unknown',
    requestErrorMessage: 'unknown',
  };
  let targetRequest;
  const origin = `http://${host}:${port}`;
  const onCreate = ({ request }) => {
    if (String(request.origin) !== origin || request.path !== '/') return;
    targetRequest = request;
    state.clientRequest = 'observed';
  };
  const onSendHeaders = ({ request, headers }) => {
    if (request !== targetRequest) return;
    const raw = String(headers);
    state.originHeader = /^origin\s*:/im.test(raw) ? 'present' : 'absent';
    state.compressionRequested = /^sec-websocket-extensions:\s*.*permessage-deflate/im.test(raw) ? 'permessage-deflate' : 'none';
  };
  const onResponse = ({ request, response }) => {
    if (request !== targetRequest) return;
    state.responseStatus = Number.isInteger(response.statusCode) ? response.statusCode : 'unknown';
    const headers = response.headers;
    let extension;
    if (Array.isArray(headers)) {
      for (let index = 0; index < headers.length - 1; index += 2) {
        if (Buffer.from(headers[index]).toString('latin1').toLowerCase() === 'sec-websocket-extensions') {
          extension = Buffer.from(headers[index + 1]).toString('latin1').toLowerCase();
          break;
        }
      }
    } else if (headers && typeof headers === 'object') {
      extension = String(headers['sec-websocket-extensions'] || '').toLowerCase();
    }
    state.responseCompression = !extension ? 'none' : (extension.includes('permessage-deflate') ? 'permessage-deflate' : 'other');
  };
  const onError = ({ request, error }) => {
    if (request !== targetRequest) return;
    state.requestError = typeof error?.name === 'string' ? error.name.slice(0, 80) : 'unknown';
    state.requestErrorCode = typeof error?.code === 'string' ? error.code.slice(0, 80) : 'none';
    state.requestErrorMessage = typeof error?.message === 'string' ? error.message.slice(0, 160) : 'unavailable';
  };
  requestCreated.subscribe(onCreate);
  headersSent.subscribe(onSendHeaders);
  responseHeaders.subscribe(onResponse);
  requestFailed.subscribe(onError);
  return {
    snapshot: () => ({ ...state }),
    stop() {
      requestCreated.unsubscribe(onCreate);
      headersSent.unsubscribe(onSendHeaders);
      responseHeaders.unsubscribe(onResponse);
      requestFailed.unsubscribe(onError);
    },
  };
}
