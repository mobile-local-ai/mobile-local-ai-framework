# Framework architecture and product specification

Status: proposed v0.1, 2026-12-16. English is canonical.

## Vision and scope
Enable a user to describe, build, test and run a personal application on a phone, without a separate development machine where feasible. Cloud inference is allowed; local-first does not promise offline AI. Initial platform: iPhone / a-Shell. Android and desktop are future adapters. Initial application: Studio Free. Non-goals: native compilation on iPhone, bypassing iOS restrictions, unapproved remote shell, production hosting or commerce in Phase 0.

## Architecture
PWA UI (React/Ionic/TypeScript proposed) -> authenticated transport -> JSON-RPC client -> Codex App Server -> authorized workspace. Prefer direct loopback WebSocket if supported and safe; otherwise a minimal authenticated bridge using a verified supported transport. Do not assume a-Shell background execution or process spawning. Serve UI and bridge from one trusted local origin when practical. Preview generated applications on an isolated origin or sandbox; never grant preview code access to Studio credentials or bridge.

Runtime Host and UI Host are separate proposed boundaries. Runtime candidates include a-Shell, a-Shell mini and desktop; UI candidates include a-Shell internal browser, Safari, installed PWA, Capacitor and Electron. This is not yet a product commitment: Phase 0B must prove a supported iPhone runtime and browser lifecycle before full Studio work. Generated user applications remain independent of the Studio UI host. See [ADR 0002](adr/0002-runtime-and-ui-hosts.md) and the [Phase 0B research](IPHONE_RUNTIME_RESEARCH.md).

## Repository plan
apps/studio, apps/diagnostics; packages/core, ui, storage, transport, json-rpc, agent-api, agent-codex, shell-bridge, native-bridge, filesystem, git, editor, terminal, preview, wasm, pwa, monetization-api; bridge/a-shell; shortcuts; templates/pwa-basic, pwa-react, pwa-wasm, capacitor-basic; tests/unit, integration, device. Create packages only when justified by a working vertical slice. npm scope @mobile-local-ai. Pro consumes versioned public packages, never the reverse.

## Agent and protocol
Agent adapter exposes capabilities, connect/disconnect, session enumeration/start/resume, turn start/interrupt, event stream and approval responses. Exact wire messages come from generated local schemas, not this conceptual API. Correlate request IDs, handle notifications and server requests separately, preserve unknown events safely, enforce timeouts, cancel pending requests on disconnect. Reconcile server state before retrying a turn; do not replay non-idempotent calls blindly. Record version/capability negotiation. No Claude support claim until separately validated.

## Studio MVP
Connection status and diagnostics; workspace selector; chat and streaming timeline; thread resume; interrupt; command/file approval UI; file tree and text editing; diff view; preview; basic Git operations via a validated adapter. Mobile landscape/portrait and accessible touch targets. Acceptance: a user creates a simple PWA in a test workspace, reviews changes, runs it, and resumes the session after a disconnect without duplicating a turn.

## Local runtime
Use explicit workspace authorization and atomic file writes where supported. a-Shell lg2 is present but clone/commit/push are unverified. Use WebAssembly only where justified. Service worker and IndexedDB may cache app assets and local state; test installation, origin persistence, restart, eviction and offline behavior on actual iOS. Provide export/import backup. Shortcuts/native bridge are optional capability-gated adapters. Do not promise background jobs or native alarm APIs from a PWA.

## Security
Threats: malicious generated apps, origin spoofing, cross-site WebSocket hijacking, path traversal, symlinks, prompt injection, stolen tokens, approval bypass. Loopback alone is not authentication. Use a per-session high-entropy credential, origin allowlist, bounded messages and rate limits, explicit workspace roots and approval policy. Keep tokens out of URLs/logs and outside generated apps. Reject untrusted origins and requests without authorization; require user confirmation for destructive actions. Do not expose LAN or internet listeners by default. Sandbox preview and separate its storage/origin. Document limitations when OS isolation is weaker than expected.

## Extension boundaries
Public interfaces for agent, transport, storage, filesystem, preview, publishing, billing, ads and entitlement capabilities. Generated applications must not depend on Studio to run unless explicitly selected. No real payment credentials in public runtime. Pro automation is separate. Client-side paywalls are not security boundaries.

## Verification
Unit tests for JSON-RPC and path validation; integration tests with mock and real App Server; device checklist for lifecycle, reconnect, user approvals, preview isolation and persistence. CI should run type checks and unit/integration tests without paid services; real iOS tests require recorded manual/device evidence.
