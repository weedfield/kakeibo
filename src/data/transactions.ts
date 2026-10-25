import { getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, writeBatch } from 'firebase/firestore';
import { firestoreDb } from './firebase';
import { col, ref } from './firestore';
import type { Txn } from '../core/types';

export async function getAllTransactions(): Promise<Txn[]> {
  const snap = await getDocs(col('transactions'));
  const txns = snap.docs.map(d => d.data() as Txn);
  return txns.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getTransaction(id: string): Promise<Txn | undefined> {
  const snap = await getDoc(ref('transactions', id));
  return snap.exists() ? (snap.data() as Txn) : undefined;
}

export async function addTransaction(txn: Txn): Promise<void> {
  // append-only: 登録日時と status(active) を付与（docs/money-design.md §2）
  const stamped: Txn = { status: 'active', createdAt: new Date().toISOString(), ...txn };
  await setDoc(ref('transactions', stamped.id), stamped);
}

/**
 * 編集 = 逆仕訳＋修正記帳（差し替え）。
 * 旧レコードは superseded にして、修正後を新 active レコードとして追記する。
 * 破壊しないので残高・履歴の整合が保たれる（docs/money-design.md §2.1）。
 */
export async function supersedeTransaction(oldId: string, newTxn: Txn): Promise<void> {
  const stamped: Txn = {
    status: 'active',
    createdAt: new Date().toISOString(),
    ...newTxn,
    replaces: oldId,
  };
  // 新 active の追記と旧 superseded 化を1トランザクションで（部分適用で二重計上が起きないように）
  const batch = writeBatch(firestoreDb);
  batch.set(ref('transactions', stamped.id), stamped);
  batch.update(ref('transactions', oldId), { status: 'superseded', supersededBy: stamped.id });
  await batch.commit();
}

/**
 * 削除 = void（取り消し）。物理削除せず status を voided にする（docs/money-design.md §2.2）。
 */
export async function voidTransaction(id: string): Promise<void> {
  await updateDoc(ref('transactions', id), { status: 'voided' });
  await pruneArchivedCategories();
}

async function pruneArchivedCategories(): Promise<void> {
  const [archivedSnap, txnSnap] = await Promise.all([
    getDocs(query(col('categories'), where('archived', '==', true))),
    getDocs(col('transactions')),
  ]);
  if (archivedSnap.empty) return;

  const referencedIds = new Set<string>();
  txnSnap.docs.forEach(d => {
    const txn = d.data() as Txn;
    // void された取引は参照とみなさない（ユーザー視点で消えているため）
    if ((txn.status ?? 'active') === 'voided') return;
    if (txn.kind === 'income')  referencedIds.add(txn.categoryId);
    if (txn.kind === 'expense') {
      referencedIds.add(txn.categoryId);
      if (txn.subId) referencedIds.add(txn.subId);
    }
    if (txn.kind === 'adjustment' && txn.categoryId) referencedIds.add(txn.categoryId);
  });

  const orphans = archivedSnap.docs.filter(d => !referencedIds.has(d.id));
  await Promise.all(orphans.map(d => deleteDoc(d.ref)));
}

export async function getTransactionsByDateRange(startDate: string, endDate: string): Promise<Txn[]> {
  const all = await getAllTransactions();
  return all.filter(t => t.date >= startDate && t.date <= endDate);
}
