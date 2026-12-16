# Phase 0 device runbook

Keep services on `127.0.0.1`; never switch to `0.0.0.0` or the phone's LAN address. Do not paste or record authentication tokens. Record exact output, but redact account information, device identifiers, workspace paths and authorization URLs.

## English

### A. Record the installed environment

In a-Shell, run each command separately and record whether it exists and its output:

```sh
codex --version
node --version
npm --version
python3 --version
uname -a
help -l
internalbrowser --help
herdr --help
relay --help
```

Also record the iOS version in **Settings > General > About** and the exact app name/version shown in **Settings > a-Shell** or the App Store (full a-Shell or a-Shell mini). A missing command is a valid result. Upstream `master` documentation does not prove the installed release contains a feature.

Previously reported versions: Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0, Python 3.13.1+. Confirm again if the installed app changed.

### B. Isolate Node child-process behavior

Run the echo baseline first:

```sh
node -e 'const {spawn}=require("child_process"); const p=spawn("echo",["hello"]); p.stdout.on("data",d=>console.log(d.toString())); p.on("error",e=>console.error("spawn error",e.code)); p.on("close",c=>console.log("exit",c));'
```

Then run Codex version lookup:

```sh
node -e 'const {spawn}=require("child_process"); const p=spawn("codex",["--version"]); p.stdout.on("data",d=>console.log(d.toString())); p.stderr.on("data",d=>console.error(d.toString())); p.on("error",e=>console.error("spawn error",e.code)); p.on("close",c=>console.log("exit",c));'
```

Record each output, spawn error code, exit code and whether the prompt returned. These separate simple command dispatch from Codex startup; they do not test App Server. Current upstream describes one a-Shell child command at a time and an `EBUSY` response for another concurrent child. Stop on unexpected behavior; do not repeatedly launch processes.

### C. Test the internal browser loopback path

From the repository root, use `-e` dynamic import. Direct script-path invocation returned `node: command not found` on the current device, while `node -e` worked:

```sh
node -e 'import("./apps/diagnostics/src/internal-browser-probe.js").catch(e=>console.log("import error:",e.code,e.message))'
```

The probe binds to loopback only, serves a static page and `/readyz`, then invokes `internalbrowser`. It carries no credentials and has no file or shell API. The first device attempt opened a blank WebView because `internalbrowser` returned immediately and the initial probe then stopped its server. The probe now stays active after that child command returns. Record whether the page appears, whether `/readyz` shows `status: ok`, and whether swiping back returns to the terminal; press Ctrl+C there to stop the server. A spawn error (including `EBUSY` or `ENOENT`) is a probe result; stop and record it.

### D. Re-test App Server only after the probes

The iPhone's Codex CLI 0.160.0 successfully generated TypeScript and JSON Schema into `.phase0/schema-0.160.0`; those generated files are local and version-specific. To repeat after an update:

```sh
mkdir -p .phase0/schema-0.160.0
codex app-server generate-ts --out .phase0/schema-0.160.0
codex app-server generate-json-schema --out .phase0/schema-0.160.0
```

Try App Server in the foreground only when ready to capture the output:

```sh
codex app-server --listen ws://127.0.0.1:4174
```

Record all output and prompt behavior. A silent command is not evidence that a listener is ready. Stop with Ctrl+C. Previous attempt: Safari `http://127.0.0.1:4174/readyz` did not respond. That URL is not a validated App Server health endpoint and its failure does not identify whether startup or browser transport failed. Do not use `codex app-server daemon start`: the installed package reported it was incomplete. Do not attempt shell background syntax as a workaround.

### E. Combined browser, bridge and App Server experiment

The internal-browser-to-Node loopback request now returned `status: ok` on the iPhone. The owner also confirmed `node -e` can spawn `echo` and `codex --version`, and `typeof WebSocket` is `function`. However, `ChildProcess.kill()` on a `sleep 3` child threw `ENOSYS`; it exited naturally after about 3015 ms. Therefore Node cannot be assumed to stop a long-running Codex child.

To test the opt-in combined mode, set the environment and import the server directly. Do not use `npm run start`; its extra Node command layer previously caused `EBUSY`.

```sh
export APP_SERVER_OPEN_INTERNAL_BROWSER=1
node -e 'import("./apps/diagnostics/src/server.js").catch(e=>console.log("import error:",e.code,e.message))'
```

