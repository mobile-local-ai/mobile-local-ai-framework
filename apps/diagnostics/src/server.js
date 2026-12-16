import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
// The a-Shell Node runtime lacks WebAssembly required by its built-in Undici WebSocket.
import WebSocket from 'ws';
import { JsonRpcClient } from '@mobile-local-ai/json-rpc';
import { approvalResponse, presentApprovalRequest } from './approval-policy.js';
import { sanitizeDiagnosticEvent } from './diagnostic-redaction.js';
import { startAppServerAfterBrowser } from './runtime-launch.js';
import { probeTcpPort, probeWebSocketUpgrade } from './transport-probe.js';
import { probeNativeWebSocket } from './native-websocket-probe.js';

const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const appServerPort = Number(process.env.APP_SERVER_PORT || 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(appServerPort) || appServerPort < 1 || appServerPort > 65535) throw new Error('PORT values must be valid TCP ports');
const token = randomBytes(32).toString('base64url');
const events = [];
const pendingApprovals = new Map();
let nextEvent = 1;
let socket;
let client;
let threadId;
let turnId;
let availableModel;
let shuttingDown = false;
let appServerState = 'not-started';
let upgradeProbeState = 'not-probed';
let upgradeCompressionState = 'unknown';
let localWebSocketProbe;
let connectionStarting = false;

const appServerExternal = process.env.APP_SERVER_EXTERNAL === '1';
const openInternalBrowser = process.env.APP_SERVER_OPEN_INTERNAL_BROWSER === '1';
let appServer;
function startAppServer() {
  if (appServerExternal) {
    appServerState = 'external';
    enqueue({ method: 'bridge/appServerState', params: { state: appServerState } });
    console.log('Using externally managed Codex App Server on loopback.');
    return;
  }
  const appServerCommand = process.platform === 'win32' ? 'cmd.exe' : (process.env.CODEX_BIN || 'codex');
  const appServerArgs = process.platform === 'win32'
    ? ['/d', '/s', '/c', `codex.cmd app-server --listen ws://${host}:${appServerPort}`]
    : ['app-server', '--listen', `ws://${host}:${appServerPort}`];
  appServerState = 'starting';
  appServer = spawn(appServerCommand, appServerArgs, { stdio: 'ignore', windowsHide: true });
  appServer.on('spawn', () => {
    appServerState = 'spawned';
    enqueue({ method: 'bridge/appServerState', params: { state: appServerState } });
  });
  appServer.on('error', (error) => {
    appServerState = `error:${error.code || 'unknown'}`;
    enqueue({ method: 'bridge/appServerState', params: { state: appServerState } });
    console.error(`Could not start Codex App Server (${error.code || 'error'}). Check CODEX_BIN and CLI installation.`);
  });
  appServer.on('exit', (code) => {
    appServerState = `exited:${code ?? 'signal'}`;
    enqueue({ method: 'bridge/appServerState', params: { state: appServerState } });
    console.error(`Codex App Server exited (${code ?? 'signal'}).`);
  });
}
if (!openInternalBrowser) startAppServer();

