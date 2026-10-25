import { getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { Fund } from '../core/types';

export async function getAllFunds(): Promise<Fund[]> {
  const snap = await getDocs(col('funds'));
  return snap.docs.map(d => d.data() as Fund);
}

export async function getFund(id: string): Promise<Fund | undefined> {
  const snap = await getDoc(ref('funds', id));
  return snap.exists() ? (snap.data() as Fund) : undefined;
}

export async function addFund(fund: Fund): Promise<void> {
  await setDoc(ref('funds', fund.id), fund);
}

export async function updateFund(fund: Fund): Promise<void> {
  await setDoc(ref('funds', fund.id), fund);
}

export async function deleteFund(id: string): Promise<void> {
  await deleteDoc(ref('funds', id));
}
