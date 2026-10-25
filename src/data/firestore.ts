import { collection, doc } from 'firebase/firestore';
import { firestoreDb, auth } from './firebase';

function uid(): string {
  const u = auth.currentUser;
  if (!u) throw new Error('Not authenticated');
  return u.uid;
}

// Mapsアプリと同一Firebaseプロジェクトを共有するため、
// コレクション名を kakeibo_ プレフィックスで分離している。
// Mapsアプリが使うコレクション: spots, categories
// 家計アプリが使うコレクション: kakeibo_funds, kakeibo_paymentMethods, kakeibo_categories, kakeibo_transactions
export function col(name: string) {
  return collection(firestoreDb, 'users', uid(), `kakeibo_${name}`);
}

export function ref(name: string, id: string) {
  return doc(firestoreDb, 'users', uid(), `kakeibo_${name}`, id);
}