function enqueue(event) {
  events.push({ id: nextEvent++, event: sanitizeDiagnosticEvent(event) });
  if (events.length > 500) events.shift();
}
function authorized(req) {
  const origin = req.headers.origin;
  const trustedOrigin = `http://${host}:${port}`;
  let path;
  try { path = new URL(req.url || '/', trustedOrigin).pathname; } catch { return false; }
  const originlessRead = req.method === 'GET' && ['/api/events', '/api/approvals'].includes(path) && origin === undefined;
  if (origin !== trustedOrigin && !originlessRead) return false;
  const supplied = Buffer.from((req.headers.authorization || '').replace(/^Bearer /, ''));
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
function json(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(value));
}
async function rpc(method, params = {}) {
  if (!client || socket?.readyState !== 1) throw new Error('App Server is not connected yet');
  return client.request(method, params);
}
function startConnection() {
  if (shuttingDown) return;
  if (socket && socket.readyState < 2) return;
  if (connectionStarting) return;
  connectionStarting = true;
  localWebSocketProbe ||= probeNativeWebSocket(host).then((result) => {
    enqueue({ method: 'bridge/nodeBuiltInWebSocketProbe', params: result });
    return result;
  }).catch((error) => {
    const result = { state: error.code || error.name || 'probe-error', originHeader: 'unknown' };
    enqueue({ method: 'bridge/nodeBuiltInWebSocketProbe', params: result });
    return result;
  });
  localWebSocketProbe.then(() => {
    connectionStarting = false;
    if (!shuttingDown && !(socket && socket.readyState < 2)) connectAppServer();
  });
}
function connectAppServer() {
  socket = new WebSocket(`ws://${host}:${appServerPort}`, { perMessageDeflate: false, handshakeTimeout: 5000 });
  socket.addEventListener('open', async () => {
    client = new JsonRpcClient(socket);
    client.subscribe((event) => {
      if (event.method === 'jsonrpc/serverRequestRejected') {
        const stale = pendingApprovals.get(event.params?.id);
        if (stale) { clearTimeout(stale.timer); pendingApprovals.delete(event.params.id); }
      }
      enqueue(event);
    });
    client.subscribeServerRequests((request) => {
      const presentation = presentApprovalRequest(request);
      if (!presentation || pendingApprovals.size >= 8) {
        client.rejectServerRequest(request.id, -32601, 'Unsupported App Server request');
        enqueue({ method: 'bridge/serverRequestRejected', params: { reason: presentation ? 'queue-full' : 'unsupported' } });
        return;
      }
      const timer = setTimeout(() => {
        pendingApprovals.delete(request.id);
        client?.rejectServerRequest(request.id, -32000, 'Approval expired without a decision');
        enqueue({ method: 'bridge/approvalExpired', params: { type: presentation.type } });
      }, 25_000);
      pendingApprovals.set(request.id, { request, presentation, timer });
    });
    try {
      const result = await rpc('initialize', { clientInfo: { name: 'mobile-local-ai-phase0', title: 'Mobile Local AI Phase 0', version: '0.1.0' }, capabilities: {} });
      client.notify('initialized');
      enqueue({ method: 'bridge/connected', params: { serverInfo: result.serverInfo || null } });
      try {
        const models = await rpc('model/list', {});
        availableModel = models.data?.find((model) => !model.hidden)?.id;
        enqueue({ method: 'bridge/models', params: { availableModel: availableModel || null, count: models.data?.length || 0 } });
      } catch (error) { enqueue({ method: 'bridge/modelListError', params: { message: error.message } }); }
    } catch (error) { enqueue({ method: 'bridge/error', params: { message: error.message } }); }
  });
  socket.addEventListener('close', (event) => {
    enqueue({ method: 'bridge/disconnected', params: { closeCode: event.code, wasClean: event.wasClean } });
    for (const approval of pendingApprovals.values()) clearTimeout(approval.timer);
    pendingApprovals.clear();
    client = undefined;
    if (!shuttingDown) setTimeout(startConnection, 1500);
  });
  socket.addEventListener('error', async (event) => {
    let tcpPortState = 'probe-error';
    try { tcpPortState = await probeTcpPort(host, appServerPort); } catch {}
    if (upgradeProbeState === 'not-probed') {
      upgradeProbeState = 'probing';
      try {
        const probe = await probeWebSocketUpgrade(host, appServerPort);
        upgradeProbeState = probe.state;
        upgradeCompressionState = probe.compression;
      }
      catch { upgradeProbeState = 'probe-error'; }
    }
    const code = typeof event.error?.code === 'string' ? event.error.code : undefined;
    const errorName = typeof event.error?.name === 'string' ? event.error.name.slice(0, 80) : undefined;
    const errorMessage = typeof event.error?.message === 'string' ? event.error.message.slice(0, 160) : undefined;
    enqueue({ method: 'bridge/error', params: { message: 'WebSocket connection failed', appServerState, tcpPortState, upgradeProbeState, upgradeCompressionState, ...(code ? { webSocketErrorCode: code } : {}), ...(errorName ? { webSocketErrorName: errorName } : {}), ...(errorMessage ? { webSocketErrorMessage: errorMessage } : {}) } });
  });
}
setTimeout(startConnection, 500);