The mode serves the authenticated UI on loopback, opens `internalbrowser`, then spawns App Server after the browser command exits. Wait up to 30 seconds for **Connected and initialized**. If it connects, run one harmless inference and record streamed events plus the final status. Do not try file or shell actions. The Node bridge cannot stop a long-running App Server child with `p.kill()` on this device. After recording results (or if the server does not connect within 30 seconds), force-quit a-Shell from the iOS app switcher to stop the app and its commands. Reopen a-Shell afterward. This abrupt shutdown is limited to this disposable, read-only Phase 0 check.

The first combined iPhone attempt showed `Forbidden` during event polling. The request headers were not captured, so a missing or unaccepted `Origin` is the leading hypothesis, not a confirmed cause. The bridge now allows only authenticated `GET /api/events` requests without an Origin; it still rejects a missing/wrong bearer token, any untrusted Origin and all originless state-changing requests. Rejection logs disclose only whether Origin and bearer headers are missing/present/trusted; their values are never logged. Pull the latest commit before re-running.

The next run displayed repeated WebSocket failure/disconnect events, but terminal output had no spawn error or process-exit line. The latest diagnostic also reports `bridge/appServerState` (`spawned`, `error:CODE` or `exited:CODE`) and adds `tcpPortState` to `bridge/error`. `open` means TCP accepts a connection but the WebSocket step still fails; `ECONNREFUSED` means the port is not listening; an `error:CODE`/`exited:CODE` state identifies child startup failure or exit. The TCP probe sends no application data. Record the event lines from the UI before quitting a-Shell.

Latest device result: `appServerState: "spawned"`, `tcpPortState: "open"`, and repeated WebSocket failures. This proves only child spawn plus TCP reachability. Pull the latest change and repeat the same combined command; the first WebSocket failure now triggers one raw WebSocket Upgrade probe without an Origin header. Record `upgradeProbeState` (for example, `upgrade-accepted`, `http:403`, `http:400`, or `timeout`) from the UI. It logs only the status/result, not response headers or body. Then force-quit a-Shell as before. Upstream App Server documentation says `/healthz` and `/readyz` are HTTP endpoints and its WebSocket listener rejects requests with an Origin header, but that source may differ from installed CLI 0.160.0; the raw probe result is needed before choosing a cause.

Use **Copy diagnostics** to copy the displayed connection status and event log. If clipboard permission/API is unavailable in the installed browser, the UI exposes a selectable text box for manual copy. The copied data excludes the browser session credential; review the event content before sharing it.

Earlier result before the latest diagnosis: `upgradeProbeState: "upgrade-accepted"`, `upgradeCompressionState: "none"`, `webSocketErrorName: "TypeError"`, and `closeCode: 1006` / `wasClean: false`. Undici reported `ERR_WEBASSEMBLY_NOT_SUPPORTED`; details and the new client workaround are below.

Root cause identified by the latest device output: the built-in Node/Undici WebSocket fails with `ERR_WEBASSEMBLY_NOT_SUPPORTED` because HTTP/1 parsing requires WebAssembly, which this a-Shell environment does not provide. The diagnostics app now uses the pinned `ws` client (Node core HTTP/TCP; optional native accelerators are not installed) with compression disabled, while keeping the built-in self-test to record this runtime limitation. After pulling, run `npm install` to install the new locked dependency, then launch the diagnostic as above. The App Server connection through `ws` has not yet been tested on iPhone; report whether it reaches **Connected and initialized** and include `bridge/nodeBuiltInWebSocketProbe` for the self-test result.

Latest iPhone result: the `ws` client reached **Connected and initialized**, then `model/list` succeeded with six returned models. The built-in WebSocket self-test still reports the expected missing-WebAssembly limitation; this does not block the `ws` transport. The first inference attempt failed before a turn began because CLI 0.160.0 cannot enforce the requested `read-only` filesystem/network sandbox on iOS. The CLI error recommends `danger-full-access` within the signed host app sandbox or an executor that provides the requested sandbox; approval policy is independent. Stop here under the current least-privilege setting. Do not switch to `danger-full-access` until the owner explicitly authorizes its broader access. A suitable executor is an alternative if one becomes available. No inference, streaming, interrupt, file edit or reconnect test has passed on iPhone.

