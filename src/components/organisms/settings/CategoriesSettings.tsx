import { useState, useEffect } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  addCategory,
  updateCategory,
  deleteCategory,
} from '../../../data/db';
import { useAppData } from '../../../hooks/useAppData';
import { IconChevronDown } from '../../atoms/Icon';
import { generateId } from '../../../core/utils';
import type { Category, CategoryType } from '../../../core/types';
import styles from './settings.module.scss';

const sorted = (items: Category[]) =>
  [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

// ─── Sortable行コンポーネント ────────────────────────────────

interface ParentRowProps {
  category: Category;
  hasChildren: boolean;
  isExpanded: boolean;
  onEdit: (category: Category) => void;
  onToggle: () => void;
  children?: React.ReactNode;
}

function SortableParentRow({ category, hasChildren, isExpanded, onEdit, onToggle, children }: ParentRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: category.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
    >
      <div className={styles.row}>
        <button className={styles.dragHandleBtn} {...attributes} {...listeners}>⠿</button>
        <button className={styles.rowContent} onClick={() => onEdit(category)}>
          <span className={styles.rowName}>{category.name}</span>
        </button>
        {hasChildren ? (
          <button className={styles.chevronBtn} onClick={onToggle}>
            <IconChevronDown className={`${styles.chevron} ${isExpanded ? styles.chevronOpen : ''}`} />
          </button>
        ) : (
          <span className={styles.chevronPlaceholder} />
        )}
      </div>
      {isExpanded && children}
    </div>
  );
}

interface ChildRowProps {
  category: Category;
  onEdit: (category: Category) => void;
}

function SortableChildRow({ category, onEdit }: ChildRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: category.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
    >
      <div className={styles.childRow}>
        <button className={styles.dragHandleBtn} {...attributes} {...listeners}>⠿</button>
        <button className={styles.rowContent} onClick={() => onEdit(category)}>
          <span className={styles.childName}>{category.name}</span>
        </button>
      </div>
    </div>
  );
}

// ─── メインコンポーネント ─────────────────────────────────────

