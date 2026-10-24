import { useState, useEffect } from 'react';
import {
  getAllPresets,
  getAllPaymentMethods,
  getAllCategories,
  addPreset,
  updatePreset,
  deletePreset,
} from '../../../data/db';
import { generateId, formatCurrency } from '../../../core/utils';
import type { Preset, PaymentMethod, Category } from '../../../core/types';
import styles from './settings.module.scss';

export function PresetsSettings() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);
  const [name, setName] = useState('');
  const [methodId, setMethodId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subId, setSubId] = useState('');
  const [defaultAmount, setDefaultAmount] = useState('');

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    const [presetsData, methodsData, categoriesData] = await Promise.all([
      getAllPresets(),
      getAllPaymentMethods(),
      getAllCategories(),
    ]);
    setPresets(presetsData);
    setMethods(methodsData);
    setCategories(categoriesData);
  };

  const activeCategories = categories.filter(c => !c.archived);
  const parentCategories = activeCategories.filter(c => c.type === 'expense' && !c.parentId);
  const subCategories = categoryId ? activeCategories.filter(c => c.parentId === categoryId) : [];

  const methodName = (id: string) => methods.find(m => m.id === id)?.name || '不明';
  const categoryName = (id: string) => categories.find(c => c.id === id)?.name || '不明';

  const resetForm = () => { setName(''); setMethodId(''); setCategoryId(''); setSubId(''); setDefaultAmount(''); };

  const parseAmount = () => {
    const n = parseInt(defaultAmount);
    return !isNaN(n) && n > 0 ? n : null;
  };

  const handleAdd = async () => {
    if (!name.trim() || !methodId || !categoryId) return;
    await addPreset({
      id: `preset-${generateId()}`,
      name: name.trim(),
      methodId,
      categoryId,
      subId: subId || null,
      defaultAmount: parseAmount(),
      order: presets.length,
    });
    resetForm();
    setShowForm(false);
    await loadData();
  };

  const handleEditStart = (preset: Preset) => {
    setEditingPreset(preset);
    setName(preset.name);
    setMethodId(preset.methodId);
    setCategoryId(preset.categoryId);
    setSubId(preset.subId || '');
    setDefaultAmount(preset.defaultAmount ? String(preset.defaultAmount) : '');
    setShowForm(false);
  };

  const handleEditClose = () => { setEditingPreset(null); resetForm(); };

  const handleEditSave = async () => {
    if (!editingPreset || !name.trim() || !methodId || !categoryId) return;
    await updatePreset({
      ...editingPreset,
      name: name.trim(),
      methodId,
      categoryId,
      subId: subId || null,
      defaultAmount: parseAmount(),
    });
    handleEditClose();
    await loadData();
  };

  const handleDelete = async (preset: Preset) => {
    if (confirm(`「${preset.name}」を削除しますか？`)) {
      await deletePreset(preset.id);
      handleEditClose();
      await loadData();
    }
  };

  const canSave = !!(name.trim() && methodId && categoryId);

  const formFields = (
    <>
      <div>
        <label className={styles.fieldLabel}>名前</label>
        <input type="text" value={name} onChange={e => setName(e.target.value)}
          placeholder="例：スーパー" className={styles.input} />
      </div>
      <div>
        <label className={styles.fieldLabel}>支払い方法</label>
        <select value={methodId} onChange={e => setMethodId(e.target.value)} className={styles.select}>
          <option value="">選択してください</option>
          {methods.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div>
        <label className={styles.fieldLabel}>カテゴリ</label>
        <select value={categoryId} onChange={e => { setCategoryId(e.target.value); setSubId(''); }} className={styles.select}>
          <option value="">選択してください</option>
          {parentCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {subCategories.length > 0 && (
        <div>
          <label className={styles.fieldLabel}>小分類（任意）</label>
          <select value={subId} onChange={e => setSubId(e.target.value)} className={styles.select}>
            <option value="">なし</option>
            {subCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className={styles.fieldLabel}>金額（任意）</label>
        <input type="number" inputMode="numeric" value={defaultAmount}
          onChange={e => setDefaultAmount(e.target.value)}
          placeholder="決まっていれば入力（例：240）" className={styles.input} />
      </div>
    </>
  );

  return (
    <>
      <div className={styles.card}>
        {presets.map(preset => (
          <button key={preset.id} className={styles.row} onClick={() => handleEditStart(preset)}>
            <div>
              <p className={styles.rowName}>{preset.name}</p>
              <p className={styles.rowMeta}>
                <span>{methodName(preset.methodId)}</span>
                <span>・{categoryName(preset.categoryId)}</span>
                {preset.subId && <span>› {categoryName(preset.subId)}</span>}
                {preset.defaultAmount ? <span>・¥{formatCurrency(preset.defaultAmount)}</span> : null}
              </p>
            </div>
          </button>
        ))}
        {presets.length === 0 && <p className={styles.empty}>「よく使う」がありません</p>}
      </div>

      {showForm ? (
        <div className={styles.form}>
          <p className={styles.formTitle}>「よく使う」を追加</p>
          {formFields}
          <div className={styles.formBtns}>
            <button onClick={() => { setShowForm(false); resetForm(); }} className={styles.cancelBtn}>キャンセル</button>
            <button onClick={handleAdd} disabled={!canSave} className={styles.addBtn}>追加</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowForm(true)} className={styles.addTrigger}>
          ＋ 「よく使う」を追加
        </button>
      )}

      {editingPreset && (
        <div className={styles.confirmOverlay} onClick={handleEditClose}>
          <div className={styles.editSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.dragHandle} />
            <p className={styles.formTitle}>{editingPreset.name}</p>
            {formFields}
            <div className={styles.sheetBtns}>
              <button onClick={() => handleDelete(editingPreset)} className={styles.deleteRecurringBtn}>削除</button>
              <button onClick={handleEditSave} disabled={!canSave} className={styles.addBtn}>保存</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
