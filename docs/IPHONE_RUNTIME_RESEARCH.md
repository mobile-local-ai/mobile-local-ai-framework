# iPhone Runtime Host Research (Phase 0B)

Status: research in progress, 2026-12-16. English is canonical. No iPhone candidate has passed the feasibility gate.

## Decision

Keep Codex App Server as the primary agent interface and keep full Studio implementation gated. Investigate an explicit Runtime Host and UI Host boundary without changing the product's local-first direction. The Studio UI may be hosted by a-Shell's internal browser, Safari, an installed PWA, Capacitor or Electron; generated user applications remain independent of the Studio host. This is an architecture option, not a validated implementation.

## Evidence and limits

| Candidate | Upstream evidence | What remains unverified on the owner's iPhone |
| --- | --- | --- |
| `internalbrowser` | The a-Shell maintainer described opening a WebView in an a-Shell window so a server can keep running while the page is shown. The same discussion says the server/client need both apps foreground if using Safari. [Issue #707](https://github.com/holzschu/a-shell/issues/707) | Installed app/version availability; Node HTTP listener and internal browser round trip; whether Codex remains responsive; WebSocket, inference and reconnect. |
| Node `child_process` | Current upstream Node port dispatches a-Shell commands through `ios_system`, not OS `fork`; only one child command at a time is supported and another can return `EBUSY`. Detached children, IPC/fork, arbitrary executables and child signal delivery are unsupported. Upstream records a physical-iPhone test of the port in a-Shell mini 2.2.2, but says the full app was not physically tested. [Node README](https://github.com/holzschu/a-shell/blob/master/node/README.md) | Whether installed build contains that port; direct `echo` and `codex --version` spawn outcomes; nested Codex startup and cleanup. |
| ShellWorkers | Current upstream README documents up to ten dedicated non-UI worker extensions in a-Shell mini on iOS 26+, gated by app build/settings and worker count. It explicitly says device memory, background behavior and App Store acceptance need separate qualification. [a-Shell README](https://github.com/holzschu/a-shell) | Whether a released installed build exposes workers, user-accessible command routing, Codex availability in a worker, and server lifecycle. Native `ashell_pane_spawn` is an app API; do not assume shell users can invoke it directly. |
| Embedded Herdr | Current upstream says Herdr is embedded in mini, each pane runs a shell in a worker; one embedded instance at a time; no detached background server or desktop IPC. Physical-device and background behavior remain separately unqualified. [Herdr README](https://github.com/holzschu/a-shell/blob/master/Herdr/README.md) | Installed app availability, command help, multiple concurrent pane processes, App Server protocol and browser behavior. |
| `relay` | Upstream offers remote command dispatch with token and optional mTLS, but its endpoint executes commands with the app's permissions, runs commands serially and offers no execution timeout/client cancellation. It does not grant background time. [a-Shell README](https://github.com/holzschu/a-shell) | Not prioritized for the local browser bridge. Do not expose or adopt as an unauthenticated shell API. |

The App Store listing currently shows full a-Shell 2.4.0 and mini 2.3.2. This does not establish that the owner's installation has those versions or that current `master` features are present in either release. [a-Shell App Store](https://apps.apple.com/us/app/a-shell/id1473805438), [a-Shell mini App Store](https://apps.apple.com/ca/app/a-shell-mini/id1543537943).

## Candidate diagnostic

`apps/diagnostics/src/internal-browser-probe.js` binds only to `127.0.0.1`, serves a static, credential-free page plus `/readyz`, then asks `internalbrowser` to open it. It has no filesystem, shell, Codex or authentication endpoint. On a-Shell builds where the Node child dispatch is restricted, it may fail with `EBUSY`; record that as a runtime result, not a protocol result.

Run from the repository root in a-Shell using `-e` dynamic import. The installed Node accepts `node -e`; direct script-path invocation returned `node: command not found` in the first device attempt.

```sh
node -e 'import("./apps/diagnostics/src/internal-browser-probe.js").catch(e=>console.log("import error:",e.code,e.message))'
```

Observed on the owner's iPhone: dynamic import started the probe, `internalbrowser` opened a blank WebView, and its command returned exit status 0 immediately. The first probe version then closed its HTTP server on that child exit; that was a diagnostic lifecycle bug. After correcting it, the owner loaded `/readyz` in internalbrowser and received `{"status":"ok","host":"127.0.0.1","port":4175,"runtime":"node-internalbrowser-probe"}`. The internal-browser-to-loopback-HTTP round trip is now confirmed on this device. The candidate does not launch Codex App Server.

The owner also confirmed `node -e` can spawn `echo` and `codex --version` (both exit 0), and `typeof WebSocket` is `function`. A `sleep 3` child test showed `ChildProcess.kill()` throws `ENOSYS`; the child exited naturally after about 3015 ms. Do not assume Node can terminate a long-running a-Shell child. If testing the opt-in combined diagnostic below, wait for the harmless turn to complete, then quit a-Shell from the iOS app switcher to stop both local processes. Do not attempt destructive or filesystem actions.

### Combined internal-browser and App Server diagnostic

`apps/diagnostics/src/server.js` now has an opt-in `APP_SERVER_OPEN_INTERNAL_BROWSER=1` mode. It starts the authenticated loopback UI, opens `internalbrowser`, then starts App Server only after the browser command returns. This ordering avoids running two `child_process` commands simultaneously. It does not solve child termination: on this device `ChildProcess.kill()` returns `ENOSYS`. After test results are recorded, force-quit a-Shell from the iOS app switcher; expect this to stop the running Node and Codex commands. This is a controlled Phase 0 experiment, not a production lifecycle design.

```sh
export APP_SERVER_OPEN_INTERNAL_BROWSER=1
node -e 'import("./apps/diagnostics/src/server.js").catch(e=>console.log("import error:",e.code,e.message))'
```

Expected page: **Phase 0 diagnostics**. Wait for **Connected and initialized**, then start one harmless inference and record streamed events and final status. Do not start file or shell actions. If App Server does not connect within 30 seconds, record the UI/server output, then force-quit a-Shell. `npm run start` is not the device command: its extra Node command layer previously caused `EBUSY` when the bridge tried to spawn Codex.

## Device experiment matrix

| Experiment | Command/action | Separate observations |
| --- | --- | --- |
| Versions/catalogue | `codex --version`, `node --version`, `npm --version`, `python3 --version`, `help -l`, `uname -a` | iOS version from Settings; full or mini app name/version from Settings/App Store. Avoid account or device identifiers. |
| Child dispatch baseline | `node -e 'const {spawn}=require("child_process"); const p=spawn("echo",["hello"]); p.stdout.on("data",d=>console.log(d.toString())); p.on("error",e=>console.error(e.code)); p.on("close",c=>console.log("exit",c));'` | Output, `error` code, exit code, whether prompt returns. |
| Codex child dispatch | Same script with `spawn("codex",["--version"])`; attach stdout and stderr handlers. | Distinguish command lookup, EBUSY and Codex runtime errors. |
| Internal browser | Run the probe above; inspect page; swipe back. | Listener response, page load, prompt return, shutdown behavior. |
| Candidate commands | `internalbrowser --help`, `herdr --help`, `relay --help` individually | Missing commands are useful evidence; do not infer support from current upstream master. |
| App Server UI integration | Use the combined mode described above. | Initialization, harmless inference, streaming and final status; stop a-Shell from the iOS app switcher because child `kill()` returned `ENOSYS`. |

Keep listeners on loopback. Never use `codex exec`, disable authentication/origin checks, expose a LAN listener, or send a secret in a URL. Use the generated schema for the exact CLI version and record initialization, inference, streaming, interrupt and reconnect independently.

## Current result

Earlier iPhone findings remain in the history: Codex CLI 0.160.0 schema generation and `npm install` succeeded; `npm run start` failed with `EBUSY`; App Server foreground plus Safari `/readyz` produced no response; daemon start reported an incomplete local package. New experiments now confirm Node eval, sequential echo/Codex child dispatch, Node WebSocket availability, and the internalbrowser-to-loopback HTTP round trip. The only current runtime blocker established by an isolated experiment is that child `kill()` returns `ENOSYS`. The combined bridge/App Server mode is implemented and its startup ordering has desktop unit coverage, but it has not yet been exercised on iPhone.

The first iPhone run of the combined mode displayed `Forbidden` in the diagnostic UI; an attempted action also reported `App Server is not connected yet`. This does not establish App Server startup failure: the UI's read-only `GET /api/events` poll was rejected before it could display connection events. The request headers were not captured, so the missing or unaccepted Origin is the leading hypothesis, not a confirmed cause. The server now permits that endpoint without an `Origin` header only when the high-entropy bearer token is valid. Requests with an untrusted Origin, requests without a token, and all originless mutations remain rejected. Rejected requests now log only whether Origin and the bearer header were missing/present/trusted; they never log the credential value or raw Origin. The integration test covers these cases. Re-run the combined device mode to distinguish browser polling from App Server connection and initialization.

On the next device run, the UI loaded and displayed repeated `WebSocket connection failed` / `Disconnected; reconnecting` events. The a-Shell terminal showed the internal browser return and App Server launch message, with no spawn-error or process-exit log. That still does not prove the App Server bound its WebSocket port. The bridge now emits an App Server child state and probes TCP reachability of port 4174 after a WebSocket error. `tcpPortState: "open"` means a listener accepts TCP but the WebSocket handshake/client still needs investigation; `ECONNREFUSED` means no listener was reachable; `appServerState` exposes spawn error or exit status without logging CLI output or credentials. The TCP probe sends no application data and closes immediately.

The owner subsequently reported `upgradeProbeState: "upgrade-accepted"`, `webSocketErrorName: "TypeError"`, and `closeCode: 1006` / `wasClean: false`. This indicates an abnormal close with no completed WebSocket close handshake; it does not by itself establish whether the client or server rejected the opening handshake. The diagnostics now observe safe Undici channel metadata for the exact loopback endpoint: whether an Origin header was sent, whether permessage-deflate was requested, an exposed HTTP response status, response compression classification, and request error name. A second raw probe now offers the same permessage-deflate extension as Node. Only fixed classifications are retained; raw request/response headers and bodies are not logged. JSON-RPC initialization remains untested. See [official App Server documentation](https://learn.chatgpt.com/docs/app-server), [listener implementation](https://github.com/openai/codex/blob/main/codex-rs/app-server-transport/src/transport/websocket.rs), [Node WebSocket API](https://github.com/openai/undici/blob/main/docs/docs/api/WebSocket.md), and [Undici diagnostics channels](https://github.com/nodejs/undici/blob/main/docs/docs/api/DiagnosticsChannel.md). Upstream behavior may differ from the installed CLI 0.160.0.

## Gate

Phase 0B passes only after the actual iPhone and installed app versions demonstrate a supported way to keep the App Server and local UI reachable, initialize the actual version's protocol, complete harmless authenticated inference with streamed events, interrupt and reconnect, and preserve security boundaries. Desktop and upstream simulator results do not substitute for that evidence.
