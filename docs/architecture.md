# アーキテクチャ概要

このドキュメントは「**どう作られているか**」を、画面・機能・レイヤーの観点で俯瞰する開発者向けの地図です。

> **ドキュメントの役割分担**
> - [`CLAUDE.md`](../CLAUDE.md) … プロダクト仕様（**何を**作るか）
> - [`docs/money-design.md`](./money-design.md) … 会計モデルの設計思想（**なぜ**そう作るか）
> - このファイル … 実装の構造（**どう**組まれているか：画面・機能・レイヤー）

---

## 1. 全体像（レイヤー構成）

```
┌──────────────────────────────────────────────┐
│  components/ … UI（React, CSS Modules）         │  画面・部品
│    pages / organisms / molecules / atoms       │
│    layout（BottomNav 等）                       │
└───────────────┬───────────────┬────────────────┘
                │               │
         (状態を購読)        (純粋計算を呼ぶ)
                │               │
┌───────────────▼──────┐ ┌──────▼───────────────┐
│  hooks/              │ │  core/                │
│    useAppData        │ │    ドメインロジック      │
│    （全画面で1つの    │ │    （UI非依存・純粋関数） │
│      データを共有）    │ │    types / balance /  │
│                      │ │    deductions /       │
│                      │ │    aggregation / txn  │
└───────────┬──────────┘ └──────────▲────────────┘
            │                       │
      (読み書き)              (型・算出を利用)
            │                       │
┌───────────▼───────────────────────┴────────────┐
│  data/ … Firestore アクセス（エンティティ別）       │
│    firebase（初期化）/ firestore（パス解決）        │
│    funds / paymentMethods / categories /         │
│    transactions / budgets / presets / recurring  │
└───────────────┬──────────────────────────────────┘
                │
        ┌───────▼────────┐
        │  Firebase      │  Auth（Googleログイン）
        │  Auth+Firestore│  Firestore（users/{uid}/kakeibo_*）
        └────────────────┘
```

**依存の向き（重要）**

| レイヤー | 責務 | 依存先 |
|---|---|---|
| `core/` | お金の計算・型。UIもFirebaseも知らない**純粋ロジック** | なし（最下層） |
| `data/` | Firestore の読み書き。コレクションパスの解決 | `firebase`, `core/types` |
| `hooks/` | 取得済みデータを全画面へ供給（単一ソース） | `data/`, `core/` |
| `components/` | 画面・UI。状態は hooks から購読、計算は core を呼ぶ | `hooks/`, `core/`, `data/`（書き込み時） |

`core/` が何にも依存しないため、**ロジックだけを Vitest で単体検証**できる（`src/core/*.test.ts`）。これがこの設計の肝。

---

## 2. 画面一覧（ルーティング）

ルーティングは `react-router-dom`（**HashRouter**）。URL が画面状態の正であり、**ブラウザ/PWAの戻る・進むが機能**する。画面内の切替（タブやビュー）はクエリに保持され、戻ると復元される。

| ルート | 画面 | 概要 | URLに保持する状態 |
|---|---|---|---|
| （認証前） | ログイン | Googleサインイン。未認証時は Router の外で表示 | — |
| `/balance` | 残高（ホーム） | 今月の収支、予算進捗、資金残高一覧。残高タップで調整シート | なし（調整シートはローカル） |
| `/history` | 履歴 | 日別/月別/年別で取引一覧。行タップで詳細シート（編集・削除） | `view`（calendar/list/year）, `y`, `m`, `txn`（詳細を開く一時トリガ） |
| `/input` | 入力 | 支出/収入/振替の記録。数字キーパッド、按分プレビュー、よく使う | `edit`（編集対象の取引id。無ければ新規） |
| `/analytics` | 集計 | 月別/カテゴリ別/資金別/方法別の集計。カテゴリ行タップで該当取引の履歴詳細へ | `period`（month/year）, `y`, `m`, `view`（monthly/category/fund/method）, `ctype`（income/expense） |
| `/settings` | 設定 | 資金/方法/カテゴリ/予算/繰返/よく使う の管理。ログアウト | `seg`（表示中セグメント） |
| `*` | — | 不明なパスは `/balance` へリダイレクト | — |

