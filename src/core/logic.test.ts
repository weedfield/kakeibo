import { describe, it, expect } from 'vitest';
import type { Fund, PaymentMethod, Txn, IncomeTxn, ExpenseTxn, TransferTxn, AdjustmentTxn } from './types';
import {
  calculateBalance,
  calculateTotalAssets,
  computeDeductions,
  calculateIncomeTotal,
  calculateExpenseTotal,
  calculateIncomeByCategory,
  calculateExpenseByCategory,
  calculateExpenseByMethod,
  calculateFundFlow,
} from './logic';

// ---- フィクスチャ ----
const cash: Fund = { id: 'cash', name: '現金', type: 'cash', initialBalance: 0 };
const bank: Fund = { id: 'bank', name: '銀行', type: 'bank', initialBalance: 0 };
const rakuten: Fund = { id: 'rakuten', name: '楽天キャッシュ', type: 'prepaid', initialBalance: 0 };
const nanaco: Fund = { id: 'nanaco', name: 'nanaco', type: 'prepaid', initialBalance: 0 };

const mCredit: PaymentMethod = { id: 'm-credit', name: 'クレカ', primaryFundId: 'bank', fallbackFundId: null, splitMode: 'single' };
const mRakuten: PaymentMethod = { id: 'm-rakuten', name: '楽天ペイ', primaryFundId: 'rakuten', fallbackFundId: 'bank', splitMode: 'chargeFirst' };

const MONTH = { start: '2026-01-01', end: '2026-01-31' };

let seq = 0;
const income = (p: Partial<IncomeTxn> & { amount: number; fundId: string }): IncomeTxn => ({
  id: `i${seq++}`, kind: 'income', date: '2026-01-15', categoryId: 'inc-salary', memo: '', ...p,
});
const expense = (p: Partial<ExpenseTxn> & { amount: number; deductions: ExpenseTxn['deductions'] }): ExpenseTxn => ({
  id: `e${seq++}`, kind: 'expense', date: '2026-01-15', methodId: 'm-cash', categoryId: 'exp-food', subId: null, memo: '', ...p,
});
const transfer = (p: Partial<TransferTxn> & { amount: number; fromFundId: string; toFundId: string }): TransferTxn => ({
  id: `t${seq++}`, kind: 'transfer', date: '2026-01-15', memo: '', ...p,
});
const adjustment = (p: Partial<AdjustmentTxn> & { fundId: string; declaredBalance: number; diff: number }): AdjustmentTxn => ({
  id: `a${seq++}`, kind: 'adjustment', date: '2026-01-20', categoryId: null, memo: '', ...p,
});

