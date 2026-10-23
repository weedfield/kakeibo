import { useState, useEffect, Fragment } from 'react';
import { getAllCategories, getAllBudgets, setBudget, deleteBudget } from '../../../data/db';
import type { Category } from '../../../core/types';
import styles from './settings.module.scss';

export function BudgetsSettings() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [drafts, setDrafts] = useState<Map<string, string>>(new Map());
  const [saved, setSaved] = useState(false);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    const [fetchedCategories, buds] = await Promise.all([getAllCategories(), getAllBudgets()]);
    setCategories(fetchedCategories);
    const draftMap = new Map<string, string>();
    fetchedCategories.filter(c => c.type === 'expense').forEach(category => {
      const b = buds.find(b => b.categoryId === category.id);
      draftMap.set(category.id, b ? String(b.amount) : '');
    });
    setDrafts(draftMap);
  };

  const handleSave = async () => {
    const expenseCategories = categories.filter(c => c.type === 'expense');
    await Promise.all(expenseCategories.map(async category => {
      const val = drafts.get(category.id) || '';
      const amount = parseInt(val);
      const id = `budget-${category.id}`;
      if (val && !isNaN(amount) && amount > 0) {
        await setBudget({ id, categoryId: category.id, amount });
      } else {
        await deleteBudget(id);
      }
    }));
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const parentCategories = categories.filter(c => c.type === 'expense' && !c.parentId);
  const subsOf = (parentId: string) =>
    categories.filter(c => c.type === 'expense' && c.parentId === parentId);

  const renderInput = (category: Category, isSub: boolean) => (
    <div key={category.id} className={`${styles.budgetRow} ${isSub ? styles.budgetRowSub : ''}`}>
      <span className={isSub ? styles.rowNameSub : styles.rowName}>{category.name}</span>
      <div className={styles.budgetInputWrap}>
        <span className={styles.budgetYen}>¥</span>
        <input
          type="number"
          inputMode="numeric"
          value={drafts.get(category.id) || ''}
          onChange={e => setDrafts(prev => new Map(prev).set(category.id, e.target.value))}
          placeholder="─"
          className={styles.budgetInput}
        />
      </div>
    </div>
  );

  return (
    <>
      <div className={styles.card}>
        {parentCategories.length === 0 && <p className={styles.empty}>支出カテゴリがありません</p>}
        {parentCategories.map(parent => (
          <Fragment key={parent.id}>
            {renderInput(parent, false)}
            {subsOf(parent.id).map(sub => renderInput(sub, true))}
          </Fragment>
        ))}
      </div>
      {parentCategories.length > 0 && (
        <button onClick={handleSave} className={`${styles.addBtn} ${styles.budgetSaveBtn}`}>
          {saved ? '保存しました ✓' : '保存'}
        </button>
      )}
    </>
  );
}
