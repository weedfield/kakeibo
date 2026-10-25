import type { Fund, PaymentMethod, Txn, AdjustmentTxn } from './types';

/**
 * 有効（active）な取引か。status 未設定は active とみなす（後方互換）。
 * superseded（編集で差し替えられた旧版）/ voided（取り消し）は集計・残高の対象外。
 * 詳細は docs/money-design.md §2
 */
export function isActiveTxn(txn: Txn): boolean {
  return (txn.status ?? 'active') === 'active';
}

/**
 * 有効な取引だけを抽出
 */
export function getActiveTransactions(transactions: Txn[]): Txn[] {
  return transactions.filter(isActiveTxn);
}

/**
 * 1取引が指定資金の残高に与える増減（adjustment を除く通常取引）。
 */
function fundDelta(txn: Txn, fundId: string): number {
  if (txn.kind === 'income') {
    return txn.fundId === fundId ? txn.amount : 0;
  }
  if (txn.kind === 'transfer') {
    let delta = 0;
    if (txn.toFundId === fundId) delta += txn.amount;
    if (txn.fromFundId === fundId) delta -= txn.amount;
    return delta;
  }
  if (txn.kind === 'expense') {
    let delta = 0;
    for (const deduction of txn.deductions) {
      if (deduction.fundId === fundId) delta -= deduction.amount;
    }
    return delta;
  }
  return 0; // adjustment はアンカーとして別扱い
}

/**
 * 指定資金の最新アンカー（active な残高調整のうち date 最大、同日は createdAt 最大）。
 */
function latestAnchor(fundId: string, activeTxns: Txn[]): AdjustmentTxn | null {
  let anchor: AdjustmentTxn | null = null;
  for (const txn of activeTxns) {
    if (txn.kind !== 'adjustment' || txn.fundId !== fundId) continue;
    if (
      !anchor ||
      txn.date > anchor.date ||
      (txn.date === anchor.date && (txn.createdAt ?? '') >= (anchor.createdAt ?? ''))
    ) {
      anchor = txn;
    }
  }
  return anchor;
}

/**
 * 資金の現在残高を計算（アンカー方式。詳細は docs/money-design.md §3.2）
 *
 * アンカー（最新の有効な残高調整）があれば：
 *   balance = anchor.declaredBalance + Σ(date > anchor.date の有効取引の増減)
 * なければ：
 *   balance = fund.initialBalance + Σ(全有効取引の増減)
 *
 * アンカー日以前の取引はアンカーが吸収するため、過去を編集しても現在残高はぶれない。
 */
export function calculateBalance(fund: Fund, transactions: Txn[]): number {
  const active = transactions.filter(isActiveTxn);
  const anchor = latestAnchor(fund.id, active);

  let balance = anchor ? anchor.declaredBalance : fund.initialBalance;
  const sinceDate = anchor ? anchor.date : null;

  for (const txn of active) {
    if (txn.kind === 'adjustment') continue;
    if (sinceDate !== null && txn.date <= sinceDate) continue;
    balance += fundDelta(txn, fund.id);
  }

  return balance;
}

/**
 * 全資金の残高を計算
 */
export function calculateAllBalances(
  funds: Fund[],
  transactions: Txn[]
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const fund of funds) {
    balances.set(fund.id, calculateBalance(fund, transactions));
  }
  return balances;
}

/**
 * 総資産を計算（全資金の残高の合計）
 */
export function calculateTotalAssets(funds: Fund[], transactions: Txn[]): number {
  const balances = calculateAllBalances(funds, transactions);
  let total = 0;
  for (const balance of balances.values()) {
    total += balance;
  }
  return total;
}

/**
 * 支出の按分を計算（deductionsの決定）
 *
 * computeDeductions(m, amount):
 *   if m.splitMode == "chargeFirst" and m.fallbackFundId != null:
 *     pBal       = balance(m.primaryFundId)
 *     usePrimary = clamp(amount, 0, pBal)
 *     useFallback = amount - usePrimary
 *     deductions = []
 *     if usePrimary  > 0: deductions += { fundId: m.primaryFundId,  amount: usePrimary }
 *     if useFallback > 0: deductions += { fundId: m.fallbackFundId, amount: useFallback }
 *     return deductions
 *   else:
 *     return [ { fundId: m.primaryFundId, amount: amount } ]
 */
export function computeDeductions(
  method: PaymentMethod,
  amount: number,
  primaryBalance: number
): { fundId: string; amount: number }[] {
  if (method.splitMode === 'chargeFirst' && method.fallbackFundId !== null) {
    // チャージ残高優先モード
    const usePrimary = Math.max(0, Math.min(amount, primaryBalance));
    const useFallback = amount - usePrimary;

    const deductions: { fundId: string; amount: number }[] = [];
    if (usePrimary > 0) {
      deductions.push({ fundId: method.primaryFundId, amount: usePrimary });
    }
    if (useFallback > 0) {
      deductions.push({ fundId: method.fallbackFundId, amount: useFallback });
    }
    return deductions;
  } else {
    // 単一資金モード
    return [{ fundId: method.primaryFundId, amount }];
  }
}

