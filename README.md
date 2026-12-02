# 家計管理アプリ (Kakeibo)

個人用のシンプルな家計管理PWA。

## 特徴

- **支払い方法とお金の実体（資金）を分離**して管理
  - チャージ式（nanaco/Suica）への入金を振替として正確に扱える
  - クレカ払いは、使った時点で引き落とし先（銀行口座）から減算
  - 楽天ペイなどは、チャージ残高を優先して使い、不足分だけ連携口座から引く
- **クラウド同期**：Firebase Auth（Googleログイン）+ Firestore で端末間同期
- **PWA**：ホーム画面にインストールして使える
- カテゴリ別・資金別・支払い方法別・月別/年別の集計、予算、繰り返し取引、よく使う（プリセット）
- **会計モデルは append-only**：編集＝差し替え・削除＝void で履歴を破壊しない。実残高との辻褄合わせ（残高調整）も可能

## 技術スタック

- React + Vite + TypeScript
- Firebase Auth / Firestore
- CSS Modules
- vite-plugin-pwa
- Vitest（ドメインロジックの受入テスト）

## 開発

```bash
npm install
npm run dev     # 開発サーバ
npm test        # テスト（src/core の受入テスト）
npm run build   # 本番ビルド
```

## ドキュメント

| ドキュメント | 内容 |
|---|---|
| [`CLAUDE.md`](./CLAUDE.md) | プロダクト仕様（何を作るか）＋ AI向け作業指示 |
| [`docs/architecture.md`](./docs/architecture.md) | 実装の構造（どう組まれているか：画面一覧・機能一覧・レイヤー構成・データフロー・セキュリティモデル） |
| [`docs/money-design.md`](./docs/money-design.md) | お金の会計モデルの設計思想（なぜそう作るか：append-only・残高アンカー・辻褄合わせ） |

## データモデル概要

| 概念 | 説明 |
|---|---|
| 資金 (Fund) | 実際に残高を持つもの（現金・銀行口座・プリペイド等） |
| 支払い方法 (PaymentMethod) | 「どの資金から引くか」の参照。お金は持たない |
| 取引 (Txn) | 収入 / 支出 / 振替 / 残高調整。支出は按分内訳(deductions)を保存 |

残高は取引から都度計算（キャッシュなし）。調整レコードの宣言残高を基準点（アンカー）に、それ以降の取引を積み上げて算出する。詳細は [`docs/money-design.md`](./docs/money-design.md)。

## コード構成

- `src/core/` — UI非依存のドメインロジック（`balance` / `aggregation` / `deductions` / `txn` / `types`、`logic.ts` は集約窓口）とその受入テスト
- `src/data/` — Firestore アクセス（エンティティごとに分割、`db.ts` は集約窓口）
- `src/components/` — Atomic Design（atoms / molecules / organisms / pages / layout）
- `src/hooks/` — `useAppData` ほか
