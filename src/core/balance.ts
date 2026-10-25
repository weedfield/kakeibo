import type { Fund, Txn, AdjustmentTxn } from './types';
import { isActiveTxn } from './txn';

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