const server = createServer(async (req, res) => {
  let safePath;
  try { safePath = new URL(req.url || '/', `http://${host}:${port}`).pathname; }
  catch { json(res, 400, { error: 'Invalid request path' }); return; }
  if (req.method === 'GET' && req.url === '/') {
    const nonce = randomBytes(16).toString('base64');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`, 'x-content-type-options': 'nosniff' });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Phase 0 Diagnostics</title><style>body{font:16px system-ui;max-width:48rem;margin:2rem auto;padding:0 1rem;background:#10151b;color:#ecf1f6}button,input{font:inherit;padding:.7rem;margin:.25rem}button{background:#65d6a4;border:0;border-radius:.4rem}input{max-width:100%;box-sizing:border-box}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#202a33;padding:1rem;border-radius:.5rem}textarea{display:block;width:100%;min-height:10rem;box-sizing:border-box;font:14px monospace}.row{display:flex;flex-wrap:wrap}</style><h1>Phase 0 diagnostics</h1><p id="status">Connecting to local App Server…</p><label>Harmless prompt <input id="prompt" value="Reply with exactly: App Server inference verified"></label><div class="row"><button id="turn">Start inference turn</button><button id="interrupt">Interrupt active turn</button><button id="copyDiagnostics">Copy diagnostics</button></div><p>Copies the connection status and visible event log. Review before sharing.</p><p id="copyStatus" role="status" aria-live="polite"></p><textarea id="copyFallback" aria-label="Diagnostics to copy manually" hidden readonly></textarea><pre id="events"></pre><script nonce="${nonce}">window.phase0Token=${JSON.stringify(token)}</script><script src="/app.js" defer></script></html>`);
    return;
  }
  if (req.method === 'GET' && req.url === '/app.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(browserScript); return;
  }
  if (!authorized(req)) {
    const originState = req.headers.origin === undefined ? 'missing' : (req.headers.origin === `http://${host}:${port}` ? 'trusted' : 'untrusted');
    const credentialState = req.headers.authorization ? 'present' : 'missing';
    const knownPath = ['/', '/app.js', '/api/events', '/api/approvals', '/api/action', '/api/approval'].includes(safePath);
    console.error(`Rejected diagnostics request (${req.method} ${knownPath ? safePath : '[unmatched path]'}; origin ${originState}; bearer ${credentialState}).`);
    json(res, 403, { error: 'Forbidden' }); return;
  }
  const requestUrl = new URL(req.url, `http://${host}:${port}`);
  if (req.method === 'GET' && requestUrl.pathname === '/api/events') {
    const after = Number(requestUrl.searchParams.get('after') || 0);
    json(res, 200, events.filter((entry) => entry.id > after)); return;
  }
  if (req.method === 'GET' && requestUrl.pathname === '/api/approvals') {
    json(res, 200, [...pendingApprovals.values()].map(({ presentation }) => presentation)); return;
  }
  if (req.method !== 'POST' || !['/api/action', '/api/approval'].includes(req.url)) { json(res, 404, { error: 'Not found' }); return; }
  if (!req.headers['content-type']?.startsWith('application/json')) { json(res, 415, { error: 'JSON required' }); return; }
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 16_384) { json(res, 413, { error: 'Request too large' }); return; } }
  try {
    const body = JSON.parse(raw);
    if (req.url === '/api/approval') {
      const pending = pendingApprovals.get(body.id);
      if (!pending || !client) { json(res, 409, { error: 'Approval is no longer pending' }); return; }
      const response = approvalResponse(pending.request, body.decision);
      if (!response) { json(res, 400, { error: 'Decision is not allowed for this request' }); return; }
      clearTimeout(pending.timer);
      pendingApprovals.delete(body.id);
      if (!client.respondToServerRequest(body.id, response)) { json(res, 409, { error: 'App Server disconnected before the response was sent' }); return; }
      enqueue({ method: 'bridge/approvalResolved', params: { type: pending.presentation.type, decision: body.decision } });
      json(res, 200, { ok: true }); return;
    }
    let result;
    switch (body.action) {
      case 'start':
        if (!threadId) threadId = (await rpc('thread/start', { cwd: process.cwd(), approvalPolicy: 'on-request', sandbox: 'read-only' })).thread.id;
        result = await rpc('turn/start', { threadId, input: [{ type: 'text', text: String(body.text || '').slice(0, 4000) }], ...(availableModel ? { model: availableModel } : {}), approvalPolicy: 'on-request', sandboxPolicy: { type: 'readOnly', networkAccess: false } });
        turnId = result.turn.id; break;
      case 'interrupt':
        if (!threadId || !turnId) throw new Error('No active turn');
        result = await rpc('turn/interrupt', { threadId, turnId }); break;
      default: json(res, 400, { error: 'Unsupported action' }); return;
    }
    json(res, 200, { ok: true, result });
  } catch (error) { json(res, 502, { error: error.message }); }
});