describe('CLAUDE.md §8 受け入れシナリオ', () => {
  it('1. チャージ（振替）は残高を移すが収支は変えない', () => {
    const txns: Txn[] = [transfer({ amount: 5000, fromFundId: 'cash', toFundId: 'nanaco' })];
    expect(calculateBalance(cash, txns)).toBe(-5000);
    expect(calculateBalance(nanaco, txns)).toBe(5000);
    expect(calculateIncomeTotal(txns, MONTH.start, MONTH.end)).toBe(0);
    expect(calculateExpenseTotal(txns, MONTH.start, MONTH.end)).toBe(0);
  });

  it('2. クレカ支出（案B）は銀行から即減算、別レコードは生成しない', () => {
    const deductions = computeDeductions(mCredit, 3000, 0);
    expect(deductions).toEqual([{ fundId: 'bank', amount: 3000 }]);
    const txns: Txn[] = [expense({ amount: 3000, methodId: 'm-credit', categoryId: 'exp-food', deductions })];
    expect(calculateBalance(bank, txns)).toBe(-3000);
    expect(calculateExpenseTotal(txns, MONTH.start, MONTH.end)).toBe(3000);
    expect(calculateExpenseByCategory(txns, MONTH.start, MONTH.end).get('exp-food')).toBe(3000);
    expect(calculateExpenseByMethod(txns, MONTH.start, MONTH.end).get('m-credit')).toBe(3000);
    expect(txns.length).toBe(1);
  });

  it('3. 楽天ペイ按分（案ア）：残高不足分は fallback へ', () => {
    const deductions = computeDeductions(mRakuten, 5000, 2000);
    expect(deductions).toEqual([
      { fundId: 'rakuten', amount: 2000 },
      { fundId: 'bank', amount: 3000 },
    ]);
    const txns: Txn[] = [income({ amount: 2000, fundId: 'rakuten' }), expense({ amount: 5000, methodId: 'm-rakuten', deductions })];
    expect(calculateBalance(rakuten, txns)).toBe(0);
    expect(calculateBalance(bank, txns)).toBe(-3000);
  });

  it('4. 楽天ペイ残高内：fallback は使わない', () => {
    const deductions = computeDeductions(mRakuten, 4000, 10000);
    expect(deductions).toEqual([{ fundId: 'rakuten', amount: 4000 }]);
    const txns: Txn[] = [income({ amount: 10000, fundId: 'rakuten' }), expense({ amount: 4000, methodId: 'm-rakuten', deductions })];
    expect(calculateBalance(rakuten, txns)).toBe(6000);
    expect(calculateBalance(bank, txns)).toBe(0);
  });

  it('5. 収入は資金に入り、月別収入に反映', () => {
    const txns: Txn[] = [income({ amount: 300000, fundId: 'bank', categoryId: 'inc-salary' })];
    expect(calculateBalance(bank, txns)).toBe(300000);
    expect(calculateIncomeTotal(txns, MONTH.start, MONTH.end)).toBe(300000);
  });

  it('6. 収入「その他」と支出「その他」は別集計で混ざらない', () => {
    const txns: Txn[] = [
      income({ amount: 1000, fundId: 'bank', categoryId: 'other' }),
      expense({ amount: 700, categoryId: 'other', deductions: [{ fundId: 'cash', amount: 700 }] }),
    ];
    expect(calculateIncomeByCategory(txns, MONTH.start, MONTH.end).get('other')).toBe(1000);
    expect(calculateExpenseByCategory(txns, MONTH.start, MONTH.end).get('other')).toBe(700);
  });

  it('7. 資金別収支：入/出/残高が一致', () => {
    const txns: Txn[] = [
      income({ amount: 10000, fundId: 'bank' }),
      transfer({ amount: 3000, fromFundId: 'bank', toFundId: 'cash' }),
      expense({ amount: 2000, methodId: 'm-cash', deductions: [{ fundId: 'cash', amount: 2000 }] }),
    ];
    const bankFlow = calculateFundFlow('bank', txns, MONTH.start, MONTH.end);
    expect(bankFlow).toEqual({ inflow: 10000, outflow: 3000 });
    expect(calculateBalance(bank, txns)).toBe(7000);
    const cashFlow = calculateFundFlow('cash', txns, MONTH.start, MONTH.end);
    expect(cashFlow).toEqual({ inflow: 3000, outflow: 2000 });
    expect(calculateBalance(cash, txns)).toBe(1000);
  });

  it('8. 削除（void）は残高・集計から即除外', () => {
    const txns: Txn[] = [
      income({ amount: 5000, fundId: 'bank' }),
      expense({ id: 'to-del', amount: 2000, methodId: 'm-credit', deductions: [{ fundId: 'bank', amount: 2000 }], status: 'voided' }),
    ];
    expect(calculateBalance(bank, txns)).toBe(5000);
    expect(calculateExpenseTotal(txns, MONTH.start, MONTH.end)).toBe(0);
  });
});

describe('append-only：編集（差し替え）', () => {
  it('superseded は無視、active な修正後のみ反映（ユーザーには update に見える）', () => {
    const txns: Txn[] = [
      // 旧：食費 2000（差し替え済み）
      expense({ id: 'old', amount: 2000, categoryId: 'exp-food', deductions: [{ fundId: 'cash', amount: 2000 }], status: 'superseded', supersededBy: 'new' }),
      // 新：日用品 3500
      expense({ id: 'new', amount: 3500, categoryId: 'exp-daily', deductions: [{ fundId: 'cash', amount: 3500 }], status: 'active', replaces: 'old' }),
    ];
    expect(calculateBalance(cash, txns)).toBe(-3500);
    expect(calculateExpenseTotal(txns, MONTH.start, MONTH.end)).toBe(3500);
    const byCat = calculateExpenseByCategory(txns, MONTH.start, MONTH.end);
    expect(byCat.get('exp-food')).toBeUndefined();
    expect(byCat.get('exp-daily')).toBe(3500);
  });
});

