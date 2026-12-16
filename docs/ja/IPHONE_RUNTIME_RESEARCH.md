# iPhone Runtime Host調査（Phase 0B）

状態：調査中（2026-12-16）。英語文書を正本とします。iPhone上のいずれの候補も成立ゲートを通過していません。

## 判断

Codex App Serverを主要なエージェントインターフェースとして維持し、Studio本体の実装は引き続きゲートで止めます。製品のLocal-first方針は変えず、Runtime HostとUI Hostの境界を調査します。StudioのUIホスト候補はa-Shell内蔵ブラウザ、Safari、インストール済みPWA、Capacitor、Electronです。生成したユーザーアプリはStudioのUIホストから独立させます。これは設計候補であり、実証済みの実装ではありません。

## 根拠と未確認事項

| 候補 | 上流資料の根拠 | 利用者のiPhoneで未確認の事項 |
| --- | --- | --- |
| `internalbrowser` | a-Shell開発者は、WebViewをa-Shellのウインドウ内で開き、表示中もサーバーを動作させる用途を説明しています。Safariを使う場合は両アプリを前面に保つ必要があるとも説明しています。[Issue #707](https://github.com/holzschu/a-shell/issues/707) | インストール済みアプリの対応状況、Node HTTPサーバーとの往復、Codexの応答性、WebSocket・推論・再接続。 |
| Node `child_process` | 現在の上流NodeポートはOSの`fork`ではなく`ios_system`経由でa-Shellコマンドを実行します。同時に実行できる子コマンドは1つで、2つ目は`EBUSY`となることがあります。detached、IPC/fork、任意実行ファイル、子へのsignalは非対応です。上流にはa-Shell mini 2.2.2での実機iPhoneテスト記録がありますが、通常版の実機テストは未実施と記載されています。[Node README](https://github.com/holzschu/a-shell/blob/master/node/README.md) | インストール済み版にこのNode実装があるか、`echo`と`codex --version`のspawn結果、Codex起動と終了処理。 |
| ShellWorkers | 現在の上流READMEではiOS 26以降のa-Shell mini向けに最大10個の非UI Worker拡張を記載しています。アプリビルド・設定・Worker数に依存します。端末メモリ、バックグラウンド動作、App Store審査は別途検証が必要です。[a-Shell README](https://github.com/holzschu/a-shell) | リリース済みアプリでの提供状況、利用者がコマンドをWorkerへ割り当てる方法、Worker内Codexの可用性、サーバー寿命。`ashell_pane_spawn`はアプリ向けAPIであり、シェルから直接使えるとは限りません。 |
| 組み込みHerdr | 上流資料ではminiに組み込まれ、各ペインがWorker内でシェルを動かします。同時に組み込めるHerdrは1つで、detachedサーバーやデスクトップIPCはありません。実機とバックグラウンド動作は未認定です。[Herdr README](https://github.com/holzschu/a-shell/blob/master/Herdr/README.md) | インストール版での提供、コマンドヘルプ、複数ペインでの同時実行、App Serverプロトコルとブラウザ動作。 |
| `relay` | 上流はトークン・任意の相互TLS付きリモートコマンド実行を提供しますが、アプリ権限で実行し、コマンドは直列で、実行タイムアウトやクライアントキャンセルがありません。バックグラウンド時間も増えません。[a-Shell README](https://github.com/holzschu/a-shell) | ローカルブラウザブリッジ候補としては優先しません。未認証シェルAPIとして公開・採用しないでください。 |

App Storeの現在の掲載は通常版a-Shell 2.4.0、mini 2.3.2です。ただし、利用者のインストール版や、上流`master`の機能がリリース版に含まれるかは確定しません。[a-Shell App Store](https://apps.apple.com/us/app/a-shell/id1473805438)、[a-Shell mini App Store](https://apps.apple.com/ca/app/a-shell-mini/id1543537943)

## 実機診断

`apps/diagnostics/src/internal-browser-probe.js`は`127.0.0.1`だけに待ち受け、認証情報を含まない静的ページと`/readyz`を提供してから、`internalbrowser`を開きます。ファイル操作、シェルAPI、Codex、認証エンドポイントはありません。a-ShellのNode子プロセス制約により`EBUSY`となる場合は、プロトコルではなくランタイム結果として記録します。

a-Shellでリポジトリルートから`-e`動的importで実行します。実機のNodeでは`node -e`は動作しましたが、スクリプトパスを直接指定すると`node: command not found`になりました。

```sh
node -e 'import("./apps/diagnostics/src/internal-browser-probe.js").catch(e=>console.log("import error:",e.code,e.message))'
```

利用者のiPhoneでは、動的importが診断を開始し、`internalbrowser`は空白のWebViewを開いて終了コード0ですぐに戻りました。最初の診断実装は子コマンド終了を受けてHTTPサーバーを停止していました。この不具合を直した後、内蔵ブラウザで`/readyz`を表示し、`{"status":"ok","host":"127.0.0.1","port":4175,"runtime":"node-internalbrowser-probe"}`を確認できました。内蔵ブラウザとloopback HTTPの実機往復は確認済みです。この診断はCodex App Serverを起動しません。

利用者の実機ではNode `child_process`から`echo`と`codex --version`を起動でき（両方終了コード0）、`typeof WebSocket`は`function`でした。一方、`sleep 3`子プロセスへの`ChildProcess.kill()`は`ENOSYS`を投げ、子プロセスは約3015 ms後に自然終了しました。a-Shellの子プロセスをNodeから終了できると仮定しないでください。以下の統合診断では、無害なturn完了後にiOSのアプリスイッチャーからa-Shellを終了し、ローカルのNode/Codexプロセスを停止します。ファイル操作や破壊的な操作は行いません。

### 内蔵ブラウザとApp Serverの統合診断

`apps/diagnostics/src/server.js`に、`APP_SERVER_OPEN_INTERNAL_BROWSER=1`の任意モードを追加しました。認証付きloopback UIを起動し、`internalbrowser`を開き、そのコマンドが戻った後にApp Serverを起動します。`child_process`を2つ同時に起動しない順序です。子プロセス停止問題は解決していません。この端末では`ChildProcess.kill()`が`ENOSYS`となるため、結果記録後はiOSアプリスイッチャーからa-Shellを強制終了してください。これはPhase 0実験用で、本番のライフサイクル設計ではありません。

```sh
export APP_SERVER_OPEN_INTERNAL_BROWSER=1
node -e 'import("./apps/diagnostics/src/server.js").catch(e=>console.log("import error:",e.code,e.message))'
```

表示された**Phase 0 diagnostics**で、**Connected and initialized**を待ち、無害な推論を1回だけ開始します。ストリーミングと終了状態を記録し、ファイル/シェル操作は実施しないでください。30秒以内に接続しない場合はUI/serverのログを記録してからa-Shellを強制終了します。従来の`npm run start`は余分なNodeコマンド層があり、bridgeからCodexをspawnすると`EBUSY`になったため、実機コマンドには使用しません。

## 実機テスト項目

| テスト | コマンド・操作 | 個別に記録する内容 |
| --- | --- | --- |
| バージョンとコマンド一覧 | `codex --version`、`node --version`、`npm --version`、`python3 --version`、`help -l`、`uname -a` | 設定アプリのiOS版、設定/App Storeに表示されるa-Shell通常版/miniと版。アカウント・端末識別情報は記録しない。 |
| 子コマンド基準 | `node -e 'const {spawn}=require("child_process"); const p=spawn("echo",["hello"]); p.stdout.on("data",d=>console.log(d.toString())); p.on("error",e=>console.error(e.code)); p.on("close",c=>console.log("exit",c));'` | 出力、エラーコード、終了コード、プロンプト復帰の有無。 |
| Codex子起動 | 同じスクリプトで`spawn("codex",["--version"])`。stdout/stderr両方を記録。 | コマンド検索、EBUSY、Codex固有エラーを区別。 |
| 内蔵ブラウザ | 上記診断を実行してページを確認し、スワイプで戻る。 | 待受応答、ページ表示、プロンプト復帰、停止挙動。 |
| 候補コマンド | `internalbrowser --help`、`herdr --help`、`relay --help`を個別に実行。 | コマンドが無い場合も有用な結果。上流masterから対応済みと推定しない。 |
| App Server UI統合 | 上記の統合モードを実行。 | 初期化、無害な推論、ストリーミング、終了状態。子`kill()`が`ENOSYS`のためiOSアプリスイッチャーからa-Shellを終了。 |

待受はloopbackに限定します。`codex exec`への置換、認証/Origin検証の無効化、LAN待受、URLへの秘密情報埋め込みは禁止です。CLI版ごとの生成スキーマを使い、初期化、推論、ストリーミング、中断、再接続を分けて記録します。

## 現在の結果

以前の記録では、Codex CLI 0.160.0のスキーマ生成と`npm install`は成功し、`npm run start`は`EBUSY`、App Server前景起動とSafari `/readyz`は無応答、daemon startは不完全なローカルパッケージというエラーでした。新たな実機テストでNodeのeval、逐次echo/Codex子起動、Node WebSocket、内蔵ブラウザからloopback HTTPへの往復を確認しました。現在、実機で分かった実行時制約は子`kill()`が`ENOSYS`になることです。統合ブリッジ/App Serverモードを実装し、起動順をデスクトップのユニットテストで確認しましたが、iPhoneでは未実行です。

iPhoneで統合モードを初回実行すると、診断UIに`Forbidden`が表示され、操作では`App Server is not connected yet`となりました。これはApp Server起動失敗の証拠ではありません。接続イベントを表示する前段の読み取り専用`GET /api/events`が拒否されていました。リクエストヘッダーは取得できていないため、Origin欠落または許可されないOriginが原因というのは有力仮説で、確定原因ではありません。修正後は高エントロピーBearer tokenが正しい場合に限り、Originヘッダーのない当該読み取りGETを許可します。Origin不一致、tokenなし、Originのない状態変更要求は引き続き拒否します。拒否ログにはOriginとBearerヘッダーが欠落/存在/信頼済みかのみを記録し、値やOrigin文字列は記録しません。統合テストで各条件を確認しました。次の実機再試行でブラウザpollingとApp Server接続・初期化を切り分けます。

次の実機試行ではUIが表示され、`WebSocket connection failed`と`Disconnected; reconnecting`が繰り返されました。a-Shellのログにはinternalbrowser終了とApp Server起動開始が出ており、spawnエラーやプロセス終了ログはありませんでした。ただし、これだけではApp ServerがWebSocketポートを待ち受けた証拠になりません。ブリッジはApp Server子プロセスの状態と、WebSocketエラー時の4174番TCP到達性をUIイベントに記録するようにしました。`tcpPortState: "open"`はTCP待受あり・WebSocket側要調査、`ECONNREFUSED`は待受に到達できない状態です。`appServerState`でspawnエラーや終了コードを確認できます。CLI出力や認証情報は記録しません。このTCP診断はアプリケーションデータを送信せず、接続後すぐ閉じます。

その後、実機から`appServerState: "spawned"`、`tcpPortState: "open"`、`upgradeProbeState: "upgrade-accepted"`、`webSocketErrorName: "TypeError"`、`closeCode: 1006`・`wasClean: false`が報告されました。これは正常なWebSocket Closeハンドシェイクを完了しない異常切断を示しますが、クライアント/サーバーどちらが開始時のハンドシェイクを拒否したかは確定しません。診断には対象loopback接続についてUndici診断チャネルの安全なメタデータ（Originヘッダー送信有無、permessage-deflate要求有無、取得できたHTTP応答ステータス、応答圧縮方式の分類、リクエストエラー名）を追加します。2つ目の生UpgradeプローブもNodeと同じpermessage-deflate拡張を要求します。固定の分類値のみを保存し、生の要求/応答ヘッダーや本文は記録しません。JSON-RPC初期化は未検証です。[公式App Server資料](https://learn.chatgpt.com/docs/app-server)・[listener実装](https://github.com/openai/codex/blob/main/codex-rs/app-server-transport/src/transport/websocket.rs)・[Node WebSocket API](https://github.com/openai/undici/blob/main/docs/docs/api/WebSocket.md)・[Undici診断チャネル](https://github.com/nodejs/undici/blob/main/docs/docs/api/DiagnosticsChannel.md)。上流の挙動がインストール済みCLI 0.160.0と異なる可能性があります。

## 完了ゲート

Phase 0Bの合格には、実際のiPhoneとインストール済みアプリでApp ServerとローカルUIを到達可能に保つ手段を実証し、実バージョンのプロトコル初期化、認証済みの無害な推論とストリーミング、中断・再接続、セキュリティ境界を確認する必要があります。Desktopと上流Simulatorの結果は実機証拠の代わりになりません。