The diagnostic now includes a schema-limited approval panel. Command requests can be accepted once only when the command and working directory are both present. `writeStdin` and file-change requests are decline-only; unsupported requests are rejected. Desktop mock tests verify the protocol response shapes, but the real iPhone approval UI has not been exercised. After pulling, you may start the diagnostic to check that the UI and connection load; do not press **Start inference turn** while the iOS read-only sandbox error remains unresolved. Do not change sandbox or approval settings as part of this UI check.

The latest owner-provided result still failed at the iOS read-only sandbox check before a turn began. It also included account and installation metadata. Pull the latest revision before collecting or copying diagnostics again: the bridge now redacts common account, credential, device, environment and plan fields, and excludes URL query values from rejected-request logs. Do not repost old diagnostic output containing device/account identifiers.

### F. Record the evidence

Send the project owner only the redacted command results and installed app/iOS versions. Do not record tokens, account identifiers or full authorization URLs. No inference, approval, interrupt, Safari/PWA reconnect or background lifecycle test has passed on iPhone yet. A Windows pass is not iPhone evidence.

Do not open the development bridge to LAN, weaken Origin/auth checks, use `codex exec` as an App Server substitute, or test file/shell operations before the approved protocol flow is established. See [iPhone Runtime Host Research](IPHONE_RUNTIME_RESEARCH.md) for the Phase 0B matrix and upstream evidence.

## 日本語

サービスは`127.0.0.1`だけで待ち受け、`0.0.0.0`やiPhoneのLANアドレスへ変更しないでください。認証トークンを貼り付けたり記録したりしないでください。出力を記録する際は、アカウント情報、端末識別子、作業ディレクトリ、認証URLを伏せてください。

### A. インストール済み環境の確認

a-Shellでコマンドを1つずつ実行し、存在と出力を記録します。

```sh
codex --version
node --version
npm --version
python3 --version
uname -a
help -l
internalbrowser --help
herdr --help
relay --help
```

「設定 > 一般 > 情報」でiOSのバージョンを確認し、「設定 > a-Shell」またはApp Storeでアプリ名と正確なバージョン（通常版かminiか）も記録してください。コマンドが見つからない場合も有効な結果です。上流`master`の説明だけでは、インストール済みリリースに機能が含まれる証明になりません。

これまでの報告値はCodex CLI 0.160.0、Node v26.12.1、npm 11.20.0、Python 3.13.1+です。アプリを更新した場合は再確認してください。

### B. Node子プロセスの切り分け

先にechoの基準テストを実行します。

```sh
node -e 'const {spawn}=require("child_process"); const p=spawn("echo",["hello"]); p.stdout.on("data",d=>console.log(d.toString())); p.on("error",e=>console.error("spawn error",e.code)); p.on("close",c=>console.log("exit",c));'
```

続けてCodexのバージョン取得を実行します。

```sh
node -e 'const {spawn}=require("child_process"); const p=spawn("codex",["--version"]); p.stdout.on("data",d=>console.log(d.toString())); p.stderr.on("data",d=>console.error(d.toString())); p.on("error",e=>console.error("spawn error",e.code)); p.on("close",c=>console.log("exit",c));'
```

出力、spawnエラーコード、終了コード、プロンプト復帰の有無をそれぞれ記録します。これらは簡単なコマンド実行とCodex起動を切り分けるテストで、App Serverのテストではありません。現在の上流資料によると、a-Shellでは子コマンドを同時に1つだけ実行でき、同時起動で`EBUSY`となることがあります。想定外の挙動があれば繰り返し起動せず、結果を記録してください。

### C. 内蔵ブラウザのloopbackテスト

リポジトリのルートから実行します。

```sh
node -e 'import("./apps/diagnostics/src/internal-browser-probe.js").catch(e=>console.log("import error:",e.code,e.message))'
```

この診断はloopbackだけで待ち受け、静的ページと`/readyz`を提供してから`internalbrowser`を起動します。認証情報を含まず、ファイル操作やシェルAPIもありません。初回は`internalbrowser`がすぐ終了したため診断サーバーも停止し、空白ページになりました。修正後、実機の内蔵ブラウザから`/readyz`を開き、`{"status":"ok","host":"127.0.0.1","port":4175,"runtime":"node-internalbrowser-probe"}`を確認しました。loopback HTTP往復は実機で確認済みです。

### D. 上記テスト後にApp Serverを再確認

