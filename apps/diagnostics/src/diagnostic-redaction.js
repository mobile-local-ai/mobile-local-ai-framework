const SENSITIVE_KEY = /token|secret|authorization|auth|email|account|installation|environment|plan|customer|cookie|credential|api.?key|^(url|uri)$/i;
const MAX_DEPTH = 8;
const MAX_ENTRIES = 100;

function redact(value, key, depth) {
  if (key && SENSITIVE_KEY.test(key)) return '[redacted]';
  if (depth > MAX_DEPTH) return '[omitted: depth limit]';
  if (Array.isArray(value)) return value.slice(0, MAX_ENTRIES).map((item) => redact(item, '', depth + 1));
  if (value && typeof value === 'object') {
    const result = Object.create(null);
    for (const [childKey, childValue] of Object.entries(value).slice(0, MAX_ENTRIES)) {
      result[childKey] = redact(childValue, childKey, depth + 1);
    }
    return result;
  }
  return value;
}

/** Remove identifying and credential-bearing fields before events are stored, rendered, or copied. */
export function sanitizeDiagnosticEvent(event) {
  if (!event || typeof event !== 'object' || typeof event.method !== 'string') {
    return { method: 'bridge/invalidDiagnosticEvent', params: {} };
  }
  const safe = { method: event.method.slice(0, 120) };
  if (event.params !== undefined) safe.params = redact(event.params, '', 0);
  return safe;
}
