import type { PaymentMethod } from './types';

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
