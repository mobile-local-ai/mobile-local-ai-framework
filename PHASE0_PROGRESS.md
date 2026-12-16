# Phase 0 Progress Report

Last updated: 2026-12-16

## Executive status

**Phase 0 is blocked on iPhone process and browser transport feasibility. Do not start the full Studio implementation.** The Windows diagnostic path is implemented and passed desktop unit, security integration, App Server initialization, and a real harmless inference/streaming check. These results do not establish iPhone compatibility.

## Confirmed results

### Windows development environment

- Windows 10.0.26300, PowerShell 5.1
- Codex CLI 0.144.6; Node v24.18.0; npm 11.16.0; Python 3.12.10
- Installed CLI help confirms App Server stdio, Unix socket and experimental WebSocket transports, plus TypeScript and JSON Schema generation commands.
- Generated TypeScript bindings and JSON Schema using CLI 0.144.6. Those artifacts are version-specific and are not substitutes for the iPhone 0.160.0 schema.
- A local authenticated diagnostic bridge completed `initialize`, `model/list`, `thread/start`, a harmless real inference turn, streamed text deltas, and `turn/completed` using a model returned by `model/list`.
- `npm test`: 3 tests passed (2 JSON-RPC unit tests, 1 HTTP security integration test). No failures.

### iPhone / a-Shell

- User-reported environment: Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0, Python 3.13.1+.
- `codex app-server --help`, `generate-ts --help`, and `generate-json-schema --help` are available. CLI 0.160.0 TypeScript and JSON Schema generation succeeded; generated v1/v2 bindings were observed.
- `lg2 clone` and `lg2 pull origin` succeeded. Use `lg2` for Git operations in a-Shell.
- `npm install` in the repository succeeded: 2 packages added, 0 vulnerabilities.
- Starting the Node bridge failed with `child_process.spawn EBUSY` when it tried to launch Codex.
- `codex app-server daemon start` failed with: “this CLI has no complete local package”.
- Starting `codex app-server --listen ws://127.0.0.1:4174` in the foreground produced no console output. Safari's `http://127.0.0.1:4174/readyz` remained on a loading indicator and returned no response. Returning to a-Shell showed no server messages; Ctrl+C returned the prompt.
- `dash -c '... &'` did not return to the prompt. At the normal a-Shell prompt, a trailing `&` was passed to Codex and rejected as an unrecognized subcommand.
- The listener startup result is **inconclusive**: available evidence cannot distinguish listener failure, iOS process suspension, or loopback/browser transport failure. No iPhone inference or Safari/PWA round trip succeeded.

## Current implementation

- npm workspaces with no external runtime dependencies.
- Minimal JSON-RPC client with request correlation, notifications, timeouts and disconnect cleanup.
- Diagnostic UI/bridge bound to loopback, using exact Origin checks and an in-memory bearer secret. Only harmless read-only inference start and interrupt actions are exposed; no arbitrary shell or filesystem API exists.
- `APP_SERVER_EXTERNAL=1` mode avoids Node child-process spawning, but requires a separately running App Server. A supported way to run both on iPhone has not been found.
- a-Shell `newWindow` is iPad-only, so the two-window workaround does not apply to the iPhone.

## Gate status

| Gate | Status | Evidence |
| --- | --- | --- |
| Windows help/schema generation | Passed | CLI 0.144.6 help and generated artifacts |
| Windows App Server initialize | Passed | Real WebSocket round trip |
| Windows inference and streaming | Passed | Harmless real turn completed with streamed deltas |
| Unit and security integration tests | Passed | `npm test`, 3/3 |
| iPhone CLI 0.160.0 schema generation | Passed | User observed generated TS, JSON Schema and v1/v2 outputs |
| iPhone workspace setup | Passed | `npm install`, 0 vulnerabilities |
| iPhone App Server listener | Inconclusive | Foreground command silent; Safari `/readyz` did not respond |
| iPhone Safari/PWA authenticated bridge | Blocked | No supported concurrent App Server + Node process arrangement |
| iPhone inference, approvals, interrupt, reconnect | Not tested | Browser bridge did not connect |
| File boundary, background lifecycle, PWA persistence, lg2 commit | Not tested | Remain device gate items |

