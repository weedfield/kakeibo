import { getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { RecurringTxn } from '../core/types';

export async function getAllRecurringTxns(): Promise<RecurringTxn[]> {
  const snap = await getDocs(col('recurring'));
  return snap.docs.map(d => d.data() as RecurringTxn);
}

export async function addRecurringTxn(r: RecurringTxn): Promise<void> {
  await setDoc(ref('recurring', r.id), r);
}

export async function updateRecurringTxn(r: RecurringTxn): Promise<void> {
  await setDoc(ref('recurring', r.id), r);
}

export async function deleteRecurringTxn(id: string): Promise<void> {
  await deleteDoc(ref('recurring', id));
}
