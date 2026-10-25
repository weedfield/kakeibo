import { getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { PaymentMethod } from '../core/types';

export async function getAllPaymentMethods(): Promise<PaymentMethod[]> {
  const snap = await getDocs(col('paymentMethods'));
  return snap.docs.map(d => d.data() as PaymentMethod);
}

export async function getPaymentMethod(id: string): Promise<PaymentMethod | undefined> {
  const snap = await getDoc(ref('paymentMethods', id));
  return snap.exists() ? (snap.data() as PaymentMethod) : undefined;
}

export async function addPaymentMethod(method: PaymentMethod): Promise<void> {
  await setDoc(ref('paymentMethods', method.id), method);
}

export async function updatePaymentMethod(method: PaymentMethod): Promise<void> {
  await setDoc(ref('paymentMethods', method.id), method);
}

export async function deletePaymentMethod(id: string): Promise<void> {
  await deleteDoc(ref('paymentMethods', id));
}