## Next engineering decision

Investigate a supported iPhone architecture that can keep the App Server and authenticated browser bridge available while Safari is foregrounded. Candidate directions must be verified against a-Shell/iOS capabilities before implementation. If no supported local arrangement exists, revise the product architecture before Phase 1; do not weaken origin/authentication or expose the listener to LAN as a workaround.

## Repository and issue tracking

- Snapshot base revision: `5b3d18d` (`docs: record blocked iPhone App Server transport`). This report summarizes that state; subsequent progress should update this file.
- Issues #1 and #2 record the App Server and browser transport blocker; Issue #3 remains open for iOS lifecycle, PWA persistence and `lg2` device validation.
- Detailed references: [implementation plan](PHASE0_PLAN.md), [validation record](docs/PHASE_0_VALIDATION.md), [device runbook](docs/PHASE_0_DEVICE_RUNBOOK.md), [architecture](docs/ARCHITECTURE.md).

---

# Phase 0 進捗報告（日本語）

更新日: 2026-12-16

## 現状

**iPhone上のプロセス実行とブラウザ通信の成立性が未確認のため、Phase 0はブロック中です。Studio本体の本格実装には進みません。** Windows版の診断経路は実装済みで、デスクトップ上の単体テスト、セキュリティ統合テスト、App Server初期化、無害な実推論とストリーミングに成功しました。これらはiPhone互換性の証拠ではありません。

## 確認済みの結果

### Windows開発環境

- Windows 10.0.26300、PowerShell 5.1
- Codex CLI 0.144.6、Node v24.18.0、npm 11.16.0、Python 3.12.10
- App Serverのhelpでstdio、Unix socket、実験的WebSocket、TypeScript/JSON Schema生成コマンドを確認。
- CLI 0.144.6からTypeScript bindingsとJSON Schemaを生成。CLIごとにスキーマが異なるため、iPhoneの0.160.0用スキーマの代用にはなりません。
- loopback上の認証付き診断ブリッジから`initialize`、`model/list`、`thread/start`を行い、無害な実推論、ストリーミング差分、`turn/completed`を確認。
- `npm test`: 3件成功（JSON-RPC単体2件、HTTPセキュリティ統合1件）、失敗なし。

### iPhone / a-Shell

- 申告された環境: Codex CLI 0.160.0、Node v26.12.1、npm 11.20.0、Python 3.13.1+。
- App Serverとスキーマ生成のhelpを確認。CLI 0.160.0のTypeScript/JSON Schema生成に成功し、v1/v2 bindingsを確認。
- a-ShellではGitの代わりに`lg2`を使用。`lg2 clone`と`lg2 pull origin`は成功。
- リポジトリ内の`npm install`は成功（2 packages、脆弱性報告0件）。
- Node診断ブリッジ起動時、Codex子プロセス生成で`child_process.spawn EBUSY`。
- `codex app-server daemon start`は「this CLI has no complete local package」で失敗。
- フォアグラウンドの`codex app-server --listen ws://127.0.0.1:4174`は無出力。Safariで`http://127.0.0.1:4174/readyz`を開くと読み込み中のまま応答なし。a-Shellへ戻っても出力はなく、Ctrl+Cでプロンプトに戻る。
- `dash -c '... &'`はプロンプトに戻らず、標準プロンプトの末尾`&`はCodexに渡されて未対応subcommandとなった。
- 待受の成否は**未確定**。待受失敗、iOSのプロセス一時停止、loopback/ブラウザ通信障害を現在の証拠から区別できません。iPhoneでの推論やSafari/PWA往復は成功していません。

## 現在の実装