const browserScript = `let cursor=0;let approvalSignature='';const log=document.querySelector('#events');const status=document.querySelector('#status');const approvalPanel=document.createElement('section');approvalPanel.hidden=true;approvalPanel.innerHTML='<h2>Approval requests</h2><p>Review the action before deciding. Approval details are not included in copied diagnostics.</p><div></div>';document.body.insertBefore(approvalPanel,document.querySelector('#copyStatus'));const approvalList=approvalPanel.querySelector('div');async function api(path,options={}){const r=await fetch(path,{...options,headers:{authorization:'Bearer '+window.phase0Token,'content-type':'application/json',...(options.headers||{})}});const data=await r.json();if(!r.ok)throw Error(data.error||r.status);return data}function addField(card,label,value,pre=false){if(!value)return;const heading=document.createElement('h3');heading.textContent=label;card.append(heading);const content=document.createElement(pre?'pre':'p');content.textContent=value;card.append(content)}async function decideApproval(id,decision,button){button.disabled=true;try{await api('/api/approval',{method:'POST',body:JSON.stringify({id,decision})});approvalSignature=''}catch(e){status.textContent=e.message;button.disabled=false}}function renderApprovals(items){const signature=JSON.stringify(items);if(signature===approvalSignature)return;approvalSignature=signature;approvalList.replaceChildren();approvalPanel.hidden=items.length===0;for(const item of items){const card=document.createElement('article');card.className='approval';const title=document.createElement('h3');title.textContent=item.type==='command'?'Command execution request':'File change request';card.append(title);if(item.type==='command'){addField(card,'Command',item.command,true);addField(card,'Working directory',item.cwd);addField(card,'Reason',item.reason);addField(card,'Network context',item.networkContext)}else{addField(card,'Reason',item.reason);addField(card,'Requested write root',item.grantRoot);addField(card,'Decision limit','File targets are not included in this request; only decline is available.')}if(item.type==='command'&&item.canAccept){const accept=document.createElement('button');accept.textContent='Accept this command once';accept.onclick=()=>decideApproval(item.id,'accept',accept);card.append(accept)}const decline=document.createElement('button');decline.textContent='Decline';decline.onclick=()=>decideApproval(item.id,'decline',decline);card.append(decline);approvalList.append(card)}}async function poll(){try{const rows=await api('/api/events?after='+cursor);for(const row of rows){cursor=row.id;log.textContent+=JSON.stringify(row.event)+'\\n';if(row.event.method==='bridge/connected')status.textContent='Connected and initialized';if(row.event.method==='bridge/disconnected')status.textContent='Disconnected; reconnecting';if(row.event.method==='bridge/error')status.textContent=row.event.params.message}renderApprovals(await api('/api/approvals'))}catch(e){status.textContent=e.message}setTimeout(poll,700)}poll();document.querySelector('#turn').onclick=async()=>{try{await api('/api/action',{method:'POST',body:JSON.stringify({action:'start',text:document.querySelector('#prompt').value})})}catch(e){status.textContent=e.message}};document.querySelector('#interrupt').onclick=async()=>{try{await api('/api/action',{method:'POST',body:JSON.stringify({action:'interrupt'})})}catch(e){status.textContent=e.message}};document.querySelector('#copyDiagnostics').onclick=async()=>{const text='Connection status: '+status.textContent+'\\nDiagnostic events:\\n'+log.textContent;const notice=document.querySelector('#copyStatus');try{if(!navigator.clipboard?.writeText)throw Error('Clipboard API unavailable');await navigator.clipboard.writeText(text);notice.textContent='Diagnostics copied to clipboard.'}catch{const fallback=document.querySelector('#copyFallback');fallback.hidden=false;fallback.value=text;fallback.focus();fallback.select();notice.textContent='Automatic copy unavailable. Select the text below, then choose Copy.'}};`;

server.listen(port, host, () => {
  const url = `http://${host}:${port}`;
  console.log(`Diagnostics UI listening at ${url} (session credential remains in browser memory only).`);
  if (!openInternalBrowser) return;
  const browser = spawn('internalbrowser', [url], { stdio: 'ignore' });
  startAppServerAfterBrowser(browser, {
    startAppServer: () => {
      console.log('internalbrowser opened; starting Codex App Server after browser command returned.');
      startAppServer();
    },
    onFailure: (error) => console.error(`Could not start internalbrowser; App Server was not started (${error.code || error.message}).`),
  });
});
function shutdown() {
  shuttingDown = true;
  process.exitCode = 130;
  server.close();
  socket?.close();
  if (!appServer) return;
  try { appServer.kill(); }
  catch (error) {
    console.error(`Could not signal the Codex App Server child (${error.code || 'error'}). Quit a-Shell from the iOS app switcher after recording results.`);
  }
}
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
