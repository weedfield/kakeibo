import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addTransaction, supersedeTransaction, addPreset } from '../../data/db';
import { useAppData } from '../../hooks/useAppData';
import { computeDeductions, calculateBalance } from '../../core/logic';
import { generateId, getTodayString, formatYen, getCurrentMonthRange } from '../../core/utils';
import { NumberPad } from '../molecules/NumberPad';
import { Chip } from '../atoms/Chip';
import type { Txn, Preset, ExpenseTxn } from '../../core/types';
import styles from './InputPage.module.scss';

type InputKind = 'expense' | 'income' | 'transfer';

export function InputPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');

  const [kind, setKind] = useState<InputKind>('expense');
  const [amount, setAmount] = useState('');
  const [lineItems, setLineItems] = useState<number[]>([]);
  const [date, setDate] = useState(getTodayString());
  const [memo, setMemo] = useState('');

  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSubId, setSelectedSubId] = useState('');

  const [selectedFundId, setSelectedFundId] = useState('');
  const [selectedIncomeCategoryId, setSelectedIncomeCategoryId] = useState('');

  const [fromFundId, setFromFundId] = useState('');
  const [toFundId, setToFundId] = useState('');

  const [toast, setToast] = useState<string | null>(null);

  const { funds, methods, categories, transactions, budgets, presets, reload } = useAppData();

  // 編集対象は URL の ?edit=<id> から引く（id 指定なら新規入力）
  const editingTxn = editId ? transactions.find((t) => t.id === editId) ?? null : null;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1000);
  };

  // editId が変わったときだけフォームへ投入する（transactions の再取得では再投入しない）
  useEffect(() => {
    const editingTxn = editId ? transactions.find((t) => t.id === editId) : null;
    if (!editingTxn) return;
    if (editingTxn.kind === 'adjustment') return; // 残高調整は入力画面では編集しない
    setKind(editingTxn.kind);
    setAmount(String(editingTxn.amount));
    setLineItems([]);
    setDate(editingTxn.date);
    setMemo(editingTxn.memo);
    if (editingTxn.kind === 'expense') {
      setSelectedMethodId(editingTxn.methodId);
      setSelectedCategoryId(editingTxn.categoryId);
      setSelectedSubId(editingTxn.subId ?? '');
    } else if (editingTxn.kind === 'income') {
      setSelectedFundId(editingTxn.fundId);
      setSelectedIncomeCategoryId(editingTxn.categoryId);
    } else {
      setFromFundId(editingTxn.fromFundId);
      setToFundId(editingTxn.toFundId);
    }
    // editId のみに依存（lookup は effect 内で実施）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const currentNum = parseInt(amount) || 0;
  const totalAmount = lineItems.reduce((s, n) => s + n, 0) + currentNum;

  const addLineItem = () => {
    if (currentNum <= 0) return;
    setLineItems([...lineItems, currentNum]);
    setAmount('');
  };

  const removeLineItem = (idx: number) => {
    setLineItems(lineItems.filter((_, i) => i !== idx));
  };

  const resetForm = () => {
    setAmount('');
    setLineItems([]);
    setMemo('');
    setDate(getTodayString());
    setSelectedMethodId('');
    setSelectedCategoryId('');
    setSelectedSubId('');
    setSelectedFundId('');
    setSelectedIncomeCategoryId('');
    setFromFundId('');
    setToFundId('');
  };

  const handleSave = async () => {
    const amountNum = totalAmount;
    if (isNaN(amountNum) || amountNum <= 0) return;

    const isEditing = !!editingTxn;
    const txnsForBalance = isEditing
      ? transactions.filter((t) => t.id !== editingTxn!.id)
      : transactions;

    let txn: Txn;

    if (kind === 'expense') {
      if (!selectedMethodId || !selectedCategoryId) return;
      const method = methods.find((m) => m.id === selectedMethodId);
      if (!method) return;
      const primaryFund = funds.find((f) => f.id === method.primaryFundId);
      if (!primaryFund) return;
      const primaryBalance = calculateBalance(primaryFund, txnsForBalance);
      const deductions = computeDeductions(method, amountNum, primaryBalance);
      txn = {
        id: generateId(),
        kind: 'expense',
        date,
        amount: amountNum,
        methodId: selectedMethodId,
        categoryId: selectedCategoryId,
        subId: selectedSubId || null,
        memo,
        deductions,
      };
    } else if (kind === 'income') {
      if (!selectedFundId || !selectedIncomeCategoryId) return;
      txn = {
        id: generateId(),
        kind: 'income',
        date,
        amount: amountNum,
        fundId: selectedFundId,
        categoryId: selectedIncomeCategoryId,
        memo,
      };
    } else {
      if (!fromFundId || !toFundId || fromFundId === toFundId) return;
      txn = {
        id: generateId(),
        kind: 'transfer',
        date,
        amount: amountNum,
        fromFundId,
        toFundId,
        memo,
      };
    }

    try {
      if (isEditing) {
        // 編集＝差し替え：旧を superseded にして修正後を新 active レコードで追記
        await supersedeTransaction(editingTxn!.id, txn);
        navigate('/history');
      } else {
        await addTransaction(txn);
        resetForm();
        await reload();
        showToast('登録しました');
      }
    } catch (e) {
      console.error('保存エラー:', e);
      alert('保存に失敗しました。コンソールを確認してください。');
    }
  };

  const getDeductionPreview = () => {
    if (kind !== 'expense' || !selectedMethodId || totalAmount <= 0) return null;
    const method = methods.find((m) => m.id === selectedMethodId);
    if (!method) return null;
    const primaryFund = funds.find((f) => f.id === method.primaryFundId);
    if (!primaryFund) return null;
    const amountNum = totalAmount;
    const txnsForBalance = editingTxn
      ? transactions.filter((t) => t.id !== editingTxn.id)
      : transactions;
    const primaryBalance = calculateBalance(primaryFund, txnsForBalance);
    const deductions = computeDeductions(method, amountNum, primaryBalance);
    if (deductions.length <= 1) return null;
    return (
      <div className={styles.deductionPreview}>
        <p className={styles.deductionPreviewTitle}>内訳</p>
        {deductions.map((ded, idx) => {
          const fund = funds.find((f) => f.id === ded.fundId);
          return (
            <div key={idx} className={styles.deductionPreviewRow}>
              <span>{fund?.name}</span>
              <span>{formatYen(ded.amount)}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const renderBudgetHint = (categoryId: string, bySub: boolean) => {
    const budget = budgets.find(b => b.categoryId === categoryId);
    if (!budget) return null;
    const { start, end } = getCurrentMonthRange();
    const spent = transactions
      .filter((t): t is ExpenseTxn => t.kind === 'expense' && t.date >= start && t.date <= end
        && (bySub ? t.subId === categoryId : t.categoryId === categoryId))
      .reduce((s, t) => s + t.amount, 0);
    const remaining = budget.amount - spent;
    const isOver = remaining < 0;
    const label = bySub ? '小分類の残り予算' : '今月の残り予算';
    return (
      <p className={`${styles.budgetHint} ${isOver ? styles.budgetHintOver : ''}`}>
        {label}：{isOver
          ? `${formatYen(remaining)} オーバー`
          : `${formatYen(remaining)} / ${formatYen(budget.amount)}`}
      </p>
    );
  };

  const activeCategories = categories.filter(c => !c.archived);
  const expenseCategories = activeCategories.filter((c) => c.type === 'expense' && !c.parentId);
  const incomeCategories = activeCategories.filter((c) => c.type === 'income');
  const subcategories = selectedCategoryId
    ? activeCategories.filter((c) => c.parentId === selectedCategoryId)
    : [];

  // 参照先が削除/アーカイブ済みのプリセットは表示しない
  const validPresets = presets.filter((p) => {
    const methodOk = methods.some((m) => m.id === p.methodId);
    const categoryOk = activeCategories.some((c) => c.id === p.categoryId);
    const subOk = !p.subId || activeCategories.some((c) => c.id === p.subId);
    return methodOk && categoryOk && subOk;
  });

  const applyPreset = (preset: Preset) => {
    setSelectedMethodId(preset.methodId);
    setSelectedCategoryId(preset.categoryId);
    setSelectedSubId(preset.subId ?? '');
    if (preset.defaultAmount) {
      setLineItems([]);
      setAmount(String(preset.defaultAmount));
    }
  };

  const isPresetActive = (preset: Preset) =>
    preset.methodId === selectedMethodId &&
    preset.categoryId === selectedCategoryId &&
    (preset.subId ?? '') === selectedSubId;

  // 現在の支払い方法＋カテゴリの組み合わせが既にプリセット化されているか
  const currentMatchesPreset = validPresets.some(isPresetActive);

  const saveCurrentAsPreset = async () => {
    if (!selectedMethodId || !selectedCategoryId) return;
    const defaultName = [
      categories.find((c) => c.id === selectedCategoryId)?.name,
      selectedSubId ? categories.find((c) => c.id === selectedSubId)?.name : null,
    ].filter(Boolean).join('・');
    const name = window.prompt('「よく使う」の名前', defaultName || '');
    if (name === null) return;
    await addPreset({
      id: generateId(),
      name: name.trim() || defaultName || '無名',
      methodId: selectedMethodId,
      categoryId: selectedCategoryId,
      subId: selectedSubId || null,
      order: presets.length,
    });
    await reload();
    showToast('「よく使う」に登録しました');
  };

  const canSave =
    totalAmount > 0 &&
    date &&
    ((kind === 'expense' && selectedMethodId && selectedCategoryId) ||
      (kind === 'income' && selectedFundId && selectedIncomeCategoryId) ||
      (kind === 'transfer' && fromFundId && toFundId && fromFundId !== toFundId));

  return (
    <div className={styles.page}>
      {toast && <div className={styles.toast}>{toast}</div>}
      <div className={styles.scroll}>
        <div className={styles.kindToggle}>
          <button
            onClick={() => setKind('expense')}
            className={`${styles.kindBtn} ${kind === 'expense' ? styles.activeExpense : ''}`}
          >
            支出
          </button>
          <button
            onClick={() => setKind('income')}
            className={`${styles.kindBtn} ${kind === 'income' ? styles.activeIncome : ''}`}
          >
            収入
          </button>
          <button
            onClick={() => setKind('transfer')}
            className={`${styles.kindBtn} ${kind === 'transfer' ? styles.activeTransfer : ''}`}
          >
            振替
          </button>
        </div>

        <div className={styles.amountCard}>
          <p className={styles.amountLabel}>金額</p>
          <p className={styles.amountValue}>{formatYen(currentNum)}</p>

          <button
            type="button"
            className={styles.addItemBtn}
            onClick={addLineItem}
            disabled={currentNum <= 0}
          >
            ＋ 明細を追加
          </button>

          {lineItems.length > 0 && (
            <div className={styles.itemList}>
              {lineItems.map((n, i) => (
                <div key={i} className={styles.itemRow}>
                  <span>{formatYen(n)}</span>
                  <button
                    type="button"
                    className={styles.itemRemove}
                    onClick={() => removeLineItem(i)}
                    aria-label="削除"
                  >
                    ×
                  </button>
                </div>
              ))}
              <div className={styles.itemTotal}>
                <span>合計{currentNum > 0 ? '（入力中を含む）' : ''}</span>
                <span>{formatYen(totalAmount)}</span>
              </div>
            </div>
          )}
        </div>

        <NumberPad value={amount} onChange={setAmount} />

        {kind === 'expense' && (
          <>
            {validPresets.length > 0 && (
              <div>
                <label className={styles.fieldLabel}>よく使う</label>
                <div className={styles.chips}>
                  {validPresets.map((preset) => (
                    <Chip
                      key={preset.id}
                      label={preset.name}
                      selected={isPresetActive(preset)}
                      onClick={() => applyPreset(preset)}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className={styles.fieldLabel}>支払い方法</label>
              <div className={styles.chips}>
                {methods.map((method) => (
                  <Chip
                    key={method.id}
                    label={method.name}
                    selected={selectedMethodId === method.id}
                    onClick={() => setSelectedMethodId(method.id)}
                  />
                ))}
              </div>
            </div>

            {getDeductionPreview()}

            <div>
              <label className={styles.fieldLabel}>カテゴリ</label>
              <div className={styles.chips}>
                {expenseCategories.map((category) => (
                  <Chip
                    key={category.id}
                    label={category.name}
                    selected={selectedCategoryId === category.id}
                    onClick={() => { setSelectedCategoryId(category.id); setSelectedSubId(''); }}
                  />
                ))}
              </div>
              {selectedCategoryId && renderBudgetHint(selectedCategoryId, false)}
            </div>

            {subcategories.length > 0 && (
              <div>
                <label className={styles.fieldLabel}>小分類（任意）</label>
                <div className={styles.chips}>
                  {subcategories.map((sub) => (
                    <Chip
                      key={sub.id}
                      label={sub.name}
                      selected={selectedSubId === sub.id}
                      onClick={() => setSelectedSubId(sub.id)}
                    />
                  ))}
                </div>
                {selectedSubId && renderBudgetHint(selectedSubId, true)}
              </div>
            )}
          </>
        )}

        {kind === 'income' && (
          <>
            <div>
              <label className={styles.fieldLabel}>入金先</label>
              <div className={styles.chips}>
                {funds.map((fund) => (
                  <Chip
                    key={fund.id}
                    label={fund.name}
                    selected={selectedFundId === fund.id}
                    onClick={() => setSelectedFundId(fund.id)}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className={styles.fieldLabel}>カテゴリ</label>
              <div className={styles.chips}>
                {incomeCategories.map((category) => (
                  <Chip
                    key={category.id}
                    label={category.name}
                    selected={selectedIncomeCategoryId === category.id}
                    onClick={() => setSelectedIncomeCategoryId(category.id)}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {kind === 'transfer' && (
          <>
            <div>
              <label className={styles.fieldLabel}>移動元</label>
              <div className={styles.chips}>
                {funds.map((fund) => (
                  <Chip
                    key={fund.id}
                    label={fund.name}
                    selected={fromFundId === fund.id}
                    onClick={() => setFromFundId(fund.id)}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className={styles.fieldLabel}>移動先</label>
              <div className={styles.chips}>
                {funds.map((fund) => (
                  <Chip
                    key={fund.id}
                    label={fund.name}
                    selected={toFundId === fund.id}
                    onClick={() => setToFundId(fund.id)}
                  />
                ))}
              </div>
            </div>
          </>
        )}

        <div>
          <label className={styles.fieldLabel}>日付</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={styles.input}
          />
        </div>

        <div>
          <label className={styles.fieldLabel}>メモ（任意）</label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="メモを入力"
            className={styles.input}
          />
        </div>

        <button onClick={handleSave} disabled={!canSave} className={styles.saveBtn}>
          {editingTxn ? '更新' : '保存'}
        </button>

        {kind === 'expense' && selectedMethodId && selectedCategoryId && !currentMatchesPreset && (
          <button
            type="button"
            className={styles.savePresetBtn}
            onClick={saveCurrentAsPreset}
          >
            ＋ この組み合わせを「よく使う」に登録
          </button>
        )}
      </div>
    </div>
  );
}
