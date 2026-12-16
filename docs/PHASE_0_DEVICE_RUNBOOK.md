# Phase 0 device runbook

Use this on the iPhone in a-Shell after the project files are available in a-Shell's filesystem. Never paste or record authentication tokens. Keep both services on 127.0.0.1; do not replace it with `0.0.0.0` or the phone's LAN address.

## English

1. Record iOS version (`Settings > General > About`) and a-Shell version. The supplied a-Shell output already confirms Codex CLI 0.160.0, Node v26.12.1, npm 11.20.0, Python 3.13.1+, and that the App Server/schema help commands exist. In a-Shell, run the help and version commands if the environment changes:

   ```sh
   codex --version
   node --version
   npm --version
   python3 --version
   codex app-server --help
   codex app-server generate-ts --help
   codex app-server generate-json-schema --help
   ```

2. In the repository directory, generate version-specific protocol artifacts outside the tracked source tree and install the zero-dependency workspaces:

   ```sh
   mkdir -p .phase0/schema-0.160.0
   codex app-server generate-ts --out .phase0/schema-0.160.0
   codex app-server generate-json-schema --out .phase0/schema-0.160.0
   npm install
   ```

3. The initial Node launch failed with `spawn EBUSY`. Important: a-Shell only exposes its `newWindow` command on iPad, not iPhone. The diagnostic's external-server mode exists, but a way to keep both foreground processes running on iPhone has not been verified. First test the App Server by itself in the foreground:

   ```sh
   codex app-server --listen ws://127.0.0.1:4174
   ```

   Leave it in the foreground and switch to Safari on the same iPhone. Open `http://127.0.0.1:4174/readyz`; the expected response is `200 OK`. In the observed attempt, Safari stayed on a loading indicator and returned no response. Return to a-Shell and stop the server with Ctrl+C. This result is blocked/inconclusive: it does not prove the listener started or distinguish iOS suspension from transport failure. Do not claim the full diagnostic is ready until a supported way to run both processes has been demonstrated.

   Background launch attempts are not currently a workaround: `dash -c '... &'` did not return to the prompt, and a trailing `&` at the normal a-Shell prompt was passed to Codex as an argument. Managed daemon start is unavailable in the installed CLI package.

   The following external-server command is for a future validated multi-process arrangement; it is not yet an iPhone run step:

   ```sh
   cd ~/Documents/mobile-local-ai/mobile-local-ai-framework.git
   export APP_SERVER_EXTERNAL=1
   npm run start --workspace @mobile-local-ai/diagnostics
   ```

   When a supported process arrangement is available, it should report `http://127.0.0.1:4173`; open that URL in Safari on the same iPhone. The bridge connects to App Server at `127.0.0.1:4174`, initializes it, queries `model/list`, and displays server events.

4. Press **Start inference turn** once. Record whether text deltas arrive and whether the final status is `completed`. Test **Interrupt active turn** with a deliberately longer harmless request. Do not ask the agent to run commands or modify files in this initial pass.

5. In Safari, background and restore the tab, switch to a-Shell and back, then lock the screen briefly. Record disconnects and whether recovery works. Stop the server with Ctrl+C. Restart it and verify a new turn starts once. Test Home Screen installation only after Safari works.

6. Record exact command outputs and pass/fail in Issue #1. Record browser Origin/auth rejection and any suspend/reconnect behavior in Issues #2 and #3. Redact account details, workspace paths, tokens and authorization URLs. A desktop result is not iPhone evidence.

If App Server exits, Safari cannot load the loopback page, or a-Shell cannot spawn the process, copy the redacted error and stop; do not work around it by exposing a LAN listener.

## 日本語

プロジェクトをa-Shellから参照できる場所に用意してから実行します。認証トークンは貼り付けたり記録したりしないでください。両サービスは127.0.0.1だけで待ち受けます。`0.0.0.0`やiPhoneのLANアドレスへ変更しないでください。

1. iOS（設定 > 一般 > 情報）とa-Shellのバージョンを記録します。共有されたa-Shell出力ではCodex CLI 0.160.0、Node v26.12.1、npm 11.20.0、Python 3.13.1+、App Serverとスキーマ生成helpの存在を確認済みです。環境に変更があれば次を再実行します。

   ```sh
   codex --version
   node --version
   npm --version
   python3 --version
   codex app-server --help
   codex app-server generate-ts --help
   codex app-server generate-json-schema --help
   ```

2. リポジトリ内でCLIバージョン別のスキーマを生成し、依存のないworkspaceを準備します。

   ```sh
   mkdir -p .phase0/schema-0.160.0
   codex app-server generate-ts --out .phase0/schema-0.160.0
   codex app-server generate-json-schema --out .phase0/schema-0.160.0
   npm install
   ```

3. Node起動時に`spawn EBUSY`が発生しました。重要: a-Shellの`newWindow`はiPadのみで、iPhoneでは利用できません。外部App Serverモードは追加済みですが、iPhoneで2つのプロセスを並行動作させる方法は未検証です。まずApp Server単体をフォアグラウンドで試します。

   ```sh
   codex app-server --listen ws://127.0.0.1:4174
   ```

   フォアグラウンドのままSafariへ切り替え、同じiPhoneで`http://127.0.0.1:4174/readyz`を開きます。期待値は`200 OK`です。今回の実機試行ではSafariの読み込み表示が続き、応答はありませんでした。a-Shellに戻ってCtrl+Cで停止します。この結果だけでは、待受開始の成否やiOSによる一時停止と通信障害を区別できません。2プロセスを動かすサポート済み方式が実証されるまで、診断アプリ全体が動作したとは扱いません。

   バックグラウンド起動も現状では回避策になっていません。`dash -c '... &'`はプロンプトへ戻らず、a-Shell標準プロンプトでは末尾の`&`がCodex引数として渡されました。インストール済みCLIではmanaged daemonも起動できません。

   次の外部App Serverコマンドは、複数プロセス方式が検証できた後に使用するためのもので、現時点のiPhone手順ではありません。

   ```sh
   cd ~/Documents/mobile-local-ai/mobile-local-ai-framework.git
   export APP_SERVER_EXTERNAL=1
   npm run start --workspace @mobile-local-ai/diagnostics
   ```

   サポート済みのプロセス方式が確認された後、`http://127.0.0.1:4173`と表示されたら同じiPhoneのSafariで開きます。ブリッジは`127.0.0.1:4174`のApp Serverへ接続し、初期化と`model/list`取得後にイベントを表示します。

4. **Start inference turn**を一度押し、ストリーミング差分と最終状態`completed`を記録します。長めの無害な依頼で**Interrupt active turn**も試します。初回はコマンド実行やファイル変更を依頼しないでください。

5. Safariタブのバックグラウンド化・復帰、a-Shellへの切替、短時間の画面ロックを試し、切断と復帰の挙動を記録します。Ctrl+Cで停止し、再起動後にturnが一度だけ始まることを確認します。Safariで動作した後にホーム画面追加を試します。

6. 正確なコマンド出力と合否をIssue #1に記録します。Origin/認証拒否はIssue #2、停止・再接続はIssue #3に記録します。アカウント情報、作業場所、トークン、認証URLは伏せてください。デスクトップ結果をiPhone実機結果として扱わないでください。

App Serverが終了する、Safariでloopbackページを開けない、またはa-Shellからプロセスを起動できない場合は、伏せ字にしたエラーを記録して止めてください。回避のためLAN公開はしないでください。
