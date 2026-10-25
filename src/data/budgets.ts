import { getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { Budget } from '../core/types';

export async function getAllBudgets(): Promise<Budget[]> {
  const snap = await getDocs(col('budgets'));
  return snap.docs.map(d => d.data() as Budget);
}

export async function setBudget(budget: Budget): Promise<void> {
  await setDoc(ref('budgets', budget.id), budget);
}

export async function deleteBudget(id: string): Promise<void> {
  await deleteDoc(ref('budgets', id));
}