iPhoneのCodex CLI 0.160.0では、TypeScriptとJSON Schemaが`.phase0/schema-0.160.0`に生成できました。生成物はローカル限定かつCLI版固有です。更新後に再実行する場合は次のとおりです。

```sh
mkdir -p .phase0/schema-0.160.0
codex app-server generate-ts --out .phase0/schema-0.160.0
codex app-server generate-json-schema --out .phase0/schema-0.160.0
```

出力を記録できる状態でのみ、前景でApp Serverを試します。

```sh
codex app-server --listen ws://127.0.0.1:4174
```

表示内容とプロンプトの状態を記録してください。無出力でも待受成功とは限りません。前回はSafariで`http://127.0.0.1:4174/readyz`が応答しませんでした。このURLはApp Serverで検証済みのhealth endpointではなく、この失敗だけでは起動とブラウザ通信のどちらが原因か判断できません。インストール済みCLIは不完全パッケージというエラーを返すため、`codex app-server daemon start`は実行しないでください。シェルのバックグラウンド構文も回避策として使わないでください。

### E. ブラウザ・ブリッジ・App Serverの統合テスト

実機の内蔵ブラウザからNode loopbackへの通信は`status: ok`でした。また、`node -e`から`echo`と`codex --version`をspawnでき、両方終了コード0でした。`typeof WebSocket`は`function`です。一方、`sleep 3`の子に対する`ChildProcess.kill()`は`ENOSYS`となり、子は約3015 ms後に自然終了しました。Nodeから長時間のCodex子プロセスを終了できるとは仮定できません。

任意の統合モードを起動するには、次を実行します。余分なNodeコマンド層で`EBUSY`になるのを避けるため、`npm run start`は使わず直接Nodeから読み込みます。

```sh
export APP_SERVER_OPEN_INTERNAL_BROWSER=1
node -e 'import("./apps/diagnostics/src/server.js").catch(e=>console.log("import error:",e.code,e.message))'
```

loopbackの認証付きUIで**Connected and initialized**を待ちます。接続したら、無害な推論を1回だけ実行し、ストリーミングイベントと最終状態を記録してください。ファイル/シェル操作は行いません。30秒以内に接続できない場合、画面のエラーを記録します。App Server子プロセスは`p.kill()`で停止できないため、結果記録後（または30秒経過後）にiOSのアプリスイッチャーからa-Shellを上へスワイプして終了します。再度a-Shellを開いてください。この強制終了は読み取り専用のPhase 0実験に限定します。

初回実機テストではイベントpollingで`Forbidden`となりました。リクエストヘッダーは記録していないため、Originヘッダー欠落または許可されないOriginが有力な仮説で、確定原因ではありません。最新修正ではBearer認証済みの`GET /api/events`のみOriginなしを許可し、誤ったOrigin/認証情報や、Originなしの状態変更要求は引き続き拒否します。拒否ログにはOrigin/Bearerの状態だけを出し、値は記録しません。再実行前に最新版を`lg2 pull origin`してください。

次の試行ではWebSocket失敗/切断が繰り返されましたが、端末出力にspawnエラーやプロセス終了はありませんでした。最新診断は`bridge/appServerState`（`spawned`、`error:CODE`、`exited:CODE`）と、`bridge/error`内の`tcpPortState`も表示します。`open`ならTCP待受はありますがWebSocket段階の問題、`ECONNREFUSED`ならポート未待受、`error:CODE`/`exited:CODE`なら子プロセス起動失敗/終了を示します。TCP診断はアプリケーションデータを送りません。a-Shell終了前にUIイベント行を記録してください。

最新の実機結果は`appServerState: "spawned"`、`tcpPortState: "open"`、WebSocket失敗の繰り返しです。これは子プロセス起動とTCP到達性のみを確認した状態です。最新版を取得し、同じ統合コマンドを再実行してください。最初のWebSocket失敗時に、Originヘッダーを付けない生のWebSocket Upgrade診断を一度実行します。UIに表示される`upgradeProbeState`（例：`upgrade-accepted`、`http:403`、`http:400`、`timeout`）を記録してください。応答ヘッダーや本文は記録しません。その後は従来どおりa-Shellを強制終了してください。上流App Server資料には`/healthz`・`/readyz`がHTTP確認用であり、Origin付きWebSocket要求を拒否するとありますが、インストール済みCLI 0.160.0と異なる可能性があります。原因の判断には実機のUpgrade結果が必要です。

