export class JsonRpcClient {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #listeners = new Set();
  #closed = false;

  constructor(socket, { timeoutMs = 30_000 } = {}) {
    this.#socket = socket;
    this.timeoutMs = timeoutMs;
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

  #receive(raw) {
    let message;
    try { message = JSON.parse(String(raw)); } catch { return; }
    if (Object.hasOwn(message, 'id') && (message.result !== undefined || message.error !== undefined)) {
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.#pending.delete(message.id);
      message.error ? pending.reject(Object.assign(new Error(message.error.message || 'JSON-RPC error'), { code: message.error.code })) : pending.resolve(message.result);
      return;
    }
    for (const listener of this.#listeners) listener(message);
  }

  #failAll(error) {
    if (this.#closed) return;
    this.#closed = true;
    for (const pending of this.#pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.#pending.clear();
  }
}
