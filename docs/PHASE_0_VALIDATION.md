# Phase 0: device feasibility gate

Status: not passed. Record date, device/iOS/a-Shell versions, Codex version, exact commands, redacted outputs and pass/fail for each test. User-pasted iPhone evidence: Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0, Python 3.13.1+; App Server and schema-generation help are available, both 0.160.0 TS and JSON Schema generation succeeded, and workspace `npm install` completed with 0 vulnerabilities. App Server execution and inference are not yet verified. Windows evidence and implementation plan are tracked in [PHASE0_PLAN.md](../PHASE0_PLAN.md). Windows is CLI 0.144.6, Node v24.18.0, npm 11.16.0, Python 3.12.10. Windows-generated schemas are version-specific and must not be substituted for the 0.160.0 output.

## Ordered tests
1. Inspect `codex app-server --help`, `codex --version`, `relay --help` (if installed). Confirm supported transports and flags. Inspect help for schema generation; generate TS/JSON schema in a disposable directory if supported.
2. Launch App Server using verified syntax on loopback only. Record actual listener, process lifetime and logs. Candidate WebSocket URL ws://127.0.0.1:4500 is not a confirmed command or endpoint. Do not assume health endpoints exist.
3. Implement minimal authenticated diagnostic client against the generated protocol. Verify initialization and capability negotiation. Then start a thread and a harmless text-only turn; record streaming and completion.
4. In a disposable authorized workspace, request creation of a small text file; inspect approval behavior and actual content. Test interrupt, denial, path traversal and unauthorized origin rejection.
5. Serve a minimal browser UI. Test Safari and installed PWA, WebSocket/HTTP restrictions, foreground and switching to/from a-Shell. If direct connection fails, test a verified bridge or same-origin transport; never disable security to make the test pass.
6. Suspend, lock screen, reopen and terminate a-Shell; measure disconnect/recovery behavior. Reconcile thread state after reconnect. No background execution guarantee.
7. Generate and preview a trivial PWA; verify offline cache, home-screen install, storage persistence, backup/export, origin separation. Test device restart.
8. Verify lg2 init/status/add/commit in a scratch repo; remote operations only with approved test credentials.

## Windows diagnostic workspace

The repository has an npm workspace and a minimal browser diagnostic app. The diagnostics app depends on the pinned `ws` 8.23.2 WebSocket client (no required transitive dependencies; optional native accelerators are not installed). From repository root, run `npm install`, then `npm run start --workspace @mobile-local-ai/diagnostics`. It binds the UI to `127.0.0.1:4173` and App Server to `127.0.0.1:4174`, starts App Server with the verified WebSocket flag, and keeps the App Server credential out of browser code. Open the printed loopback URL, start the harmless read-only inference prompt, and inspect streaming events. Stop with Ctrl+C. The bridge validates exact Origin and a random in-memory bearer credential, restricts methods and input size, and does not expose filesystem or shell operations. These properties still need security review and automated negative tests.

The first browser harness is desktop-targeted. iPhone a-Shell syntax, process lifetime, transport support and Safari behavior remain unverified. Do not expose either listener to LAN.

On first iPhone attempt (CLI 0.160.0, Node v26.12.1), starting the diagnostics workspace failed with Node `child_process.spawn EBUSY`. The bridge supports `APP_SERVER_EXTERNAL=1`, but a-Shell's `newWindow` is iPad-only. Foreground `codex app-server --listen ws://127.0.0.1:4174` produced no output; Safari `/readyz` remained loading without a response. Returning to a-Shell showed no server messages; Ctrl+C restored the prompt. This does not confirm whether the listener started or whether iOS suspended a-Shell. `dash -c '... &'` did not return to the prompt, plain a-Shell passed `&` through as a Codex argument, and `codex app-server daemon start` reported an incomplete CLI package. The concurrent server/bridge architecture is blocked pending a supported process strategy. Do not expose a listener to LAN or call this a successful browser round trip.

Desktop live check (Windows CLI 0.144.6): App Server WebSocket connected and `initialize` succeeded. `model/list` returned only `gpt-5.6-luna` as visible, while the CLI default `gpt-6-luna` produced a real `model_not_found` error for the signed-in ChatGPT account. After selecting the returned visible model, a harmless real turn completed and streamed four text deltas. This is desktop evidence only. See the bilingual [device runbook](PHASE_0_DEVICE_RUNBOOK.md) for iPhone steps.

### Latest iPhone transport finding

On iPhone/a-Shell (Codex CLI 0.160.0, Node v26.12.1), the App Server child spawned, port 4174 accepted TCP, and a raw Origin-less WebSocket Upgrade succeeded. The Node built-in WebSocket failed with `ERR_WEBASSEMBLY_NOT_SUPPORTED`: Undici's HTTP/1 parser requires WebAssembly, which this runtime does not provide. The diagnostics adapter therefore uses the pinned `ws` package over Node core HTTP/TCP with compression disabled. The owner confirmed `Connected and initialized`; `model/list` returned six models. The first inference attempt then failed before a turn began with: `iOS cannot enforce Codex filesystem or network restrictions; use danger-full-access within the signed host app sandbox, or an executor that provides the requested sandbox. Approval policy remains independent.` Thus the `read-only` sandbox requested by the diagnostic is unsupported on this iOS host. Inference, streaming, interrupt, file edit and reconnect remain unverified. Do not substitute `danger-full-access` without explicit owner approval; it is broader than workspace-only access even though iOS still applies the a-Shell app container boundary.

### Approval UI implementation status

The owner supplied the iPhone-generated CLI 0.160.0 `ServerRequest` union and approval decision types. The diagnostics UI now supports only one-shot command approval when the exact command and working directory can be displayed. `writeStdin` and file-change approval requests are decline-only; the file-change request schema contains no target paths. Unsupported permission, patch, exec-command, MCP, dynamic-tool and other server requests are rejected. Approval details remain in memory and are excluded from diagnostic event/clipboard output. Mock App Server integration and policy tests pass; actual App Server approvals and iPhone rendering remain unverified. Account, credential, device and environment fields are now recursively redacted from diagnostic events, and rejected-request logs record only a path (not query values). Current desktop suite: 26/26 tests pass (8 JSON-RPC, 18 diagnostics).

Latest owner-provided iPhone output again showed App Server initialization and six available models, then failed at the same read-only sandbox configuration check before a turn began. Account and installation metadata from the pasted output were not retained. This does not establish a successful inference or approval test.

## Gate
Mandatory: real inference, safe file edit, authenticated browser round trip, approval/interrupt, reconnect with no duplicate turn, isolated preview and documented lifecycle limitations. Record negative tests. If background suspension prevents a usable workflow, evaluate supported alternate architecture before proceeding. Do not mark Phase 0 complete merely because CLI login works.

## Evidence template
Test ID | versions | command/setup | expected | observed | pass/fail/blocked | redacted log | next action.

### Local App Server authentication boundary

The diagnostics bridge bearer credential authenticates browser-to-bridge requests only; the separate App Server WebSocket port does not use that credential. The iPhone's earlier raw Origin-less WebSocket Upgrade was accepted, although a second client did not send RPC requests. The installed Windows CLI 0.144.6 help describes `--ws-auth` for non-loopback listeners. Current upstream code also rejects Origin-bearing requests and applies auth to non-loopback listeners; neither is a substitute for inspecting CLI 0.160.0 help. Until tested, assume the listener is unauthenticated to local processes. Keep it loopback-only and investigate the supported `stdio://` child-pipe transport to remove the TCP listener. See [Security architecture](SECURITY_ARCHITECTURE.md).
