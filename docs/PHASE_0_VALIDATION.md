# Phase 0: device feasibility gate

Status: not passed. Record date, device/iOS/a-Shell versions, Codex version, exact commands, redacted outputs and pass/fail for each test. Initial evidence: Codex CLI 0.160.0, successful ChatGPT login, Node v26.12.1, npm/npx 11.20.0, Python 3.13.1+, lg2 help works; git command absent. No inference or App Server execution verified.

## Ordered tests
1. Inspect `codex app-server --help`, `codex --version`, `relay --help` (if installed). Confirm supported transports and flags. Inspect help for schema generation; generate TS/JSON schema in a disposable directory if supported.
2. Launch App Server using verified syntax on loopback only. Record actual listener, process lifetime and logs. Candidate WebSocket URL ws://127.0.0.1:4500 is not a confirmed command or endpoint. Do not assume health endpoints exist.
3. Implement minimal authenticated diagnostic client against the generated protocol. Verify initialization and capability negotiation. Then start a thread and a harmless text-only turn; record streaming and completion.
4. In a disposable authorized workspace, request creation of a small text file; inspect approval behavior and actual content. Test interrupt, denial, path traversal and unauthorized origin rejection.
5. Serve a minimal browser UI. Test Safari and installed PWA, WebSocket/HTTP restrictions, foreground and switching to/from a-Shell. If direct connection fails, test a verified bridge or same-origin transport; never disable security to make the test pass.
6. Suspend, lock screen, reopen and terminate a-Shell; measure disconnect/recovery behavior. Reconcile thread state after reconnect. No background execution guarantee.
7. Generate and preview a trivial PWA; verify offline cache, home-screen install, storage persistence, backup/export, origin separation. Test device restart.
8. Verify lg2 init/status/add/commit in a scratch repo; remote operations only with approved test credentials.

## Gate
Mandatory: real inference, safe file edit, authenticated browser round trip, approval/interrupt, reconnect with no duplicate turn, isolated preview and documented lifecycle limitations. Record negative tests. If background suspension prevents a usable workflow, evaluate supported alternate architecture before proceeding. Do not mark Phase 0 complete merely because CLI login works.

## Evidence template
Test ID | versions | command/setup | expected | observed | pass/fail/blocked | redacted log | next action.
