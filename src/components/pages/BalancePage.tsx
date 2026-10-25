import { useState } from 'react';
import { useAppData } from '../../hooks/useAppData';
import { addTransaction } from '../../data/db';
import { calculateAllBalances, calculateIncomeTotal, calculateExpenseTotal } from '../../core/logic';
import { formatYen, getCurrentMonthRange, getTodayString, generateId } from '../../core/utils';
import type { Fund } from '../../core/types';
import styles from './BalancePage.module.scss';

interface BalancePageProps {
  onNavigate: (tab: string) => void;
}

export function BalancePage(_: BalancePageProps) {
  const { funds, transactions, budgets, categories, reload } = useAppData();

  const [reconcileFund, setReconcileFund] = useState<Fund | null>(null);
  const [actualInput, setActualInput] = useState('');
  const [reconcileMemo, setReconcileMemo] = useState('');

  const balances = calculateAllBalances(funds, transactions);

  const openReconcile = (fund: Fund) => {
    setReconcileFund(fund);
    setActualInput('');
    setReconcileMemo('');
  };
  const closeReconcile = () => setReconcileFund(null);

  const reconcileComputed = reconcileFund ? (balances.get(reconcileFund.id) ?? 0) : 0;
  const reconcileActual = actualInput === '' || actualInput === '-' ? null : parseInt(actualInput);
  const reconcileDiff = reconcileActual === null ? null : reconcileActual - reconcileComputed;

  const saveReconcile = async () => {
    if (!reconcileFund || reconcileActual === null || reconcileDiff === null || reconcileDiff === 0) return;
    await addTransaction({
      id: generateId(),
      kind: 'adjustment',
      date: getTodayString(),
      fundId: reconcileFund.id,
      declaredBalance: reconcileActual,
      diff: reconcileDiff,
      categoryId: null, // 原因不明＝純粋な残高補正（収支除外）
      memo: reconcileMemo,
    });
    closeReconcile();
    await reload();
  };
  const { start, end } = getCurrentMonthRange();
  const monthlyIncome = calculateIncomeTotal(transactions, start, end);
  const monthlyExpense = calculateExpenseTotal(transactions, start, end);

  const parentSpent = new Map<string, number>();
  const subSpent = new Map<string, number>();
  transactions
    .filter(t => t.kind === 'expense' && t.date >= start && t.date <= end)
    .forEach(t => {
      if (t.kind !== 'expense') return;
      parentSpent.set(t.categoryId, (parentSpent.get(t.categoryId) || 0) + t.amount);
      if (t.subId) subSpent.set(t.subId, (subSpent.get(t.subId) || 0) + t.amount);
    });
  const categoryOrder = new Map(categories.map((c, i) => [c.id, i]));
  const budgetRows = budgets
    .filter(b => b.amount > 0)
    .flatMap(b => {
      const category = categories.find(c => c.id === b.categoryId);
      if (!category) return [];
      const spent = category.parentId ? (subSpent.get(category.id) || 0) : (parentSpent.get(category.id) || 0);
      return [{ category, budget: b.amount, spent }];
    })
    // 親→その小分類 の順に並べる
    .sort((a, b) => {
      const ga = a.category.parentId ?? a.category.id;
      const gb = b.category.parentId ?? b.category.id;
      if (ga !== gb) return (categoryOrder.get(ga) ?? 0) - (categoryOrder.get(gb) ?? 0);
      const pa = a.category.parentId ? 1 : 0;
      const pb = b.category.parentId ? 1 : 0;
      return pa - pb || (categoryOrder.get(a.category.id) ?? 0) - (categoryOrder.get(b.category.id) ?? 0);
    });

  const net = monthlyIncome - monthlyExpense;
  const now = new Date();
  const monthLabel = `${now.getFullYear()}年${now.getMonth() + 1}月`;

  return (
    <div className={styles.page}>
      <div className={styles.netCard}>
        <p className={styles.netLabel}>{monthLabel}の収支</p>
        <p className={`${styles.netAmount} ${net >= 0 ? styles.income : styles.expense}`}>
          {formatYen(net)}
        </p>
      </div>

      <div className={styles.summaryGrid}>
        <div className={`${styles.summaryCard} ${styles.incomeCard}`}>
          <p className={styles.summaryCardLabel}>収入</p>
          <p className={`${styles.summaryCardAmount} ${styles.incomeAmount}`}>
            {formatYen(monthlyIncome)}
          </p>
        </div>
        <div className={`${styles.summaryCard} ${styles.expenseCard}`}>
          <p className={styles.summaryCardLabel}>支出</p>
          <p className={`${styles.summaryCardAmount} ${styles.expenseAmount}`}>
            {formatYen(monthlyExpense)}
          </p>
        </div>
      </div>

      {budgetRows.length > 0 && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardHeaderTitle}>今月の予算</h2>
          </div>
          {budgetRows.map(({ category, budget, spent }) => {
            const pct = Math.min((spent / budget) * 100, 100);
            const color = pct < 70 ? 'var(--income)' : pct < 90 ? '#f59e0b' : 'var(--expense)';
            const remaining = budget - spent;
            return (
              <div key={category.id} className={`${styles.budgetRow} ${category.parentId ? styles.budgetRowSub : ''}`}>
                <div className={styles.budgetRowHeader}>
                  <span className={styles.rowLabel}>{category.parentId ? `└ ${category.name}` : category.name}</span>
                  <span className={styles.budgetRemaining} style={{ color: remaining < 0 ? 'var(--expense)' : 'var(--stone-500)' }}>
                    {remaining < 0 ? `${formatYen(remaining)} オーバー` : `残り ${formatYen(remaining)}`}
                  </span>
                </div>
                <div className={styles.budgetTrack}>
                  <div className={styles.budgetFill} style={{ width: `${pct}%`, backgroundColor: color }} />
                </div>
                <div className={styles.budgetMeta}>
                  <span>{formatYen(spent)}</span>
                  <span>{formatYen(budget)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardHeaderTitle}>資金残高</h2>
        </div>
        {funds.map((fund) => (
          <button key={fund.id} className={styles.rowButton} onClick={() => openReconcile(fund)}>
            <span className={styles.rowLabel}>{fund.name}</span>
            <span className={styles.rowValue}>{formatYen(balances.get(fund.id) ?? 0, { signed: true })}</span>
          </button>
        ))}
        <p className={styles.reconcileHint}>タップして実際の残高に合わせる</p>
      </div>

      {reconcileFund && (
        <div className={styles.sheetOverlay} onClick={closeReconcile}>
          <div className={styles.sheet} onClick={e => e.stopPropagation()}>
            <div className={styles.dragHandle} />
            <p className={styles.sheetTitle}>「{reconcileFund.name}」の残高を調整</p>

            <div className={styles.reconcileRow}>
              <span>計算上の残高</span>
              <span>{formatYen(reconcileComputed, { signed: true })}</span>
            </div>

            <label className={styles.fieldLabel}>実際の残高（円）</label>
            <input
              type="number"
              inputMode="numeric"
              value={actualInput}
              onChange={e => setActualInput(e.target.value)}
              placeholder="実際の残高を入力"
              className={styles.input}
              autoFocus
            />

            {reconcileDiff !== null && reconcileDiff !== 0 && (
              <div className={styles.reconcileRow}>
                <span>調整額</span>
                <span style={{ color: reconcileDiff > 0 ? 'var(--income)' : 'var(--expense)' }}>
                  {reconcileDiff > 0 ? '+' : ''}{formatYen(reconcileDiff, { signed: true })}
                </span>
              </div>
            )}

            <label className={styles.fieldLabel}>メモ（任意）</label>
            <input
              type="text"
              value={reconcileMemo}
              onChange={e => setReconcileMemo(e.target.value)}
              placeholder="ズレの理由など"
              className={styles.input}
            />

            <div className={styles.sheetBtns}>
              <button className={styles.cancelBtn} onClick={closeReconcile}>キャンセル</button>
              <button
                className={styles.confirmBtn}
                onClick={saveReconcile}
                disabled={reconcileDiff === null || reconcileDiff === 0}
              >
                調整する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
