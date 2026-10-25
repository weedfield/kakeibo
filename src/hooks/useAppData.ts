import { useState, useEffect, useCallback } from 'react';
import {
  getAllFunds,
  getAllPaymentMethods,
  getAllCategories,
  getAllTransactions,
  getAllBudgets,
  getAllPresets,
} from '../data/db';
import { getActiveTransactions } from '../core/logic';
import type { Fund, PaymentMethod, Category, Txn, Budget, Preset } from '../core/types';

export interface AppData {
  funds: Fund[];
  methods: PaymentMethod[];
  categories: Category[];
  transactions: Txn[];
  budgets: Budget[];
  presets: Preset[];
  reload: () => Promise<void>;
}

export function useAppData(): AppData {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Txn[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);

  const reload = useCallback(async () => {
    const [fundsData, methodsData, categoriesData, txnsData, budgetsData, presetsData] = await Promise.all([
      getAllFunds(),
      getAllPaymentMethods(),
      getAllCategories(),
      getAllTransactions(),
      getAllBudgets(),
      getAllPresets(),
    ]);
    setFunds(fundsData);
    setMethods(methodsData);
    setCategories(categoriesData);
    // superseded / voided を除いた有効な取引のみを全画面へ渡す（docs/money-design.md §2.3）
    setTransactions(getActiveTransactions(txnsData));
    setBudgets(budgetsData);
    setPresets(presetsData);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { funds, methods, categories, transactions, budgets, presets, reload };
}
