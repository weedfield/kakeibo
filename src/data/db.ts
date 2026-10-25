// Firestore データアクセスの集約窓口（barrel）。
// 実体はエンティティごとのモジュールに分割している。既存の import は
// `from '../data/db'` のまま変えずに済むよう、ここで re-export する。
export * from './funds';
export * from './paymentMethods';
export * from './categories';
export * from './transactions';
export * from './recurringTxns';
export * from './budgets';
export * from './presets';
