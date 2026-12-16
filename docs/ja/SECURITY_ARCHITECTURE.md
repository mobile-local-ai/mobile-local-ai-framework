# セキュリティアーキテクチャ

英語正本: [Security architecture](../SECURITY_ARCHITECTURE.md)

## iOS上の分離境界

iOSアプリのコンテナ境界、Codexのファイルシステム／ネットワークサンドボックス、承認ポリシーは別々の仕組みです。a-Shellのアプリコンテナ内にあるワークスペースを、Codexのサンドボックスが保護できない場合があります。CLI 0.160.0は、実機で`read-only`の制約を適用できず、推論開始前にエラーになることを確認しました。制限を黙って解除して続行してはいけません。

## 既定の安全動作

- `danger-full-access`を製品の既定値にしません。Phase 0でも、所有者の明示承認なしに使用しません。
- 承認ポリシーはサンドボックスの代わりになりません。
- ブラウザーにAI認証情報を置かず、ローカル通信にも認証とOrigin検証を適用します。
- JSON-RPCのサーバー要求は通知と分けて扱います。未対応要求、タイムアウト、ハンドラー失敗は拒否し、要求パラメーターを診断ログへ出しません。
- App Server固有の承認応答は、対象CLIが生成したスキーマを確認してから実装します。異なるバージョンの型を流用しません。
- ファイル操作は許可済みワークスペースに限定し、パストラバーサルとシンボリックリンクを検査します。

所有者からCLI 0.160.0生成型の一部が共有されました。`CommandExecutionRequestApprovalResponse`の`decision`には、`accept`、セッション中の継続許可、ポリシー変更、`decline`、`cancel`があります。`FileChangeRequestApprovalResponse`にも一回限りの許可、セッション中の継続許可、拒否、取消があります。最初の承認UIでは一回限りの`accept`と`decline`/`cancel`だけを提示し、セッション許可やポリシー変更は提示しません。ただし共有された抜粋には`ServerRequest.ts`がなく、正確な要求名とparams/responseの対応は未確認です。また権限要求に必要な`GrantedPermissionProfile`、`RequestPermissionProfile`、`PermissionGrantScope`も未共有のため、権限承認は拒否状態にします。

## 将来の隔離実験条件

所有者がPhase 0の限定実験を承認する場合も、秘密情報や無関係な個人プロジェクトのない使い捨てワークスペースを使います。GitHub/npmの書き込み資格情報を置かず、単純なテキスト応答から始めます。設定変更の範囲、復元方法、許可する操作を事前に明記します。これはアプリコンテナ内の他ファイルに対するOSレベルの隔離を保証しません。

## App Server待受の露出

診断ブリッジのBearer認証は、別ポートで待ち受けるCodex App ServerのWebSocketクライアントを認証しません。iPhoneではOriginなしのWebSocket Upgradeが0.160.0で受理されました。これはhandshakeの受理を示すだけで、別RPCクライアントの操作までは試していません。Windows CLI 0.144.6のhelpでは`--ws-auth`は非loopback待受向けです。現在の上流実装も非loopback待受にWebSocket認証を適用し、Originヘッダー付き要求を拒否しますが、インストール済みiPhone版の仕様とは限りません。[上流Issue #15141](https://github.com/openai/codex/issues/15141)と[待受実装](https://github.com/openai/codex/blob/main/codex-rs/app-server-transport/src/transport/websocket.rs)を参照してください。

CLI 0.160.0での実際の挙動と直接接続への対処が確定するまでは、ローカルプロセスに対して未認証の待受として扱います。loopback限定とブラウザーOrigin拒否は露出を減らしますが、認証ではありません。別TCP待受をなくすため、親プロセス管理の子プロセスpipe経由でApp Serverの`stdio://`を使う方式を検討します。ブラウザー向けの認証・Origin検証付きブリッジは維持し、実機で検証するまでは隔離できると主張しません。

## 現在の検証状態

Windows上のユニット／診断テストとiPhone上のApp Server接続・初期化・モデル一覧取得を確認済みです。iPhone上の推論はサンドボックス制約により未達です。承認UI、ファイル編集、再接続後の状態復元も未検証です。WindowsテストをiPhone実機の検証結果として扱いません。
