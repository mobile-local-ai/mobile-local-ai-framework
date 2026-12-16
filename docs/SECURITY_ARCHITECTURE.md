# Security architecture

Status: Phase 0 design and diagnostics; not a production security guarantee. English is canonical.

## Independent enforcement layers

| Layer | Boundary | What it does not replace |
| --- | --- | --- |
| iOS application sandbox | Limits a-Shell to its OS-granted container and user-selected locations | Does not isolate one workspace from other files accessible to a-Shell |
| Codex sandbox | Restricts agent filesystem and network operations when the host can enforce the selected policy | Cannot be assumed available merely because iOS itself is sandboxed |
| Approval policy | Requests user decisions for eligible operations | Is not a filesystem boundary and does not promise every operation will prompt |
| Framework bridge | Loopback binding, random bearer credential, exact browser Origin validation, bounded request surface | Does not constrain Codex operations performed outside the bridge |
| Executor | Enforces workspace, filesystem and network limits for agent actions | Must be validated on each target runtime |

Codex CLI 0.160.0 on iPhone/a-Shell reported that iOS cannot enforce its requested read-only filesystem/network policy. It refused the turn and recommended `danger-full-access` within the signed host app sandbox or an executor that can enforce the requested sandbox. This is an enforcement failure, not a successful read-only run. See the [Phase 0 record](PHASE_0_VALIDATION.md) and [device runbook](PHASE_0_DEVICE_RUNBOOK.md).

`danger-full-access` removes Codex's filesystem and network restrictions. The iOS app sandbox still applies, but every file available to a-Shell (including other projects, settings and credentials) may be within reach of the process. An empty working directory or a text-only prompt is not a substitute for an enforced sandbox. Do not enable this mode by default or for a device test without explicit owner approval and documented containment.

## Defaults and failure behavior

- Keep the diagnostics' requested sandbox at read-only and approval policy at `on-request`.
- If the runtime cannot enforce the requested sandbox, stop before starting the turn. Never retry automatically with broader permissions.
- Treat approval policy and sandbox policy as independent controls. Do not switch approval to `never` as a workaround.
- Reject unsupported JSON-RPC server requests by default and record only safe protocol metadata and rejection category. Do not log request parameters, which may contain commands, paths or user content.
- Keep the browser credential in memory only. Keep bridge listeners on loopback. Reject untrusted Origins and unauthenticated or originless mutations.
- Keep generated app previews separate from the Studio origin and its credentials.

## Approval protocol work

Approval messages are server-initiated JSON-RPC requests, distinct from notifications. The client must correlate each request ID and send one response using the exact response type for the request method. Unknown requests, duplicate responses, timeouts and disconnects must fail closed. Human acceptance is method- and payload-specific; the UI must show the action, paths, command, network scope and consequences before accepting.

Generate request and response types from the Codex CLI installed on the target device. The Windows 0.144.6 schema is not evidence for iPhone CLI 0.160.0. The owner supplied the target-generated union and decision/response types; only the explicitly described safe subset below is wired into the diagnostic UI. The generic JSON-RPC client rejects server requests without a registered handler and supports a bounded timeout.

The owner supplied the CLI 0.160.0 `ServerRequest` union and generated decision/response types. The exact methods include `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`, `applyPatchApproval` and `execCommandApproval`, among other server requests. The diagnostics UI handles command requests only when it can show a bounded command and working directory, and exposes one-request `accept`, `decline` or `cancel`; it does not expose session-wide acceptance or policy amendments. `writeStdin` requests are decline-only. File-change requests are also decline-only because their approval params do not identify target paths. Permission, patch, exec-command, MCP, dynamic-tool and other unsupported requests are rejected. Permission response definitions omit the imported filesystem/network profile types, and patch/exec-command response definitions were not supplied, so those methods must remain unsupported.

Approval request details are held in bridge memory and returned through a bearer-authenticated, Origin-checked endpoint. They are rendered with DOM `textContent`, are not copied into diagnostic events, and are not included in the clipboard export. Mock App Server integration tests verify the command accept response, file-change accept rejection and decline response, and permission-request default rejection. This desktop mock does not prove the real CLI behavior or iPhone UI behavior.

## Experimental verification prerequisites

Before any owner-approved `danger-full-access` inference experiment:

1. Use a dedicated empty test workspace inside the a-Shell app container. Do not use the source checkout, personal project or a folder containing credentials.
2. Remove unrelated secrets and GitHub/npm write credentials from the experiment environment where feasible. Preserve only the authentication needed to connect Codex.
3. Inspect the actual CLI 0.160.0 schema and determine whether tool execution can be disabled for a text-only turn. If it cannot, do not claim the prompt is a security control.
4. Keep approval policy at `on-request`; implement method-specific approval handling or default-deny before allowing any tool request. Never auto-approve.
5. Confirm no filesystem or network action is needed for the text-only inference. Inspect the dedicated test workspace before and after the run.
6. Remove the experimental override after the test and record the exact result. Do not change global configuration or product defaults.

The current Phase 0 UI does not meet all these prerequisites and the owner has not approved the broader sandbox. Therefore it must remain blocked at inference. See [iPhone runtime research](IPHONE_RUNTIME_RESEARCH.md).

## App Server listener exposure

The diagnostics bridge's bearer credential protects only the bridge HTTP API. It does not authenticate clients that connect directly to the separate Codex App Server WebSocket port. The iPhone diagnostic observed an Origin-less WebSocket upgrade accepted by the 0.160.0 listener; this proves the handshake was accepted, not that a second RPC client was tested. The Windows CLI 0.144.6 help describes `--ws-auth` as authentication for non-loopback listeners, so it does not provide a verified loopback-auth solution for this setup. Current upstream source likewise applies WebSocket authentication to non-loopback listeners and rejects requests carrying an Origin header; it is not evidence for the installed iPhone binary. See [upstream issue #15141](https://github.com/openai/codex/issues/15141) and [listener implementation](https://github.com/openai/codex/blob/main/codex-rs/app-server-transport/src/transport/websocket.rs).

Until the actual CLI 0.160.0 behavior is confirmed and direct-client access is addressed, treat the WebSocket listener as unauthenticated to local processes. Loopback binding and browser Origin rejection reduce exposure but are not authentication. Investigate the App Server's supported `stdio://` transport with a parent-owned child pipe, which would remove the separate TCP listener, while preserving the authenticated and Origin-checked browser bridge. Validate this against the installed schema/help and target iPhone before changing transport or claiming isolation.

## Required tests

- Missing/wrong bridge credentials and untrusted/missing Origin rejection.
- JSON-RPC request correlation, response to server requests, unsupported-request default rejection, duplicate response prevention, timeout and disconnect cleanup.
- Desktop mock cases cover schema-shaped accept, decline, invalid decisions and unsupported requests; real device approval behavior remains to be tested.
- Workspace traversal and symlink escape attempts under a sandbox-capable executor.
- Confirm no approval path auto-runs a command or changes a file; record raw parameters only in isolated test fixtures, never production logs.
- Device results are separate from desktop tests. Never infer iOS enforcement from Windows success.