- 外部ランタイム依存のないnpm workspaces。
- request相関、通知、timeout、切断処理を備えた最小JSON-RPCクライアント。
- loopback限定の診断UI/ブリッジ。厳密なOrigin検証とメモリ内Bearer secretを使用。公開操作は無害なread-only推論開始と中断のみで、任意shell/file APIはありません。
- `APP_SERVER_EXTERNAL=1`でNodeからApp Serverをspawnしないモードがありますが、別App Serverの起動が必要です。iPhoneで両プロセスを動かすサポート済み方式は未確認。
- a-Shellの`newWindow`はiPad向けのため、iPhoneの2ウィンドウ回避策には使えません。

## Phase 0ゲート

| 項目 | 状態 | 根拠 |
| --- | --- | --- |
| Windows help/schema生成 | 成功 | CLI 0.144.6でhelpと生成物を確認 |
| Windows App Server初期化 | 成功 | 実WebSocket通信 |
| Windows推論・streaming | 成功 | 無害な実turnと差分受信 |
| 単体・セキュリティ統合テスト | 成功 | `npm test`、3/3 |
| iPhone CLI 0.160.0 schema生成 | 成功 | TS、JSON Schema、v1/v2出力を実機で確認 |
| iPhone workspaceセットアップ | 成功 | `npm install`、脆弱性0件 |
| iPhone App Server待受 | 未確定 | foreground起動は無出力、Safari `/readyz`無応答 |
| iPhone Safari/PWA認証付き往復 | ブロック | App ServerとNodeを同時に動かす手段なし |
| iPhone推論・承認・中断・再接続 | 未検証 | Browser bridge未接続 |
| ファイル境界、バックグラウンド、PWA永続性、lg2 commit | 未検証 | 実機ゲートとして残存 |

## 次の技術判断

SafariをフォアグラウンドにしたままApp Serverと認証付きブリッジを利用できる、iPhoneでサポートされた構成を調査します。候補はa-Shell/iOSの実機能力を確認してから評価します。ローカル構成が成立しない場合はPhase 1へ進む前に製品アーキテクチャを見直します。回避のためOrigin/認証を弱めたり、LANへ公開したりしません。

## リポジトリとIssue

- 本報告の基準revision: `5b3d18d`（`docs: record blocked iPhone App Server transport`）。以後の進捗に合わせて本ファイルを更新。
- Issue #1・#2にApp Server/ブラウザ通信のブロッカーを記録。Issue #3はiOSライフサイクル、PWA永続性、`lg2`実機検証のため未完了。
- 詳細: [実装計画](PHASE0_PLAN.md)、[検証記録](docs/PHASE_0_VALIDATION.md)、[実機手順](docs/PHASE_0_DEVICE_RUNBOOK.md)、[アーキテクチャ](docs/ARCHITECTURE.md)。

## Phase 0B update — 2026-12-16

### Phase 0C security preparation — 2026-12-16

Implemented generic JSON-RPC server-request handling: server requests are distinct from notifications; unsupported requests, handler failures and unanswered requests are rejected; responses are single-use; pending requests are cleared on disconnect; rejection diagnostics omit request parameters. Added unit coverage for these paths. This is protocol-level fail-closed behavior only, not an App Server approval UI or a version-specific approval response.

Added bilingual security architecture docs. Recorded a separate local exposure concern: the browser bridge credential does not authenticate direct clients of the App Server WebSocket port. The iPhone's prior originless upgrade was accepted, but no second RPC client was tested. Windows CLI 0.144.6 help documents WebSocket auth for non-loopback listeners; iPhone CLI 0.160.0 auth options have not been inspected. Investigate `stdio://` over a parent-owned child pipe to avoid a standalone unauthenticated listener.

Latest desktop checks before the diagnostic-redaction follow-up: `npm.cmd test` passed 23/23 (8 JSON-RPC, 15 diagnostics); `git diff --check` passed. No permission setting was changed. Method-limited approval UI and desktop mock coverage are implemented; real iPhone approval, App Server direct-client exposure, safe executor/stdio transport, and remaining device checks are pending.