**ナビゲーションの設計**
- 画面内のトグル・月送りは `replace`（履歴を汚さない）。ページ間遷移は `push`（戻る対象になる）。
- 例：集計でカテゴリを開く → 項目タップ → `/history?...&txn=<id>` へ `push` → 履歴の詳細シートが開く → **戻る**で、見ていた集計（期間・ビュー）が復元される。
- `?txn` は履歴側で消費したら即クエリから除去し、再マウント時に誤って再オープンしないようにしている。

下部ナビ（`BottomNav`）は5項目（残高・履歴・[入力]・集計・設定）。中央が入力ボタン。`useLocation` の `pathname` でアクティブ表示を判定する。

---

## 3. 機能一覧

| 分類 | 機能 |
|---|---|
| 記録 | 支出 / 収入 / 振替の入力。カスタム数字キーパッド。1件に複数明細（合算）。日付・メモ |
| 按分 | chargeFirst の支払い方法で、入力時点の残高を元に primary→fallback へ按分し、内訳を取引に固定保存。入力画面でプレビュー |
| 編集・削除 | append-only。編集＝旧を `superseded` にして新レコードで差し替え、削除＝`voided`。履歴は破壊しない |
| 残高 | 資金ごとの残高を取引から都度算出。残高調整（実残高との辻褄合わせ＝アンカー）。総資産 |
| 集計 | 月別収支 / カテゴリ別（ロールアップ・構成比・ドーナツ） / 資金別（入・出・残高） / 方法別。月・年の切替と前後ナビ |
| 予算 | 支出カテゴリ（大/小）ごとの月予算。ホームと入力画面で残り予算を表示 |
| 繰り返し | 毎月自動登録する取引テンプレート（家賃・給与など）。起動時に未実行分を実行 |
| よく使う | 支払い方法＋カテゴリ(＋金額)のプリセット。入力画面で1タップ適用 |
| 同期・PWA | Firebase によるクラウド保存で端末間同期。ホーム画面インストール。オフラインキャッシュ（Firestore 永続キャッシュ＋SW） |

---

## 4. レイヤー詳細

### 4.1 `core/` — ドメインロジック（UI非依存・純粋）
お金の「正しさ」を一手に引き受ける層。副作用なし、React も Firebase も import しない。

- `types.ts` — **型の正本**。`Fund` / `PaymentMethod` / `Category` / `Txn`（discriminated union: income/expense/transfer/adjustment）/ `Budget` / `Preset` / `RecurringTxn`。append-only 用の `status`（active/superseded/voided）等もここ。
- `txn.ts` — 有効な取引の判定・抽出（`isActiveTxn` / `getActiveTransactions`）。superseded/voided を除外。
- `balance.ts` — 残高算出（初期残高＋収入＋振替in−振替out−支出の資金引き分、調整アンカー考慮）。資金別・総資産。
- `deductions.ts` — 支出の按分計算（`computeDeductions`）。chargeFirst の primary優先→不足fallback。
- `aggregation.ts` — 期間集計（収入/支出合計、カテゴリ別・方法別、資金別フロー）。
- `logic.ts` — 上記の**集約窓口（barrel）**。呼び出し側は `from '../core/logic'` のまま。

算出式の詳細な理由づけは [`money-design.md`](./money-design.md)。

### 4.2 `data/` — 永続化（Firestore アクセス）
- `firebase.ts` — Firebase 初期化。config は環境変数（`VITE_*`）から読み込み、Firestore は永続キャッシュ有効で初期化。
- `firestore.ts` — パス解決の要。`users/{uid}/kakeibo_{name}` を返す `col()` / `ref()`。`uid` は認証ユーザーから取得（未認証なら例外）。他アプリと同一Firebaseプロジェクトを共有するため、コレクション名を `kakeibo_` プレフィックスで分離している。
- エンティティ別モジュール（`funds` / `paymentMethods` / `categories` / `transactions` / `budgets` / `presets` / `recurringTxns`）に CRUD を分割。`db.ts` が**集約窓口（barrel）**。
- `seed.ts` — 初回起動時のシード投入。`recurring.ts` — 繰り返し取引の実行。

