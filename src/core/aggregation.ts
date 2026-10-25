import type { Txn } from './types';
import { isActiveTxn } from './txn';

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
