import { createContext, useContext, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import {
  getAllFunds,
  getAllPaymentMethods,
  getAllCategories,
  getAllTransactions,
  getAllBudgets,
  getAllPresets,
  getAllRecurringTxns,
} from '../data/db';
import { getActiveTransactions } from '../core/logic';
import type { Fund, PaymentMethod, Category, Txn, Budget, Preset, RecurringTxn } from '../core/types';

export interface AppData {
  funds: Fund[];
  methods: PaymentMethod[];
  categories: Category[];
  transactions: Txn[];
  budgets: Budget[];
  presets: Preset[];
  recurringTxns: RecurringTxn[];
  loading: boolean;        // 初回ロード中のみ true。以後の reload では false のまま（ちらつき防止）
  reload: () => Promise<void>;
}

const AppDataContext = createContext<AppData | null>(null);

// アプリ全体で1つだけデータを保持し、全画面で共有する。
// タブ切替で各ページが取り直さないため、画面遷移時のちらつき（空白）が起きない。
export function AppDataProvider({ children }: { children: ReactNode }) {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Txn[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [recurringTxns, setRecurringTxns] = useState<RecurringTxn[]>([]);
  const [loading, setLoading] = useState(true);
  const loadedOnce = useRef(false);

  const reload = useCallback(async () => {
    const [fundsData, methodsData, categoriesData, txnsData, budgetsData, presetsData, recurringData] = await Promise.all([
      getAllFunds(),
      getAllPaymentMethods(),
      getAllCategories(),
      getAllTransactions(),
      getAllBudgets(),
      getAllPresets(),
      getAllRecurringTxns(),
    ]);
    setFunds(fundsData);
    setMethods(methodsData);
    setCategories(categoriesData);
    // superseded / voided を除いた有効な取引のみを全画面へ渡す（docs/money-design.md §2.3）
    setTransactions(getActiveTransactions(txnsData));
    setBudgets(budgetsData);
    setPresets(presetsData);
    setRecurringTxns(recurringData);
    if (!loadedOnce.current) {
      loadedOnce.current = true;
      setLoading(false); // 初回だけスピナーを解除。以後の reload は裏で差し替えるだけ
    }
  }, []);

  const value: AppData = { funds, methods, categories, transactions, budgets, presets, recurringTxns, loading, reload };
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within <AppDataProvider>');
  return ctx;
}