export function CategoriesSettings() {
  const { categories: sharedCategories, reload } = useAppData();
  // ドラッグ中の楽観更新のためローカルに持ち、共有データの更新で同期する（初期値が埋まるのでちらつかない）
  const [categories, setCategories] = useState<Category[]>(sharedCategories);
  useEffect(() => { setCategories(sharedCategories); }, [sharedCategories]);
  const [viewType, setViewType] = useState<CategoryType>('expense');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [categoryType, setCategoryType] = useState<CategoryType>('expense');
  const [parentId, setParentId] = useState<string | null>(null);
  const [editParentId, setEditParentId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const active = categories.filter(c => !c.archived);
  const parentCategories = sorted(active.filter(c => c.type === viewType && !c.parentId));
  const childrenOf = (pid: string) => sorted(active.filter(c => c.parentId === pid));

  // ─── ドラッグ ───

  const handleDragStart = ({ active }: DragStartEvent) => setActiveId(String(active.id));

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || active.id === over.id) return;

    const isParentDrag = parentCategories.some(c => c.id === active.id);

    if (isParentDrag) {
      const oldIdx = parentCategories.findIndex(c => c.id === active.id);
      const newIdx = parentCategories.findIndex(c => c.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return;
      const reordered = arrayMove(parentCategories, oldIdx, newIdx).map((c, i) => ({ ...c, order: i }));
      setCategories(prev => {
        const rest = prev.filter(c => !reordered.some(r => r.id === c.id));
        return [...rest, ...reordered];
      });
      await Promise.all(reordered.map(c => updateCategory(c)));
      await reload();
    } else {
      const activeChild = categories.find(c => c.id === active.id);
      if (!activeChild?.parentId) return;
      const siblings = childrenOf(activeChild.parentId);
      const oldIdx = siblings.findIndex(c => c.id === active.id);
      const newIdx = siblings.findIndex(c => c.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return;
      const reordered = arrayMove(siblings, oldIdx, newIdx).map((c, i) => ({ ...c, order: i }));
      setCategories(prev => {
        const rest = prev.filter(c => !reordered.some(r => r.id === c.id));
        return [...rest, ...reordered];
      });
      await Promise.all(reordered.map(c => updateCategory(c)));
      await reload();
    }
  };

  // ─── 追加 ───

  const handleAdd = async () => {
    if (!name.trim()) return;
    await addCategory({
      id: `${categoryType}-${generateId()}`,
      name: name.trim(),
      type: categoryType,
      parentId,
      order: 0,
    });
    setName(''); setParentId(null); setShowForm(false);
    await reload();
  };

  // ─── 編集 ───

  const handleEditStart = (category: Category) => {
    setEditingCategory(category);
    setName(category.name);
    setEditParentId(category.parentId);
  };

  const handleEditClose = () => { setEditingCategory(null); setName(''); setEditParentId(null); };

  const handleEditSave = async () => {
    if (!editingCategory || !name.trim()) return;
    await updateCategory({ ...editingCategory, name: name.trim(), parentId: editParentId });
    handleEditClose();
    await reload();
  };

  const handleDelete = async (category: Category) => {
    const children = categories.filter(c => c.parentId === category.id);
    const msg = children.length > 0
      ? `「${category.name}」とその小分類 ${children.length} 件を削除しますか？`
      : `「${category.name}」を削除しますか？`;
    if (confirm(msg)) {
      await deleteCategory(category.id);
      handleEditClose();
      await reload();
    }
  };

  const activeCategory = activeId ? categories.find(c => c.id === activeId) : null;

  return (
    <>
      <div className={styles.typeToggle}>
        {(['expense', 'income'] as CategoryType[]).map(type => (
          <button key={type} onClick={() => setViewType(type)}
            className={`${styles.typeBtn} ${
              viewType === type ? (type === 'expense' ? styles.activeExpense : styles.activeIncome) : ''
            }`}>
            {type === 'expense' ? '支出' : '収入'}
          </button>
        ))}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className={styles.card}>
          <SortableContext items={parentCategories.map(c => c.id)} strategy={verticalListSortingStrategy}>
            {parentCategories.map(category => {
              const children = childrenOf(category.id);
              const isExpanded = expandedIds.has(category.id);
              return (
                <SortableParentRow
                  key={category.id}
                  category={category}
                  hasChildren={children.length > 0}
                  isExpanded={isExpanded}
                  onEdit={handleEditStart}
                  onToggle={() => setExpandedIds(prev => {
                    const next = new Set(prev);
                    next.has(category.id) ? next.delete(category.id) : next.add(category.id);
                    return next;
                  })}
                >
                  <SortableContext items={children.map(c => c.id)} strategy={verticalListSortingStrategy}>
                    {children.map(child => (
                      <SortableChildRow key={child.id} category={child} onEdit={handleEditStart} />
                    ))}
                  </SortableContext>
                </SortableParentRow>
              );
            })}
          </SortableContext>
          {parentCategories.length === 0 && <p className={styles.empty}>カテゴリがありません</p>}
        </div>

        <DragOverlay>
          {activeCategory && (
            <div className={`${styles.card} ${styles.dragOverlayItem}`}>
              <div className={activeCategory.parentId ? styles.childRow : styles.row}>
                <span className={styles.dragHandleBtn}>⠿</span>
                <span className={activeCategory.parentId ? styles.childName : styles.rowName}>
                  {activeCategory.name}
                </span>
              </div>
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {showForm ? (
        <div className={styles.form}>
          <p className={styles.formTitle}>カテゴリを追加</p>
          <div>
            <label className={styles.fieldLabel}>種別</label>
            <div className={styles.segSmall}>
              {(['expense', 'income'] as CategoryType[]).map(type => (
                <button key={type}
                  onClick={() => { setCategoryType(type); setParentId(null); }}
                  className={`${styles.segSmallBtn} ${
                    categoryType === type ? (type === 'expense' ? styles.activeExpense : styles.activeIncome) : ''
                  }`}>
                  {type === 'expense' ? '支出' : '収入'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={styles.fieldLabel}>名前</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)}
              placeholder="カテゴリ名" className={styles.input} />
          </div>
          <div>
            <label className={styles.fieldLabel}>親カテゴリ（小分類にする場合）</label>
            <select value={parentId || ''} onChange={e => setParentId(e.target.value || null)}
              className={styles.select}>
              <option value="">なし（大分類）</option>
              {active.filter(c => c.type === categoryType && !c.parentId).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className={styles.formBtns}>
            <button onClick={() => setShowForm(false)} className={styles.cancelBtn}>キャンセル</button>
            <button onClick={handleAdd} disabled={!name.trim()} className={styles.addBtn}>追加</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowForm(true)} className={styles.addTrigger}>
          ＋ カテゴリを追加
        </button>
      )}

      {editingCategory && (
        <div className={styles.confirmOverlay} onClick={handleEditClose}>
          <div className={styles.editSheet} onClick={e => e.stopPropagation()}>
            <div className={styles.dragHandle} />
            <p className={styles.formTitle}>{editingCategory.name}</p>
            <div>
              <label className={styles.fieldLabel}>名前</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)}
                className={styles.input} />
            </div>
            <div>
              <label className={styles.fieldLabel}>親カテゴリ</label>
              <select value={editParentId || ''} onChange={e => setEditParentId(e.target.value || null)}
                className={styles.select}>
                <option value="">なし（大分類）</option>
                {active
                  .filter(c => c.type === editingCategory.type && !c.parentId && c.id !== editingCategory.id)
                  .map(c => <option key={c.id} value={c.id}>{c.name}</option>)
                }
              </select>
            </div>
            <div className={styles.sheetBtns}>
              <button onClick={() => handleDelete(editingCategory)} className={styles.deleteRecurringBtn}>削除</button>
              <button onClick={handleEditSave} disabled={!name.trim()} className={styles.addBtn}>保存</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
