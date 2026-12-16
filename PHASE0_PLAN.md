# Phase 0 implementation plan

Status: in progress. The plan is staged so each result is tied to evidence from an actual Codex CLI version and, where marked, the iPhone.

1. **Baseline and protocol evidence** — record Windows, Node, npm, Python and Codex CLI versions; inspect all App Server help; generate TS and JSON Schema from that installed CLI. Inspect Issues #1–#3 and align acceptance work.
2. **Transport feasibility** — launch App Server on loopback only, inspect listener behavior, complete `initialize`, start a thread and capture a harmless inference turn. Compare Windows 0.144.6 with the target iPhone 0.160.0; do not assume matching schemas.
3. **Minimal secure diagnostic path** — add a dependency-free npm workspace with a JSON-RPC client, a loopback bridge authenticated by a random session secret, strict same-origin checks, and a small browser UI. No browser-held Codex credential, arbitrary shell endpoint or workspace file access.
4. **Automated checks** — test request correlation, notifications, timeouts, disconnect cleanup, origin/auth rejection, and bounded input handling. Exercise a real App Server separately; mocks do not count as device evidence.
5. **iPhone runbook** — provide a-Shell commands to inspect help/schema, launch a loopback listener and run the smoke client. Capture redacted results and exact versions.
6. **Device gate** — user runs the provided commands on iPhone and Safari/PWA. Verify inference, streaming, approval, interruption, reconnect without duplicate turns, filesystem boundaries, suspend/termination, persistence and Git scratch operations.
7. **Closeout** — update English and Japanese docs and Issues #1–#3 with observed results, blockers and remaining work. Phase 0 stays open until mandatory device evidence exists.

## Current evidence (2026-12-16)

- Windows: PowerShell 5.1, Windows 10.0.26300; Node v24.18.0, npm 11.16.0, Python 3.12.10, Codex CLI 0.144.6.
- `codex app-server --help` advertises `stdio://` (default), `unix://`, `ws://IP:PORT` and `off`; WS auth flags are documented for non-loopback listeners. `generate-ts` and `generate-json-schema` exist and both generated artifacts successfully in an ignored temporary directory.
- iPhone (user-pasted a-Shell output, 2026-12-16): Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0, Python 3.13.1+. `codex app-server --help`, `generate-ts --help`, and `generate-json-schema --help` confirm those commands and `--listen` options including `stdio://`, `unix://`, `ws://IP:PORT`, and `off`. TS and JSON Schema generation for 0.160.0 both succeeded; the generated directory contains protocol bindings and v1/v2 schemas. The login paste shows startup but not completion. No iPhone App Server start, inference, browser, or lifecycle result has been observed.
- First device launch attempt: npm workspace install succeeded on iPhone (2 packages, 0 vulnerabilities); starting the bridge failed at Node `child_process.spawn` with `EBUSY`. A separately launched App Server mode was added, but a-Shell `newWindow` is iPad-only. A way to keep both processes available on iPhone remains unverified; test App Server standalone first, then decide whether a supported process/transport architecture exists.
- Device process feasibility follow-up: foreground `codex app-server --listen ws://127.0.0.1:4174` produced no console output; Safari `/readyz` remained loading with no response, and returning to a-Shell showed no server log. `dash -c '... &'` did not return to the prompt; the default a-Shell command parser passed a trailing `&` to Codex, which rejected it as an unknown subcommand. `codex app-server daemon start` reported that this CLI lacks a complete local package. No supported concurrent server/bridge launch is established; cause of Safari's pending request is unresolved.
- Official App Server docs describe WebSocket transport as experimental/unsupported and reject browser Origin headers at its HTTP health endpoints. Browser-to-server direct transport is therefore not assumed safe or supported; a same-origin authenticated bridge is the diagnostic design to evaluate.
- GitHub Issues #1–#3 are open and cover device App Server startup/protocol, secure browser/workspace round trip, and iOS/PWA lifecycle respectively.

## Version compatibility rule

Generate and retain protocol artifacts separately for each installed CLI version. Do not copy request shapes from current online docs into an older installed client without checking that version's generated schema. Windows success is desktop evidence only.
