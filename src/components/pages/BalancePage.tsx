import { useAppData } from '../../hooks/useAppData';
import { calculateAllBalances, calculateIncomeTotal, calculateExpenseTotal } from '../../core/logic';
import { formatCurrency, getCurrentMonthRange } from '../../core/utils';
import styles from './BalancePage.module.scss';

interface BalancePageProps {
  onNavigate: (tab: string) => void;
}

export function BalancePage(_: BalancePageProps) {
  const { funds, transactions, budgets, categories } = useAppData();

  const balances = calculateAllBalances(funds, transactions);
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
          {net < 0 ? '−' : ''}¥{formatCurrency(Math.abs(net))}
        </p>
      </div>

      <div className={styles.summaryGrid}>
        <div className={`${styles.summaryCard} ${styles.incomeCard}`}>
          <p className={styles.summaryCardLabel}>収入</p>
          <p className={`${styles.summaryCardAmount} ${styles.incomeAmount}`}>
            ¥{formatCurrency(monthlyIncome)}
          </p>
        </div>
        <div className={`${styles.summaryCard} ${styles.expenseCard}`}>
          <p className={styles.summaryCardLabel}>支出</p>
          <p className={`${styles.summaryCardAmount} ${styles.expenseAmount}`}>
            ¥{formatCurrency(monthlyExpense)}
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
                    {remaining < 0 ? `¥${formatCurrency(Math.abs(remaining))} オーバー` : `残り ¥${formatCurrency(remaining)}`}
                  </span>
                </div>
                <div className={styles.budgetTrack}>
                  <div className={styles.budgetFill} style={{ width: `${pct}%`, backgroundColor: color }} />
                </div>
                <div className={styles.budgetMeta}>
                  <span>¥{formatCurrency(spent)}</span>
                  <span>¥{formatCurrency(budget)}</span>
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
          <div key={fund.id} className={styles.row}>
            <span className={styles.rowLabel}>{fund.name}</span>
            <span className={styles.rowValue}>¥{formatCurrency(balances.get(fund.id) ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
