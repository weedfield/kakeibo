// 資金の種類
export type FundType = "cash" | "bank" | "prepaid";

// 資金（お金の実体）
export interface Fund {
  id: string;
  name: string;            // 例: "現金", "銀行口座", "楽天キャッシュ"
  type: FundType;
  initialBalance: number;  // 初期残高（円）。現在残高は取引から算出
}

// 按分モード
export type SplitMode = "single" | "chargeFirst";

// 支払い方法
export interface PaymentMethod {
  id: string;
  name: string;            // 例: "楽天ペイ", "クレジットカード"
  primaryFundId: string;   // 連携する資金
  fallbackFundId: string | null; // chargeFirst時の不足分の引き落とし先
  splitMode: SplitMode;    // single=primaryから全額 / chargeFirst=primary優先→不足はfallback
}

// カテゴリの種類
export type CategoryType = "income" | "expense";

// カテゴリ
export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  parentId: string | null; // null=大分類, 値あり=その親の小分類
  order?: number;
  archived?: boolean;      // true=取引参照あり削除（論理削除）
}

// 取引共通フィールド（append-only モデル。詳細は docs/money-design.md §2）
// status 省略時は "active" とみなす（既存データ後方互換）
export type TxnStatus = "active" | "superseded" | "voided";

interface TxnBase {
  status?: TxnStatus;
  replaces?: string | null;      // このレコードが差し替えた旧レコードの id
  supersededBy?: string | null;  // superseded のとき差し替え先の id
  createdAt?: string;            // 登録日時（監査用。表示順には使わない）
}

// 収入取引
export interface IncomeTxn extends TxnBase {
  id: string;
  kind: "income";
  date: string;            // "YYYY-MM-DD"
  amount: number;          // 円
  fundId: string;          // 入金先の資金
  categoryId: string;      // 収入カテゴリ
  memo: string;
}

// 支出取引
export interface ExpenseTxn extends TxnBase {
  id: string;
  kind: "expense";
  date: string;
  amount: number;
  methodId: string;        // 支払い方法
  categoryId: string;      // 支出カテゴリ（大分類）
  subId: string | null;    // 小分類（任意）
  memo: string;
  deductions: { fundId: string; amount: number }[]; // 実際に引いた資金の内訳（按分結果を固定保存）
}

// 振替取引
export interface TransferTxn extends TxnBase {
  id: string;
  kind: "transfer";
  date: string;
  amount: number;
  fromFundId: string;
  toFundId: string;        // fromとは別資金であること
  memo: string;
}

// 残高調整取引（辻褄合わせ／現金過不足。詳細は docs/money-design.md §4）
export interface AdjustmentTxn extends TxnBase {
  id: string;
  kind: "adjustment";
  date: string;
  fundId: string;
  declaredBalance: number;    // 宣言した実残高（＝アンカー）
  diff: number;               // declaredBalance − 宣言時点の計算残高（記帳額・表示/監査用）
  categoryId: string | null;  // 原因判明時の雑損益カテゴリ（任意）。null=純粋な残高補正（収支除外）
  memo: string;
}

// 取引（discriminated union）
export type Txn = IncomeTxn | ExpenseTxn | TransferTxn | AdjustmentTxn;

// 繰り返し取引テンプレート
export interface RecurringTxn {
  id: string;
  label: string;               // 表示名（例: "Netflix", "給与"）
  kind: 'expense' | 'income' | 'transfer';
  dayOfMonth: number;          // 毎月何日に実行するか（1–28）
  amount: number;
  memo: string;
  // expense
  methodId: string | null;
  categoryId: string | null;
  subId: string | null;
  // income
  fundId: string | null;
  incomeCategoryId: string | null;
  // transfer
  fromFundId: string | null;
  toFundId: string | null;
  // 実行管理
  lastExecutedYearMonth: string | null; // "YYYY-MM"
}

// 月次予算
export interface Budget {
  id: string;
  categoryId: string; // 支出カテゴリ（親）のID
  amount: number;     // 月の予算額（円）
}

// よく使う（支出入力のプリセット）
// 支払い方法＋カテゴリをまとめて事前選択し、金額だけ入力して保存する
export interface Preset {
  id: string;
  name: string;           // 例: "スーパー"
  methodId: string;       // 支払い方法
  categoryId: string;     // 支出カテゴリ（大分類）
  subId: string | null;   // 小分類（任意）
  defaultAmount?: number | null; // 既定金額（任意）。適用時に金額へ事前入力。交通費など固定額向け
  order?: number;         // 並び順
}