/** 期間内の有効取引か */
function inRange(txn: Txn, startDate: string, endDate: string): boolean {
  return isActiveTxn(txn) && txn.date >= startDate && txn.date <= endDate;
}

/**
 * 期間内の収入合計。
 * 収入取引 ＋ カテゴリ指定済み残高調整（diff > 0）を含める（docs/money-design.md §5）。
 */
export function calculateIncomeTotal(
  transactions: Txn[],
  startDate: string,
  endDate: string
): number {
  return transactions.reduce((sum, txn) => {
    if (!inRange(txn, startDate, endDate)) return sum;
    if (txn.kind === 'income') return sum + txn.amount;
    if (txn.kind === 'adjustment' && txn.categoryId !== null && txn.diff > 0) {
      return sum + txn.diff;
    }
    return sum;
  }, 0);
}

/**
 * 期間内の支出合計。
 * 支出取引 ＋ カテゴリ指定済み残高調整（diff < 0）を含める。
 */
export function calculateExpenseTotal(
  transactions: Txn[],
  startDate: string,
  endDate: string
): number {
  return transactions.reduce((sum, txn) => {
    if (!inRange(txn, startDate, endDate)) return sum;
    if (txn.kind === 'expense') return sum + txn.amount;
    if (txn.kind === 'adjustment' && txn.categoryId !== null && txn.diff < 0) {
      return sum - txn.diff;
    }
    return sum;
  }, 0);
}

/**
 * カテゴリ別の収入集計
 */
export function calculateIncomeByCategory(
  transactions: Txn[],
  startDate: string,
  endDate: string
): Map<string, number> {
  const result = new Map<string, number>();
  const add = (categoryId: string, amount: number) =>
    result.set(categoryId, (result.get(categoryId) || 0) + amount);

  for (const txn of transactions) {
    if (!inRange(txn, startDate, endDate)) continue;
    if (txn.kind === 'income') {
      add(txn.categoryId, txn.amount);
    } else if (txn.kind === 'adjustment' && txn.categoryId !== null && txn.diff > 0) {
      add(txn.categoryId, txn.diff);
    }
  }

  return result;
}

/**
 * カテゴリ別の支出集計
 */
export function calculateExpenseByCategory(
  transactions: Txn[],
  startDate: string,
  endDate: string
): Map<string, number> {
  const result = new Map<string, number>();
  const add = (categoryId: string, amount: number) =>
    result.set(categoryId, (result.get(categoryId) || 0) + amount);

  for (const txn of transactions) {
    if (!inRange(txn, startDate, endDate)) continue;
    if (txn.kind === 'expense') {
      add(txn.categoryId, txn.amount);
    } else if (txn.kind === 'adjustment' && txn.categoryId !== null && txn.diff < 0) {
      add(txn.categoryId, -txn.diff);
    }
  }

  return result;
}

/**
 * 支払い方法別の支出集計（支出のみ。残高調整は method を持たないので対象外）
 */
export function calculateExpenseByMethod(
  transactions: Txn[],
  startDate: string,
  endDate: string
): Map<string, number> {
  const result = new Map<string, number>();

  for (const txn of transactions) {
    if (!inRange(txn, startDate, endDate)) continue;
    if (txn.kind === 'expense') {
      result.set(txn.methodId, (result.get(txn.methodId) || 0) + txn.amount);
    }
  }

  return result;
}

/**
 * 資金別の入出金を計算。
 * 残高調整の diff は当該資金の入（diff>0）/出（diff<0）として反映（docs/money-design.md §5）。
 */
export function calculateFundFlow(
  fundId: string,
  transactions: Txn[],
  startDate: string,
  endDate: string
): { inflow: number; outflow: number } {
  let inflow = 0;
  let outflow = 0;

  for (const txn of transactions) {
    if (!inRange(txn, startDate, endDate)) continue;
    if (txn.kind === 'income' && txn.fundId === fundId) {
      inflow += txn.amount;
    } else if (txn.kind === 'transfer') {
      if (txn.toFundId === fundId) inflow += txn.amount;
      if (txn.fromFundId === fundId) outflow += txn.amount;
    } else if (txn.kind === 'expense') {
      for (const deduction of txn.deductions) {
        if (deduction.fundId === fundId) outflow += deduction.amount;
      }
    } else if (txn.kind === 'adjustment' && txn.fundId === fundId) {
      if (txn.diff > 0) inflow += txn.diff;
      else if (txn.diff < 0) outflow += -txn.diff;
    }
  }

  return { inflow, outflow };
}