describe('残高調整（アンカー／現金過不足ライフサイクル）', () => {
  it('declaredBalance が残高の基準点になる', () => {
    const txns: Txn[] = [
      income({ amount: 1000, fundId: 'bank', date: '2026-01-10' }),
      adjustment({ fundId: 'bank', declaredBalance: 5000, diff: 4000, date: '2026-01-20' }),
    ];
    expect(calculateBalance(bank, txns)).toBe(5000);
  });

  it('アンカー日以降の取引は積み上がる', () => {
    const txns: Txn[] = [
      adjustment({ fundId: 'bank', declaredBalance: 5000, diff: 0, date: '2026-01-20' }),
      income({ amount: 2000, fundId: 'bank', date: '2026-01-25' }),
    ];
    expect(calculateBalance(bank, txns)).toBe(7000);
  });

  it('アンカー日以前を後から編集・追加しても現在残高はぶれない', () => {
    const base: Txn[] = [
      income({ amount: 1000, fundId: 'bank', date: '2026-01-10' }),
      adjustment({ fundId: 'bank', declaredBalance: 5000, diff: 4000, date: '2026-01-20' }),
    ];
    expect(calculateBalance(bank, base)).toBe(5000);
    // アンカー前に取引を追加 → 吸収されて不変
    const withPast: Txn[] = [...base, income({ amount: 9999, fundId: 'bank', date: '2026-01-05' })];
    expect(calculateBalance(bank, withPast)).toBe(5000);
    // アンカー前の取引を void しても不変
    const voided: Txn[] = base.map(t => (t.kind === 'income' ? { ...t, status: 'voided' as const } : t));
    expect(calculateBalance(bank, voided)).toBe(5000);
  });

  it('最新アンカーが優先される（複数調整）', () => {
    const txns: Txn[] = [
      adjustment({ fundId: 'bank', declaredBalance: 5000, diff: 0, date: '2026-01-10' }),
      income({ amount: 2000, fundId: 'bank', date: '2026-01-15' }),
      adjustment({ fundId: 'bank', declaredBalance: 100, diff: -6900, date: '2026-01-20' }),
    ];
    expect(calculateBalance(bank, txns)).toBe(100);
  });

  it('原因不明（categoryId=null）は収支に出ない。残高・資金別には出る', () => {
    const txns: Txn[] = [adjustment({ fundId: 'cash', declaredBalance: 500, diff: 500, date: '2026-01-20', categoryId: null })];
    expect(calculateIncomeTotal(txns, MONTH.start, MONTH.end)).toBe(0);
    expect(calculateExpenseTotal(txns, MONTH.start, MONTH.end)).toBe(0);
    expect(calculateBalance(cash, txns)).toBe(500);
    expect(calculateFundFlow('cash', txns, MONTH.start, MONTH.end)).toEqual({ inflow: 500, outflow: 0 });
  });

  it('原因判明（カテゴリ指定）：diff>0 は収入、diff<0 は支出に計上', () => {
    const plus: Txn[] = [adjustment({ fundId: 'cash', declaredBalance: 500, diff: 500, date: '2026-01-20', categoryId: 'inc-gift' })];
    expect(calculateIncomeTotal(plus, MONTH.start, MONTH.end)).toBe(500);
    expect(calculateIncomeByCategory(plus, MONTH.start, MONTH.end).get('inc-gift')).toBe(500);

    const minus: Txn[] = [adjustment({ fundId: 'cash', declaredBalance: -300, diff: -300, date: '2026-01-20', categoryId: 'exp-lost' })];
    expect(calculateExpenseTotal(minus, MONTH.start, MONTH.end)).toBe(300);
    expect(calculateExpenseByCategory(minus, MONTH.start, MONTH.end).get('exp-lost')).toBe(300);
  });
});

describe('総資産', () => {
  it('全資金の残高合計', () => {
    const txns: Txn[] = [
      income({ amount: 10000, fundId: 'bank' }),
      transfer({ amount: 3000, fromFundId: 'bank', toFundId: 'cash' }),
    ];
    expect(calculateTotalAssets([bank, cash], txns)).toBe(10000);
  });
});