The owner supplied the 0.160.0 `ServerRequest.ts` union plus decision/response types. Added a method-limited approval panel: a command is eligible for one-shot acceptance only when command and cwd can be displayed; `writeStdin` and file changes are decline-only (file request params contain no target path list); unsupported permission/MCP/tool methods fail closed. The bridge keeps approval params in memory, does not copy them into diagnostics, and exposes them only via the authenticated, Origin-checked approval endpoint. Desktop mock App Server and policy tests cover accept, decline, invalid acceptance and unsupported permission request. Permission profile inner types and patch/exec-command response schemas are still absent and those methods remain unsupported. Real iPhone interaction remains untested.

Latest owner-provided device output reconfirmed App Server initialization and six visible models, then failed at the same iOS read-only sandbox configuration check. No inference response was produced. The pasted diagnostic included device installation and account/plan metadata; those values were deliberately not copied into this record. Added recursive diagnostic event redaction for credentials, account, device, environment and plan fields, plus tests that rejected-request query values are not recorded. Latest test count after redaction: 26/26 (8 JSON-RPC, 18 diagnostics). Fresh device output should be collected only after pulling this redaction change.

The project owner proposed investigating a-Shell `internalbrowser`, Node `child_process`, mini-only ShellWorkers and Herdr before concluding that iPhone hosting is infeasible. Official upstream documentation and maintainer discussion were reviewed. A loopback-only, credential-free internal-browser probe was added at `apps/diagnostics/src/internal-browser-probe.js`; the bilingual device runbook now separates command dispatch, browser rendering, listener behavior and App Server protocol tests. Research is recorded in `docs/IPHONE_RUNTIME_RESEARCH.md` and its Japanese companion. Proposed Runtime Host/UI Host separation is recorded in ADR 0002.

Important qualifications: current upstream Node documentation says only one child command can run at a time and another may return `EBUSY`; physical iPhone Node qualification cited upstream is for a-Shell mini, while full a-Shell physical integration is unverified. ShellWorkers and embedded Herdr are mini/iOS/build dependent, and neither guarantees unlimited background execution. Current App Store listings alone do not establish installed-device capability. These are upstream claims; none is an experiment performed on the owner's phone.

Device follow-up: the owner reports iOS 27.2 (iPhone18,5), Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0 and Python 3.13.1+. The catalogue includes `codex`, `internalbrowser`, `node` and `relay`, but not `herdr`. `node -e` works; `child_process` ran `echo` and `codex --version`, both exit 0. Direct script-path invocation returned `node: command not found`, while dynamic import from `node -e` worked. After fixing the probe lifecycle, internalbrowser loaded `/readyz` and returned `status: ok` from `127.0.0.1:4175`. `typeof WebSocket` is `function`. A `sleep 3` child test showed `ChildProcess.kill()` throws `ENOSYS`; the child exited naturally after about 3015 ms. The diagnostics server now supports opt-in internalbrowser launch before spawning App Server, avoiding simultaneous child dispatch. The combined mode, App Server startup and teardown remain untested on iPhone. Because child signaling is unavailable, the runbook says to force-quit a-Shell after the read-only test.

The owner verified the 0.160.0 generated `initialize`, `model/list`, `thread/start`, `turn/start` and `turn/interrupt` field sets and confirmed the generated `AskForApproval`, `SandboxMode` and `SandboxPolicy` types match the diagnostic's read-only values. First combined-mode attempt displayed `Forbidden`; the Start action said `App Server is not connected yet`. The UI event poll was rejected by the bridge before connection events could be shown. Request headers were not captured, so missing/unaccepted Origin is the leading hypothesis, not a confirmed cause; App Server startup status remains unknown. The bridge now allows only authenticated, read-only `GET /api/events` requests with no Origin header; requests with bad/missing credentials, untrusted Origin and originless mutations remain rejected. Rejection logs record only header state, never values. Desktop integration/security tests pass; device rerun remains pending.

The following run loaded the UI and returned repeated WebSocket failure/disconnect events. Terminal output showed the internalbrowser launch sequence with no spawn error or process-exit line. The listener state is still unknown. The bridge now reports the App Server child state and tests whether the App Server port accepts a loopback TCP connection after a WebSocket failure. This separates process startup, TCP listening and WebSocket handshake stages. The diagnostic sends no application data during the TCP probe.

