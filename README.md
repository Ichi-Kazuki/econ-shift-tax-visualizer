# 需要・供給シフトと税・価格規制 Visualizer

初級ミクロ経済学でつまずきやすい次の3点を、動くグラフで直感的に理解するための静的Webアプリです。

1. 需要・供給が同時にシフトしたとき、価格や数量が「不確定」になる場合がある理由
2. 課税によって、買い手価格と売り手価格の間に「税の楔」が生まれる理由
3. 価格上限・価格下限が拘束力を持ち、不足・余剰を生む仕組み

## 技術構成

- HTML / CSS / Vanilla JavaScript
- Cloudflare Workers Static Assets
- 公開対象: `public/`
- 外部API・フレームワーク・ビルド処理なし

このサイトは1ページの静的サイトです。SPAルーティングは使わないため、
`not_found_handling: "single-page-application"` は設定していません。

## ローカル確認

Node.js 20以降を用意し、依存関係をインストールします。

```bash
npm install
npm run dev
```

Wranglerが表示するローカルURLをブラウザで開いてください。
JavaScriptの構文だけを確認する場合は次を実行します。

```bash
npm test
```

pnpmを使う場合は、`pnpm install`、`pnpm dev`、`pnpm test` でも同じ操作ができます。

## ローカルからCloudflareへデプロイ

Cloudflareへログインした環境では、次のコマンドでデプロイできます。

```bash
npm run deploy
```

`wrangler.jsonc` の `assets.directory` に指定した `./public` が、そのまま公開されます。

## Cloudflare DashboardでGitHub連携

Cloudflare Workers Buildsを使うと、GitHubの本番ブランチへpushするたびに自動公開できます。

1. Cloudflare Dashboardの `Workers & Pages` を開きます。
2. `Create application` を選び、`Import a repository` の横にある `Get started` を選びます。
3. GitHubアカウントを接続し、このリポジトリを選びます。
4. Worker名を `econ-shift-tax-visualizer` にします。
5. Production branchに `main` を指定します。
6. Root directoryはリポジトリルート `/` のままにします。
7. Build commandは空欄にします。
8. Deploy commandに `npm run deploy` を指定します。
9. 設定を保存してデプロイします。

この構成ではフレームワークのビルドがないため、Build commandは不要です。
Wranglerは `package.json` のdevDependencyから使用されます。

## 公開ファイル

```text
public/
├── index.html
├── 404.html
├── _headers
└── assets/
    ├── css/
    │   └── style.css
    └── js/
        └── app.js
```

`index.html` のCSSとJavaScriptは相対パスで参照しているため、CloudflareのルートURLでも、
GitHub Pagesのリポジトリ名付きURLでも読み込める構成です。
