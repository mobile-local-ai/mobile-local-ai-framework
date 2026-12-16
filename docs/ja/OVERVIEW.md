# 技術概要（日本語）

英語正本: [Architecture](../ARCHITECTURE.md)、[Phase 0](../PHASE_0_VALIDATION.md)、[Roadmap](../ROADMAP.md)。

セキュリティ設計: [日本語](SECURITY_ARCHITECTURE.md) / [English](../SECURITY_ARCHITECTURE.md)。

## 設計
iPhone上のa-ShellでCodex App Serverを動かし、PWAから認証付き通信で操作する構想。React/Ionic/TypeScript、npm workspacesを初期候補とする。AI推論は外部サービスを利用し得る。OSS単体で動作し、Proへの依存は禁止。通信方式・プロトコルは実機のhelpと生成スキーマで決定する。

## MVP
接続診断、AIチャット、ストリーミング、承認、セッション再開、中断、ファイル編集、差分、PWAプレビュー、Git基本操作。生成アプリはStudioと異なる隔離された実行環境で扱う。認証、Origin検証、作業ディレクトリ制限、秘密情報の非公開を必須とする。

## Phase 0
CLI 0.160.0起動、ChatGPTログイン、Node/npm/Python、lg2 helpのみ確認済み。App Server起動・実推論・安全なファイル編集・Safari/PWA通信・再接続・オフライン保存を順に検証する。iOSのバックグラウンド制約は未検証。認証や隔離を省いて成功扱いにしない。実機結果を記録し、成立後にFramework本体へ進む。

Windows側ではCLI 0.144.6（iPhoneの申告版0.160.0より古い）、Node v24.18.0、npm 11.16.0、Python 3.12.10を確認。Windows版CLIのhelp確認とTS/JSON Schema生成は成功。生成スキーマはWindows CLI固有で、iPhone版の証拠ではない。依存のないnpm workspace、JSON-RPCクライアント、loopback診断画面を追加した。診断画面の実推論やセキュリティ否定試験は未実施。詳細な計画・根拠は[英語正本](../PHASE0_PLAN.md)と[検証記録](../PHASE_0_VALIDATION.md)を参照。

iPhoneのa-ShellでCodex CLI 0.160.0、Node v26.12.1、npm 11.20.0、Python 3.13.1+を確認。CLI 0.160.0のTS/JSON Schema生成とnpm workspace installが成功（脆弱性報告0件）。App Server起動とSafari通信はこれから。

iPhone上でnpm installは成功したが、Nodeの`spawn EBUSY`、Safariの`/readyz`応答待ち、a-Shellのバックグラウンド起動不可、CLIパッケージ不足によるdaemon起動不可を確認。App Serverとブリッジの同時実行方法は未解決で、Phase 0の実機ゲートはブロック中。詳細は[検証記録](../PHASE_0_VALIDATION.md)を参照。

WindowsでApp ServerへのWebSocket接続とinitialize、利用可能モデルへの切替、無害な実推論、4件のテキスト差分受信が成功した。これはデスクトップ結果のみ。iPhoneの手順は[日英併記の実機Runbook](../PHASE_0_DEVICE_RUNBOOK.md)を参照。

Phase 0の最新実機調査では、a-ShellのNode標準WebSocketがHTTP/1解析に必要なWebAssemblyを利用できず、`ERR_WEBASSEMBLY_NOT_SUPPORTED`で失敗することが分かりました。診断アプリを固定バージョンの`ws`クライアントへ切り替え、iPhoneでApp Server接続・初期化・モデル一覧取得に成功しました。一方、Codex CLIはiOSで`read-only`のファイル/ネットワーク制限を適用できず、最初の推論要求はturn開始前に失敗しました。明示承認なしに`danger-full-access`へ切り替えません。詳細と実機手順は[Phase 0検証記録](../PHASE_0_VALIDATION.md)と[Device Runbook](../PHASE_0_DEVICE_RUNBOOK.md)を参照してください。

## 開発順序
診断→共通通信基盤→Studio Free→PWA生成→公開α→Pro自動化→公開/ホスティング→課金→広告→追加エージェント→ネイティブ製品化→Marketplace。日程は未確定。
