import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppData } from '../../hooks/useAppData';
import { useSwipe } from '../../hooks/useSwipe';
import { DonutChart } from '../molecules/DonutChart';
import type { PieItem } from '../molecules/DonutChart';
import { IconChevronDown } from '../atoms/Icon';
import {
  calculateAllBalances,
  calculateIncomeTotal,
  calculateExpenseTotal,
  calculateIncomeByCategory,
  calculateExpenseByCategory,
  calculateExpenseByMethod,
  calculateFundFlow,
} from '../../core/logic';
import { formatYen } from '../../core/utils';
import type { IncomeTxn, ExpenseTxn } from '../../core/types';
import styles from './AnalyticsPage.module.scss';

type PeriodMode = 'month' | 'year';
type ViewMode = 'monthly' | 'category' | 'fund' | 'method';

const EXPENSE_COLORS = [
  '#e57373', '#f09858', '#ffd54f', '#4fc3f7',
  '#7986cb', '#ba68c8', '#f06292', '#a1887f',
  '#90a4ae', '#ef9a9a',
];

const INCOME_COLORS = [
  '#66bb6a', '#26a69a', '#9ccc65', '#29b6f6',
  '#42a5f5', '#26c6da', '#d4e157', '#ffa726',
  '#8d6e63', '#7e57c2',
];

function getMonthRange(year: number, month: number): { start: string; end: string } {
  const lastDay = new Date(year, month, 0).getDate();
  const padded = String(month).padStart(2, '0');
  return {
    start: `${year}-${padded}-01`,
    end: `${year}-${padded}-${String(lastDay).padStart(2, '0')}`,
  };
}

