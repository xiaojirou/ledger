"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_CATEGORIES, THEMES } from "@/lib/constants";
import { generateId } from "@/lib/format";
import { ledgerRepo } from "@/lib/repository";
import {
  Category,
  LedgerBackup,
  ThemeConfig,
  ThemeId,
  Transaction,
  TransactionType,
} from "@/types/ledger";

interface LedgerContextValue {
  ready: boolean;
  categories: Category[];
  transactions: Transaction[];
  themeId: ThemeId;
  theme: ThemeConfig;
  toast: string | null;
  showToast: (msg: string) => void;
  addTransaction: (input: {
    category_id: string;
    type: TransactionType;
    amount_cents: number;
    note: string;
    occurred_on: string;
  }) => void;
  updateTransaction: (
    id: string,
    input: {
      category_id: string;
      type: TransactionType;
      amount_cents: number;
      note: string;
      occurred_on: string;
    }
  ) => void;
  deleteTransaction: (id: string) => void;
  addCategory: (input: { name: string; type: TransactionType; icon: string }) => void;
  deleteCategory: (id: string) => void;
  toggleCategoryVisibility: (id: string) => void;
  setTheme: (id: ThemeId) => void;
  importBackup: (backup: LedgerBackup, mode: "replace" | "merge") => void;
  clearAllTransactions: () => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [themeId, setThemeId] = useState<ThemeId>("shark-yellow");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    ledgerRepo.ensureInitialized();
    const cats = ledgerRepo.getCategories();
    const txs = ledgerRepo.getTransactions();
    const savedTheme = ledgerRepo.getTheme();
    setCategories(cats);
    setTransactions(txs);
    setThemeId(savedTheme);
    setReady(true);
  }, []);

  const theme = THEMES[themeId] || THEMES["shark-yellow"];

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.style.setProperty("--brand-color", theme.brand);
    document.documentElement.style.setProperty("--brand-text-color", theme.brandText);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", theme.brand);
    }
  }, [theme]);

  const addTransaction = useCallback(
    (input: {
      category_id: string;
      type: TransactionType;
      amount_cents: number;
      note: string;
      occurred_on: string;
    }) => {
      const now = new Date().toISOString();
      const tx: Transaction = {
        id: generateId("tx"),
        ...input,
        created_at: now,
        updated_at: now,
      };
      setTransactions((prev) => {
        const next = [tx, ...prev];
        ledgerRepo.saveTransactions(next);
        return next;
      });
      showToast("记账成功");
    },
    [showToast]
  );

  const updateTransaction = useCallback(
    (
      id: string,
      input: {
        category_id: string;
        type: TransactionType;
        amount_cents: number;
        note: string;
        occurred_on: string;
      }
    ) => {
      const now = new Date().toISOString();
      setTransactions((prev) => {
        const next = prev.map((tx) =>
          tx.id === id ? { ...tx, ...input, updated_at: now } : tx
        );
        ledgerRepo.saveTransactions(next);
        return next;
      });
      showToast("已更新记录");
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      setTransactions((prev) => {
        const next = prev.filter((tx) => tx.id !== id);
        ledgerRepo.saveTransactions(next);
        return next;
      });
      showToast("已删除记录");
    },
    [showToast]
  );

  const addCategory = useCallback(
    (input: { name: string; type: TransactionType; icon: string }) => {
      const now = new Date().toISOString();
      setCategories((prev) => {
        const sameType = prev.filter((c) => c.type === input.type);
        const maxOrder = sameType.reduce((m, c) => Math.max(m, c.sort_order), 0);
        const created: Category = {
          id: generateId("cat"),
          name: input.name.trim().slice(0, 6),
          type: input.type,
          icon: input.icon,
          sort_order: maxOrder + 1,
          is_default: false,
          created_at: now,
        };
        const next = [...prev, created];
        ledgerRepo.saveCategories(next);
        return next;
      });
      showToast("已添加分类");
    },
    [showToast]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      setCategories((prev) => {
        const next = prev.filter((c) => c.id !== id || c.is_default);
        ledgerRepo.saveCategories(next);
        return next;
      });
      showToast("已删除分类");
    },
    [showToast]
  );

  const toggleCategoryVisibility = useCallback((id: string) => {
    setCategories((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, hidden: !c.hidden } : c
      );
      ledgerRepo.saveCategories(next);
      return next;
    });
  }, []);

  const setTheme = useCallback(
    (id: ThemeId) => {
      setThemeId(id);
      ledgerRepo.saveTheme(id);
      showToast(`已切换为「${THEMES[id].name}」`);
    },
    [showToast]
  );

  const importBackup = useCallback(
    (backup: LedgerBackup, mode: "replace" | "merge") => {
      if (mode === "replace") {
        const nextCats =
          Array.isArray(backup.categories) && backup.categories.length > 0
            ? backup.categories
            : DEFAULT_CATEGORIES;
        const nextTxs = Array.isArray(backup.transactions) ? backup.transactions : [];
        setCategories(nextCats);
        setTransactions(nextTxs);
        ledgerRepo.saveCategories(nextCats);
        ledgerRepo.saveTransactions(nextTxs);
        showToast(`已恢复 ${nextTxs.length} 条记录`);
      } else {
        setCategories((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const c of backup.categories || []) {
            if (!map.has(c.id)) map.set(c.id, c);
          }
          const merged = Array.from(map.values());
          ledgerRepo.saveCategories(merged);
          return merged;
        });
        setTransactions((prev) => {
          const map = new Map(prev.map((t) => [t.id, t]));
          let added = 0;
          for (const t of backup.transactions || []) {
            if (!map.has(t.id)) {
              map.set(t.id, t);
              added++;
            }
          }
          const merged = Array.from(map.values());
          ledgerRepo.saveTransactions(merged);
          showToast(`已合并新增 ${added} 条记录`);
          return merged;
        });
      }
    },
    [showToast]
  );

  const clearAllTransactions = useCallback(() => {
    setTransactions([]);
    ledgerRepo.saveTransactions([]);
    showToast("已清空所有账单记录");
  }, [showToast]);

  return (
    <LedgerContext.Provider
      value={{
        ready,
        categories,
        transactions,
        themeId,
        theme,
        toast,
        showToast,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addCategory,
        deleteCategory,
        toggleCategoryVisibility,
        setTheme,
        importBackup,
        clearAllTransactions,
      }}
    >
      {children}
    </LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger must be used inside LedgerProvider");
  }
  return ctx;
}
