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

利用者のiPhoneでは、動的importが診断を開始し、`internalbrowser`は空白のWebViewを開いて終了コード0ですぐに戻りました。最初の診断実装は子コマンド終了を受けてHTTPサーバーを停止していました。この診断側のライフサイクル不具合を修正し、スワイプでターミナルへ戻ってCtrl+Cを押すまで待受を維持するようにしました。実機での修正版は未確認です。合格条件は内蔵ブラウザでページが表示され、`/readyz`が`ok`を返すことです。プロンプトと停止挙動も記録します。この診断はCodex App Serverを起動しません。

## 実機テスト項目

| テスト | コマンド・操作 | 個別に記録する内容 |
| --- | --- | --- |
| バージョンとコマンド一覧 | `codex --version`、`node --version`、`npm --version`、`python3 --version`、`help -l`、`uname -a` | 設定アプリのiOS版、設定/App Storeに表示されるa-Shell通常版/miniと版。アカウント・端末識別情報は記録しない。 |
| 子コマンド基準 | `node -e 'const {spawn}=require("node:child_process"); const p=spawn("echo",["hello"]); p.stdout.on("data",d=>console.log(d.toString())); p.on("error",e=>console.error(e.code)); p.on("close",c=>console.log("exit",c));'` | 出力、エラーコード、終了コード、プロンプト復帰の有無。 |
| Codex子起動 | 同じスクリプトで`spawn("codex",["--version"])`。stdout/stderr両方を記録。 | コマンド検索、EBUSY、Codex固有エラーを区別。 |
| 内蔵ブラウザ | 上記診断を実行してページを確認し、スワイプで戻る。 | 待受応答、ページ表示、プロンプト復帰、Ctrl+C動作。 |
| 候補コマンド | `internalbrowser --help`、`herdr --help`、`relay --help`を個別に実行。 | コマンドが無い場合も有用な結果。上流masterから対応済みと推定しない。 |
| App Server | `codex app-server --listen ws://127.0.0.1:4174` | プロセス出力とプロンプト状態を記録。無出力だけでは待受成功と見なさない。Ctrl+Cで停止。 |

各候補を個別に理解するまでは複数サーバーを同時起動しないでください。待受はloopbackに限定します。`codex exec`への置換、認証/Origin検証の無効化、LAN待受、URLへの秘密情報埋め込みは禁止です。今後App ServerをUI接続する場合は、CLI版ごとの生成スキーマを使用し、初期化、推論、ストリーミング、中断、再接続を分けて記録します。

## 現在の結果

従来のiPhone報告では、Codex CLI 0.160.0のスキーマ生成と`npm install`は成功しました。Codex起動を伴うNodeブリッジは`EBUSY`、App Server単独の前景起動とSafari `/readyz`は応答なし、daemon startは不完全なローカルパッケージというエラーでした。これらの結果だけでは待受失敗、アプリ停止、ブラウザ通信を区別できません。上記候補テストの新しい実機結果は未報告です。

## 完了ゲート

Phase 0Bの合格には、実際のiPhoneとインストール済みアプリでApp ServerとローカルUIを到達可能に保つ手段を実証し、実バージョンのプロトコル初期化、認証済みの無害な推論とストリーミング、中断・再接続、セキュリティ境界を確認する必要があります。Desktopと上流Simulatorの結果は実機証拠の代わりになりません。
