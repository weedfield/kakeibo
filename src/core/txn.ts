import type { Txn } from './types';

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
