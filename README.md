# 需要・供給シフトと税・価格規制 Visualizer

初級ミクロ経済学でつまずきやすい次の3点を、動くグラフで直感的に理解するための静的Webアプリです。

1. 需要・供給が同時にシフトしたとき、価格や数量が「不確定」になる場合がある理由
2. 課税によって、買い手価格と売り手価格の間に「税の楔」が生まれる理由
3. 価格上限・価格下限が拘束力を持ち、不足・余剰を生む仕組み

## 技術構成

- HTML / CSS / Vanilla JavaScript
- Cloudflare Workers Static Assets
- 外部API・ビルド処理なし

## ローカル開発

Node.js 20以降とpnpmを用意し、依存関係をインストールします。

```bash
pnpm install
pnpm dev
```

Wranglerが表示するローカルURLをブラウザで開いてください。JavaScriptの構文だけを確認する場合は次を実行します。

```bash
pnpm test
```

## Cloudflareへデプロイ

### ローカルからデプロイ

初回だけCloudflareへログインし、デプロイします。

```bash
pnpm wrangler login
pnpm deploy
```

CloudflareアカウントでWorkersのサブドメインが未設定の場合は、画面の案内に沿って設定してください。

### GitHub Actionsからデプロイ

`.github/workflows/deploy-cloudflare.yml` は手動実行にしてあります。GitHubリポジトリの
`Settings` → `Secrets and variables` → `Actions` に、次のRepository secretsを登録してください。

- `CLOUDFLARE_API_TOKEN`: 対象アカウントのWorkersを編集できる、権限を限定したAPIトークン
- `CLOUDFLARE_ACCOUNT_ID`: 対象CloudflareアカウントのID

登録後、GitHubの `Actions` → `Deploy to Cloudflare Workers` → `Run workflow` から公開できます。
APIトークンはリポジトリ内のファイルへ直接書かないでください。

## Cloudflare DashboardでGitHub連携する場合

Workers & PagesからGitHubリポジトリを接続する場合は、デプロイコマンドに
`pnpm deploy` を指定します。静的ファイルの場所は `wrangler.jsonc` の
`assets.directory`（`./public`）から自動的に読み込まれます。
