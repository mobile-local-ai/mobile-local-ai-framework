# ADR 0002: Separate Runtime Hosts from UI Hosts

- Status: Proposed
- Date: 2026-12-16
- Supersedes: none

## Context

Phase 0 established App Server feasibility on Windows but not on the target iPhone. The current iPhone observations do not distinguish listener startup, iOS suspension and browser transport. Upstream a-Shell describes an internal browser, Node command dispatch, mini-only ShellWorkers and embedded Herdr, each with release and lifecycle constraints. None has been qualified on the owner's installed iPhone.

## Decision

Model the environment that runs App Server/bridge separately from the surface that displays Studio. Candidate runtime hosts are a-Shell, a-Shell mini and desktop. Candidate UI hosts are a-Shell internal browser, Safari, installed PWA, Capacitor and Electron. Generated user applications must be independent of the Studio UI host.

This decision only permits an architecture boundary and Phase 0B experiments. It does not approve a full Studio implementation, a new iOS app, remote execution or relaxing the security model. Codex App Server stays the primary agent API; use its actual version-specific schema. Keep loopback binding, authentication, Origin validation, explicit approvals and workspace confinement.

## Consequences

- Diagnostics must identify runtime and UI host versions separately.
- A candidate passes only with iPhone evidence for process lifecycle, local HTTP/WebSocket, App Server initialization, harmless authenticated inference/streaming, interrupt, reconnect and security checks.
- Upstream source or Simulator results guide tests but are not device acceptance evidence.
- `child_process` `EBUSY`, `internalbrowser` availability, worker assignment and Herdr panes must be recorded as separate experiments.
- Keep full Studio work gated until the Phase 0B feasibility gate passes.

## References

- [Phase 0B iPhone runtime research](../IPHONE_RUNTIME_RESEARCH.md)
- [Phase 0 device runbook](../PHASE_0_DEVICE_RUNBOOK.md)
- [a-Shell Issue #707](https://github.com/holzschu/a-shell/issues/707)
- [a-Shell Node port](https://github.com/holzschu/a-shell/blob/master/node/README.md)