### 4.3 `hooks/` — 状態供給
- `useAppData`（`AppDataProvider`）— アプリ全体で**ただ一つ**データを保持し、全画面で共有する Context。
  - タブ切替で各ページが取り直さないため、**画面遷移のちらつき（空白）が起きない**。
  - `reload()` は裏で差し替えるだけ（初回のみ `loading`。以降 `loading` は false のまま）。
  - Firestore から取得後、`getActiveTransactions` で **superseded/voided を除いた有効取引のみ**を全画面へ渡す。
- `useSwipe` — 期間ナビの左右スワイプ。

### 4.4 `components/` — UI（Atomic Design）
- `atoms/` — `Chip`, `Icon`
- `molecules/` — `NumberPad`, `DonutChart`
- `organisms/settings/` — 設定の各セグメント（資金/方法/カテゴリ/予算/繰返/よく使う）
- `pages/` — 画面本体（Balance/History/Input/Analytics/Settings/Login）
- `layout/` — `BottomNav`, `IOSInstallBanner`
- スタイルは CSS Modules（`*.module.scss`）。

### 4.5 ルーティング / ナビゲーション
- `App.tsx` が認証ゲート＋`HashRouter`＋`<Routes>` を担う。タイトルと `reload` トリガは `location.pathname` から導出。
- 各ページは `useSearchParams` でクエリを読み書きして自分の表示状態を URL に持たせる（§2参照）。
- 編集・詳細表示などのページ間遷移は `useNavigate`。取引の受け渡しは**オブジェクトではなく id**（`?edit` / `?txn`）で行い、実体は `useAppData` から id で引き直す。

---

## 5. データフロー

**読み取り**
```
起動/ルート遷移 → useAppData.reload()
  → data/*.getAll*()（Firestore: users/{uid}/kakeibo_*）
  → core.getActiveTransactions で有効分に絞る
  → Context に格納 → 全画面が購読して描画
各画面の残高・集計は core の純粋関数で都度算出（キャッシュしない）
```

**書き込み（append-only）**
```
入力/編集/削除 → data/*（addTransaction / supersedeTransaction / voidTransaction …）
  → Firestore へ書き込み
  → reload() で最新化（履歴は破壊せず、status で有効/無効を切り替える）
```

append-only・残高アンカー・辻褄合わせの詳細は [`money-design.md`](./money-design.md)。

---

## 6. セキュリティモデル（公開範囲の整理）

このリポジトリは公開されている。**何が守られ、何が公開されても問題ないか**を明示する。

- **Firebase のウェブ config（apiKey 等）は秘密情報ではない。** 設計上クライアントのJSバンドルに同梱して配布されるもので、プロジェクトの識別子にすぎない。本リポジトリでは値は `.env.local`（gitignore 済み・未コミット）から読み込み、ソースには含めていない。
- **データを守るのは config の秘匿ではなく、認証 + Firestore セキュリティルール。** データは `users/{uid}/kakeibo_*` に uid 名前空間で保存され、ルールで「本人（認証済み uid）だけが自分の配下を読み書きできる」よう制限することで保護する。この防御はアプリ構造の公開可否とは無関係に成立する。
- **このドキュメントには、インスタンス固有の識別子（実プロジェクトID・config値・ユーザーのメール等）を書かない。** 構造・設計の記述に留める（脆弱性ではないが不要な露出を避けるため）。

本リポジトリでは、この保護を [`firestore.rules`](../firestore.rules) として**リポジトリ管理**している（`users/{uid}/**` を本人のみ許可する再帰ルール。default deny）。デプロイ構成は [`firebase.json`](../firebase.json)。

```bash
# ルールの反映（デプロイ）
firebase deploy --only firestore:rules
```

> **運用上の注意**
> - 同一 Firebase プロジェクトを他アプリ（Maps 等）と共有している。ルールは**全アプリのコレクションを横断**して適用されるため、`users/{uid}` の外を使うアプリがある場合は、そのパス用の `match` を追加してからデプロイする（さもないとアクセス不能になる）。
> - 反映後は Firebase コンソールの Rules Playground などで「他人の uid 配下が拒否されること」を確認する。
