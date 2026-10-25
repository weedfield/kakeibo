import { getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { Category, Txn } from '../core/types';

export async function getAllCategories(): Promise<Category[]> {
  const snap = await getDocs(col('categories'));
  return snap.docs.map(d => d.data() as Category);
}

export async function getCategory(id: string): Promise<Category | undefined> {
  const snap = await getDoc(ref('categories', id));
  return snap.exists() ? (snap.data() as Category) : undefined;
}

export async function addCategory(category: Category): Promise<void> {
  await setDoc(ref('categories', category.id), category);
}

export async function updateCategory(category: Category): Promise<void> {
  await setDoc(ref('categories', category.id), category);
}

export async function deleteCategory(id: string): Promise<void> {
  const childSnap = await getDocs(query(col('categories'), where('parentId', '==', id)));
  const allIds = [id, ...childSnap.docs.map(d => d.id)];

  // 取引に参照されているか確認
  const txnSnap = await getDocs(col('transactions'));
  const isReferenced = txnSnap.docs.some(d => {
    const txn = d.data() as Txn;
    if (txn.kind === 'income')  return allIds.includes(txn.categoryId);
    if (txn.kind === 'expense') return allIds.includes(txn.categoryId) || (!!txn.subId && allIds.includes(txn.subId));
    return false;
  });

  if (isReferenced) {
    // 論理削除: archived フラグのみ更新
    await Promise.all([
      updateDoc(ref('categories', id), { archived: true }),
      ...childSnap.docs.map(d => updateDoc(d.ref, { archived: true })),
    ]);
  } else {
    // 物理削除
    await Promise.all([
      ...childSnap.docs.map(d => deleteDoc(d.ref)),
      deleteDoc(ref('categories', id)),
    ]);
  }
}