**Copy diagnostics**を押すと、接続状態と表示中のイベントログをコピーします。利用中のブラウザでクリップボードAPI/許可が利用できない場合は、手動コピー用の選択可能なテキスト欄を表示します。ブラウザーセッション認証情報はコピー対象外ですが、共有前にイベント内容を確認してください。

根本原因判明前の結果は`upgradeProbeState: "upgrade-accepted"`、`upgradeCompressionState: "none"`、`webSocketErrorName: "TypeError"`、`closeCode: 1006`・`wasClean: false`でした。Undici診断チャネルで`ERR_WEBASSEMBLY_NOT_SUPPORTED`の詳細が判明しました。新しい診断手順は以下を参照してください。

今回の出力で根本原因が判明しました。Node標準WebSocket（Undici）はHTTP/1解析にWebAssemblyを必要としますが、a-Shell環境で利用できず`ERR_WEBASSEMBLY_NOT_SUPPORTED`になっています。診断アプリの接続には、WebAssembly非依存でNode標準HTTP/TCPを使う固定バージョンの`ws`クライアントを採用し、圧縮を無効にしました（任意のネイティブ高速化モジュールは導入しません）。標準WebSocketの自己試験は実行環境の制約記録用として残しています。最新版をpullした後、`npm install`でlockfileに固定された依存を導入してから起動してください。`ws`によるApp Server接続はiPhone未検証です。**Connected and initialized**に到達するかと、自己試験イベント`bridge/nodeBuiltInWebSocketProbe`を共有してください。

最新のiPhone実機結果では`ws`クライアントで**Connected and initialized**に到達し、`model/list`から6件のモデルを取得しました。Node標準WebSocketの自己試験がWebAssembly不足で失敗するのは既知の制約であり、`ws`接続には影響していません。次に、初期入力の無害なプロンプトのまま**Start inference turn**を1回押してください。テキスト差分とturn完了/エラーを含むイベントをコピーして共有してください。端末installation ID、アカウントのプラン情報、認証情報は含めないでください。まだファイル変更の検証はしません。

その後の推論開始要求はturn開始前に失敗しました。CLI 0.160.0はiOSで指定された`read-only`のファイル/ネットワークサンドボックスを適用できないと報告しています。エラーは、署名済みhost app sandbox内の`danger-full-access`か、要求したサンドボックスを提供するexecutorを案内しています。approval policyは独立です。現在の最小権限設定のまま一旦停止し、所有者の明示的な承認なしに`danger-full-access`へ変更しないでください。対応executorが利用可能になれば代替手段になります。iPhoneで推論、ストリーミング、中断、ファイル編集、再接続はまだ成功していません。

### F. 結果の共有

診断アプリにスキーマで制限した承認パネルを追加しました。コマンド要求はコマンドと作業ディレクトリを表示できる場合に限り、一回だけ許可できます。`writeStdin`とファイル変更要求は拒否のみで、未対応要求も拒否します。プロトコル応答はデスクトップの模擬テストで確認しましたが、iPhone実機の承認UIは未検証です。最新版をpull後、UIと接続表示の確認までは可能です。iOSのread-onlyサンドボックス問題が解消するまでは**Start inference turn**を押さず、UI確認のためにsandbox/approval設定を変更しないでください。

最新の実機出力もturn開始前のread-only sandbox検証で停止しました。貼付内容にはアカウント・installation metadataも含まれていました。診断の再取得やコピーは最新revisionへ更新後に行ってください。ブリッジは一般的なアカウント、認証情報、端末、environment、plan項目をredactし、拒否ログにURL query値を残さないよう変更済みです。識別子を含む古い診断出力は再共有しないでください。

伏せ字にしたコマンド結果とアプリ/iOSのバージョンだけをプロジェクト担当者に共有してください。トークン、アカウント識別子、認証URL全体は記録しないでください。iPhoneでの推論、中断、Safari/PWA再接続、バックグラウンドライフサイクルの成功確認はまだありません。Windowsの成功をiPhoneの証拠として扱いません。

プロトコルフローが成立するまでは、開発ブリッジをLANに公開したり、Origin/認証チェックを弱めたり、App Serverの代わりに`codex exec`を使ったり、ファイル/シェル操作をテストしたりしないでください。Phase 0Bのテスト項目と上流資料は[ iPhone Runtime Host調査](IPHONE_RUNTIME_RESEARCH.md)を参照してください。