function getYearRange(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export function AnalyticsPage() {
  const now = new Date();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // 期間・ビューは URL に保持（戻ると復元される）。展開中アコーディオンのみローカル。
  const periodMode = (searchParams.get('period') as PeriodMode) || 'month';
  const year = Number(searchParams.get('y')) || now.getFullYear();
  const month = Number(searchParams.get('m')) || now.getMonth() + 1;
  const viewMode = (searchParams.get('view') as ViewMode) || 'monthly';
  const categoryViewType = (searchParams.get('ctype') as 'income' | 'expense') || 'expense';

  const setParams = (updates: Record<string, string | number | null>, replace = true) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) next.delete(key); else next.set(key, String(value));
      }
      return next;
    }, { replace });
  };
  const setPeriodMode = (v: PeriodMode) => setParams({ period: v });
  const setViewMode = (v: ViewMode) => setParams({ view: v });
  const setCategoryViewType = (v: 'income' | 'expense') => setParams({ ctype: v });

  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  const toggleCategory = (id: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // 項目行タップ → 履歴へ遷移し、その取引の詳細シートを開く
  const showTxnDetail = (txn: IncomeTxn | ExpenseTxn) => {
    const [y, m] = txn.date.split('-');
    navigate(`/history?view=list&y=${Number(y)}&m=${Number(m)}&txn=${txn.id}`);
  };

  const { funds, methods, categories, transactions } = useAppData();
  const allBalances = calculateAllBalances(funds, transactions);

  const { start, end } = periodMode === 'month'
    ? getMonthRange(year, month)
    : getYearRange(year);

  const periodLabel = periodMode === 'month' ? `${year}年${month}月` : `${year}年`;

  const goToPrev = () => {
    if (periodMode === 'month') {
      if (month === 1) setParams({ y: year - 1, m: 12 }); else setParams({ m: month - 1 });
    } else {
      setParams({ y: year - 1 });
    }
  };

  const goToNext = () => {
    if (periodMode === 'month') {
      if (month === 12) setParams({ y: year + 1, m: 1 }); else setParams({ m: month + 1 });
    } else {
      setParams({ y: year + 1 });
    }
  };

  const swipeHandlers = useSwipe(goToNext, goToPrev);

  const incomeTotal = calculateIncomeTotal(transactions, start, end);
  const expenseTotal = calculateExpenseTotal(transactions, start, end);
  const net = incomeTotal - expenseTotal;

  const getMonthlyBreakdown = () =>
    Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const { start: s, end: e } = getMonthRange(year, m);
      return {
        month: m,
        income: calculateIncomeTotal(transactions, s, e),
        expense: calculateExpenseTotal(transactions, s, e),
      };
    });

  const incomeByCategory = calculateIncomeByCategory(transactions, start, end);
  const expenseByCategory = calculateExpenseByCategory(transactions, start, end);
  const expenseByMethod = calculateExpenseByMethod(transactions, start, end);

  const renderCategoryBars = (dataMap: Map<string, number>, categoryType: 'income' | 'expense') => {
    const parentCategories = categories.filter(c => c.type === categoryType && !c.parentId);
    const total = Array.from(dataMap.values()).reduce((s, v) => s + v, 0);

    if (total === 0) {
      return <p className={styles.noData}>データなし</p>;
    }

    const parentAmounts = parentCategories
      .map(category => {
        const children = categories.filter(c => c.parentId === category.id);
        const direct = dataMap.get(category.id) || 0;
        const childTotal = children.reduce((s, c) => s + (dataMap.get(c.id) || 0), 0);
        return { category, amount: direct + childTotal };
      })
      .filter(({ amount }) => amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const max = Math.max(...parentAmounts.map(({ amount }) => amount));
    const palette = categoryType === 'income' ? INCOME_COLORS : EXPENSE_COLORS;
    const pieItems: PieItem[] = parentAmounts.map(({ category, amount }, i) => ({
      label: category.name,
      amount,
      color: palette[i % palette.length],
    }));

    return (
      <div>
        <div className={styles.pieWrap}>
          <DonutChart items={pieItems} total={total} />
          <div className={styles.legend}>
            {pieItems.map((item, i) => (
              <div key={i} className={styles.legendItem}>
                <span className={styles.legendDot} style={{ backgroundColor: item.color }} />
                <span className={styles.legendLabel}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.barSection}>
          {parentAmounts.map(({ category, amount }, i) => {
            const color = palette[i % palette.length];
            const isOpen = expandedCategories.has(category.id);
            const childIds = categories.filter(c => c.parentId === category.id).map(c => c.id);
            const categoryTxns = transactions
              .filter((txn): txn is IncomeTxn | ExpenseTxn => {
                if (txn.date < start || txn.date > end) return false;
                if (categoryType === 'income') return txn.kind === 'income' && txn.categoryId === category.id;
                return txn.kind === 'expense' && (txn.categoryId === category.id || childIds.includes(txn.categoryId));
              })
              .sort((a, b) => b.date.localeCompare(a.date));
            return (
              <div key={category.id} className={styles.barRow}>
                <button className={styles.barHeader} onClick={() => toggleCategory(category.id)}>
                  <span className={styles.barName}>{category.name}</span>
                  <span className={styles.barValueRow}>
                    <span className={styles.barValue}>
                      {formatYen(amount)}
                      <span className={styles.barPct}>
                        ({Math.round((amount / total) * 100)}%)
                      </span>
                    </span>
                    <IconChevronDown size={16} className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`} />
                  </span>
                </button>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${(amount / max) * 100}%`, backgroundColor: color }} />
                </div>
                {isOpen && (
                  <div className={styles.accordion}>
                    {categoryTxns.length === 0 ? (
                      <p className={styles.accordionEmpty}>取引なし</p>
                    ) : categoryTxns.map(txn => {
                      const [, mm, dd] = txn.date.split('-');
                      const subCategory = txn.kind === 'expense' && txn.subId
                        ? categories.find(c => c.id === txn.subId)
                        : null;
                      const label = subCategory ? subCategory.name : (txn.memo || '─');
                      const sub = subCategory && txn.memo ? txn.memo : null;
                      return (
                        <button
                          key={txn.id}
                          className={styles.accordionRow}
                          onClick={() => showTxnDetail(txn)}
                        >
                          <span className={styles.accordionDate}>{parseInt(mm)}月{parseInt(dd)}日</span>
                          <span className={styles.accordionLabel}>
                            {label}
                            {sub && <span className={styles.accordionMemo}>{sub}</span>}
                          </span>
                          <span className={`${styles.accordionAmount} ${categoryType === 'income' ? styles.income : styles.expense}`}>
                            {formatYen(txn.amount)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMethodBars = () => {
    const methodTotal = Array.from(expenseByMethod.values()).reduce((s, v) => s + v, 0);
    const entries = methods
      .map(m => ({ method: m, amount: expenseByMethod.get(m.id) || 0 }))
      .filter(({ amount }) => amount > 0)
      .sort((a, b) => b.amount - a.amount);

    if (entries.length === 0) {
      return <p className={styles.noData}>データなし</p>;
    }

    const max = Math.max(...entries.map(({ amount }) => amount));

    return (
      <div className={styles.barSection}>
        {entries.map(({ method, amount }) => (
          <div key={method.id} className={styles.barRow}>
            <div className={styles.barHeader}>
              <span className={styles.barName}>{method.name}</span>
              <span className={styles.barValue}>
                {formatYen(amount)}
                {methodTotal > 0 && (
                  <span className={styles.barPct}>
                    ({Math.round((amount / methodTotal) * 100)}%)
                  </span>
                )}
              </span>
            </div>
            <div className={styles.barTrack}>
              <div
                className={styles.barFill}
                style={{ width: `${(amount / max) * 100}%`, backgroundColor: 'var(--expense)' }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className={styles.page} {...swipeHandlers}>
      <div className={styles.header}>
        <div className={styles.periodToggle}>
          {(['month', 'year'] as PeriodMode[]).map(mode => (
            <button
              key={mode}
              onClick={() => setPeriodMode(mode)}
              className={`${styles.periodBtn} ${periodMode === mode ? styles.active : ''}`}
            >
              {mode === 'month' ? '月' : '年'}
            </button>
          ))}
        </div>

        <div className={styles.periodNav}>
          <button onClick={goToPrev} className={styles.periodNavBtn}>← 前</button>
          <span className={styles.periodLabel}>{periodLabel}</span>
          <button onClick={goToNext} className={styles.periodNavBtn}>次 →</button>
        </div>

        <div className={styles.viewToggle}>
          {([
            { id: 'monthly', label: '月別' },
            { id: 'category', label: 'カテゴリ別' },
            { id: 'fund', label: '資金別' },
            { id: 'method', label: '方法別' },
          ] as { id: ViewMode; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setViewMode(id)}
              className={`${styles.viewBtn} ${viewMode === id ? styles.active : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.content}>
        {viewMode === 'monthly' && (
          <>
            {periodMode === 'month' ? (
              <>
                <div className={`${styles.summaryCard} ${styles.incomeCard}`}>
                  <span className={styles.summaryLabel}>収入</span>
                  <span className={`${styles.summaryValue} ${styles.income}`}>
                    {formatYen(incomeTotal)}
                  </span>
                </div>
                <div className={`${styles.summaryCard} ${styles.expenseCard}`}>
                  <span className={styles.summaryLabel}>支出</span>
                  <span className={`${styles.summaryValue} ${styles.expense}`}>
                    {formatYen(expenseTotal)}
                  </span>
                </div>
                <div className={`${styles.summaryCard} ${styles.netCard}`}>
                  <span className={styles.summaryLabel}>収支</span>
                  <span className={`${styles.summaryValue} ${net >= 0 ? styles.pos : styles.neg}`}>
                    {formatYen(net)}
                  </span>
                </div>
              </>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>月</th>
                    <th className={styles.right}>収入</th>
                    <th className={styles.right}>支出</th>
                    <th className={styles.right}>収支</th>
                  </tr>
                </thead>
                <tbody>
                  {getMonthlyBreakdown().map(({ month: m, income, expense }) => {
                    const n = income - expense;
                    const hasData = income > 0 || expense > 0;
                    return (
                      <tr key={m}>
                        <td>{m}月</td>
                        <td className={`${styles.right} ${styles.tdIncome}`}>
                          {income > 0 ? `${formatYen(income)}` : '─'}
                        </td>
                        <td className={`${styles.right} ${styles.tdExpense}`}>
                          {expense > 0 ? `${formatYen(expense)}` : '─'}
                        </td>
                        <td className={`${styles.right} ${!hasData ? styles.tdMuted : n >= 0 ? styles.tdIncome : styles.tdExpense}`}>
                          {!hasData ? '─' : `${formatYen(n)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>合計</td>
                    <td className={`${styles.right} ${styles.tdIncome}`}>{formatYen(incomeTotal)}</td>
                    <td className={`${styles.right} ${styles.tdExpense}`}>{formatYen(expenseTotal)}</td>
                    <td className={`${styles.right} ${net >= 0 ? styles.tdIncome : styles.tdExpense}`}>
                      {formatYen(net)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </>
        )}

        {viewMode === 'category' && (
          <>
            <div className={styles.categoryTypeToggle}>
              {(['expense', 'income'] as const).map(type => (
                <button
                  key={type}
                  onClick={() => setCategoryViewType(type)}
                  className={`${styles.categoryTypeBtn} ${
                    categoryViewType === type
                      ? type === 'expense' ? styles.activeExpense : styles.activeIncome
                      : ''
                  }`}
                >
                  {type === 'expense' ? '支出' : '収入'}
                </button>
              ))}
            </div>
            <div className={styles.categoryCard}>
              {categoryViewType === 'expense'
                ? renderCategoryBars(expenseByCategory, 'expense')
                : renderCategoryBars(incomeByCategory, 'income')}
            </div>
          </>
        )}

        {viewMode === 'fund' && (
          <div className={styles.fundCard}>
            {funds.map(fund => {
              const { inflow, outflow } = calculateFundFlow(fund.id, transactions, start, end);
              const balance = allBalances.get(fund.id) || 0;
              return (
                <div key={fund.id} className={styles.fundRow}>
                  <p className={styles.fundName}>{fund.name}</p>
                  <div className={styles.fundGrid}>
                    <div className={`${styles.fundStat} ${styles.inflow}`}>
                      <p className={styles.fundStatLabel}>入</p>
                      <p className={`${styles.fundStatValue} ${styles.income}`}>
                        {formatYen(inflow)}
                      </p>
                    </div>
                    <div className={`${styles.fundStat} ${styles.outflow}`}>
                      <p className={styles.fundStatLabel}>出</p>
                      <p className={`${styles.fundStatValue} ${styles.expense}`}>
                        {formatYen(outflow)}
                      </p>
                    </div>
                    <div className={`${styles.fundStat} ${styles.balance}`}>
                      <p className={styles.fundStatLabel}>残高</p>
                      <p className={`${styles.fundStatValue} ${styles.neutral}`}>
                        {formatYen(balance, { signed: true })}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {viewMode === 'method' && (
          <div className={styles.categoryCard}>
            {renderMethodBars()}
          </div>
        )}
      </div>
    </div>
  );
}
