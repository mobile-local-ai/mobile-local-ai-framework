export class JsonRpcClient {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #listeners = new Set();
  #serverRequestListeners = new Set();
  #pendingServerRequests = new Map();
  #closed = false;

  constructor(socket, { timeoutMs = 30_000, serverRequestTimeoutMs = 30_000 } = {}) {
    this.#socket = socket;
    this.timeoutMs = timeoutMs;
    this.serverRequestTimeoutMs = serverRequestTimeoutMs;
    socket.addEventListener('message', (event) => this.#receive(event.data));
    socket.addEventListener('close', () => this.#failAll(new Error('Connection closed')));
    socket.addEventListener('error', () => this.#failAll(new Error('Connection failed')));
  }

  request(method, params = {}) {
    if (this.#closed || this.#socket.readyState !== 1) return Promise.reject(new Error('Not connected'));
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`Request timed out: ${method}`));
      }, this.timeoutMs);
      this.#pending.set(id, { resolve, reject, timer });
      try { this.#socket.send(JSON.stringify({ id, method, params })); }
      catch (error) { clearTimeout(timer); this.#pending.delete(id); reject(error); }
    });
  }

  notify(method, params = {}) {
    if (this.#closed || this.#socket.readyState !== 1) throw new Error('Not connected');
    this.#socket.send(JSON.stringify({ method, params }));
  }

  subscribe(listener) { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }
  subscribeServerRequests(listener) { this.#serverRequestListeners.add(listener); return () => this.#serverRequestListeners.delete(listener); }

  respondToServerRequest(id, result) {
    return this.#settleServerRequest(id, { id, result });
  }

  rejectServerRequest(id, code, message) {
    if (!Number.isInteger(code) || typeof message !== 'string' || message.length > 256) return false;
    return this.#settleServerRequest(id, { id, error: { code, message } });
  }

  #settleServerRequest(id, response) {
    const timer = this.#pendingServerRequests.get(id);
    if (!timer) return false;
    clearTimeout(timer);
    this.#pendingServerRequests.delete(id);
    if (this.#closed || this.#socket.readyState !== 1) return false;
    try { this.#socket.send(JSON.stringify(response)); return true; }
    catch { return false; }
  }

  #receive(raw) {
    let message;
    try { message = JSON.parse(String(raw)); } catch { return; }
    if (message === null || typeof message !== 'object') return;
    if (Object.hasOwn(message, 'id') && (message.result !== undefined || message.error !== undefined)) {
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.#pending.delete(message.id);
      message.error ? pending.reject(Object.assign(new Error(message.error.message || 'JSON-RPC error'), { code: message.error.code })) : pending.resolve(message.result);
      return;
    }
    if (Object.hasOwn(message, 'id') && typeof message.method === 'string') {
      this.#receiveServerRequest(message);
      return;
    }
    for (const listener of this.#listeners) listener(message);
  }

  #receiveServerRequest(message) {
    const { id } = message;
    if (!(typeof id === 'string' || (typeof id === 'number' && Number.isSafeInteger(id)))) return;
    if (this.#pendingServerRequests.has(id)) {
      this.#rejectServerRequest(id, message.method, -32600, 'Duplicate server request id', 'duplicate');
      return;
    }
    const timer = setTimeout(() => {
      this.#rejectServerRequest(id, message.method, -32000, 'Server request timed out without approval', 'timeout');
    }, this.serverRequestTimeoutMs);
    this.#pendingServerRequests.set(id, timer);
    if (this.#serverRequestListeners.size === 0) {
      this.#rejectServerRequest(id, message.method, -32601, 'Client does not support server requests', 'unsupported');
      return;
    }
    const listener = this.#serverRequestListeners.values().next().value;
    try { listener(message); }
    catch { this.#rejectServerRequest(id, message.method, -32603, 'Client failed to handle server request', 'handler-error'); }
  }

  #rejectServerRequest(id, method, code, message, reason) {
    const rejected = this.rejectServerRequest(id, code, message);
    if (!rejected) return false;
    const safeMethod = method.replace(/[^\x20-\x7e]/g, '?').slice(0, 120);
    for (const listener of this.#listeners) {
      try { listener({ method: 'jsonrpc/serverRequestRejected', params: { id, method: safeMethod, reason } }); }
      catch {}
    }
    return true;
  }

  #failAll(error) {
    if (this.#closed) return;
    this.#closed = true;
    for (const pending of this.#pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.#pending.clear();
    for (const timer of this.#pendingServerRequests.values()) clearTimeout(timer);
    this.#pendingServerRequests.clear();
  }
}