### Device follow-up

The owner confirmed iOS 27.2 (iPhone18,5), Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0 and Python 3.13.1+. The command catalogue includes `codex`, `internalbrowser`, `node` and `relay`, but not `herdr`. `node -e` succeeded; Node `child_process` successfully ran `echo` and `codex --version`, both with exit status 0. Direct script-path invocation returned `node: command not found`, while `node -e` dynamic import of the probe did execute. The internal browser opened a blank WebView. Device output then showed `internalbrowser exited (0); stopping probe server.` The probe had a lifecycle bug: it closed the HTTP server when the `internalbrowser` command returned. The diagnostic now keeps the loopback listener alive after that return; the correction is pending another device run. This evidence narrows the previous `EBUSY` and browser issue but does not validate HTTP rendering, App Server or AI inference.

### 日本語補足

提案を受け、a-Shellの`internalbrowser`、Node `child_process`、mini版限定のShellWorkersとHerdrを上流資料で調査しました。認証情報を含まないloopback限定の内蔵ブラウザ診断を追加し、実機手順とADR 0002を更新しました。上流Node資料では子コマンドの同時実行は1つに制限され、次の起動が`EBUSY`になる場合があります。上流の実機iPhone検証はa-Shell miniを対象とし、通常版の実機統合は未検証とされています。ShellWorkers/Herdrはmini・iOS・ビルド条件に依存し、無制限のバックグラウンド動作も保証しません。これらは上流資料であり、利用者の端末での検証結果ではありません。

追加実機結果：iOS 27.2（iPhone18,5）、Codex CLI 0.160.0、Node v26.12.1、npm 11.20.0、Python 3.13.1+。コマンド一覧には`codex`、`internalbrowser`、`node`、`relay`があり、`herdr`はありません。`node -e`から`echo`と`codex --version`をそれぞれ終了コード0で起動できました。Nodeスクリプトパスの直接実行は`node: command not found`でしたが、`node -e`からの動的importは動作しました。診断のライフサイクルを修正した後、内蔵ブラウザから`127.0.0.1:4175/readyz`を開き、`status: ok`を実機確認しました。`typeof WebSocket`は`function`です。`sleep 3`子プロセスへの`ChildProcess.kill()`は`ENOSYS`となり、子は約3015 ms後に自然終了しました。診断サーバーに、内蔵ブラウザを先に開いてからApp Serverをspawnする任意モードを追加し、子プロセス同時実行を避けます。この統合モードの起動・終了はiPhone未検証です。子へのsignalが利用できないため、読み取り専用テスト後にa-Shellを強制終了する手順を記載しました。

利用者がCodex CLI 0.160.0から生成したスキーマで、`initialize`、`model/list`、`thread/start`、`turn/start`、`turn/interrupt`の項目と承認/サンドボックス型を確認し、診断コードのread-only値と一致しました。統合モード初回はUIに`Forbidden`、操作には`App Server is not connected yet`と表示されました。イベントpollingのGETがブリッジで拒否され、接続イベントを表示できませんでした。ヘッダーは取得していないため、Origin欠落/不一致は有力仮説ですが確定原因ではなく、App Server起動状態は不明です。Bearer認証済みでOriginヘッダーがない読み取り専用`GET /api/events`だけを許可し、Origin不一致、認証なし、Originなしの状態変更要求は拒否する修正を加えました。拒否ログにはヘッダーの状態だけを記録し値は残しません。デスクトップの統合/セキュリティテストは成功し、修正後のiPhone再試行が必要です。

次の試行ではUIからWebSocket失敗/切断イベントが繰り返し表示されました。a-Shell端末出力には内蔵ブラウザ起動順序が出て、spawnエラーやプロセス終了は表示されていません。待受状態はまだ不明です。ブリッジにApp Server子プロセス状態と、WebSocket失敗後のloopback TCP接続診断を追加しました。これでプロセス起動、TCP待受、WebSocket handshakeを切り分けます。TCP診断はアプリケーションデータを送りません。
