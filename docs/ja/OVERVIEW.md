# 技術概要（日本語）

英語正本: [Architecture](../ARCHITECTURE.md)、[Phase 0](../PHASE_0_VALIDATION.md)、[Roadmap](../ROADMAP.md)。

## 設計
iPhone上のa-ShellでCodex App Serverを動かし、PWAから認証付き通信で操作する構想。React/Ionic/TypeScript、npm workspacesを初期候補とする。AI推論は外部サービスを利用し得る。OSS単体で動作し、Proへの依存は禁止。通信方式・プロトコルは実機のhelpと生成スキーマで決定する。

## MVP
接続診断、AIチャット、ストリーミング、承認、セッション再開、中断、ファイル編集、差分、PWAプレビュー、Git基本操作。生成アプリはStudioと異なる隔離された実行環境で扱う。認証、Origin検証、作業ディレクトリ制限、秘密情報の非公開を必須とする。

## Phase 0
CLI 0.160.0起動、ChatGPTログイン、Node/npm/Python、lg2 helpのみ確認済み。App Server起動・実推論・安全なファイル編集・Safari/PWA通信・再接続・オフライン保存を順に検証する。iOSのバックグラウンド制約は未検証。認証や隔離を省いて成功扱いにしない。実機結果を記録し、成立後にFramework本体へ進む。

## 開発順序
診断→共通通信基盤→Studio Free→PWA生成→公開α→Pro自動化→公開/ホスティング→課金→広告→追加エージェント→ネイティブ製品化→Marketplace。日程は未確定。
