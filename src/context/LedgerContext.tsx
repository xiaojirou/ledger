"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { User } from "@supabase/supabase-js";
import { DEFAULT_CATEGORIES, THEMES } from "@/lib/constants";
import { generateId } from "@/lib/format";
import { ledgerRepo } from "@/lib/repository";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { cloudRepo } from "@/lib/supabaseRepository";
import {
  Category,
  LedgerBackup,
  ThemeConfig,
  ThemeId,
  Transaction,
  TransactionType,
} from "@/types/ledger";

export type SyncStatus = "local" | "syncing" | "synced" | "error";

interface LedgerContextValue {
  ready: boolean;
  categories: Category[];
  transactions: Transaction[];
  themeId: ThemeId;
  theme: ThemeConfig;
  monthlyBudgetCents: number;
  setMonthlyBudget: (budgetCents: number) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  // 云端状态与认证
  isCloudConfigured: boolean;
  user: User | null;
  syncStatus: SyncStatus;
  localBackupCount: number;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string) => Promise<{ error?: string; needsEmailConfirm?: boolean }>;
  signOut: () => Promise<void>;
  refreshCloudData: () => Promise<void>;
  uploadLocalToCloud: () => Promise<void>;
  // 业务操作
  addTransaction: (input: {
    category_id: string;
    type: TransactionType;
    amount_cents: number;
    note: string;
    occurred_on: string;
    exclude_from_budget?: boolean;
  }) => void;
  batchAddTransactions: (
    items: Array<{
      id?: string;
      category_id: string;
      type: TransactionType;
      amount_cents: number;
      note: string;
      occurred_on: string;
      exclude_from_budget?: boolean;
    }>
  ) => void;
  updateTransaction: (
    id: string,
    input: {
      category_id: string;
      type: TransactionType;
      amount_cents: number;
      note: string;
      occurred_on: string;
      exclude_from_budget?: boolean;
    }
  ) => void;
  toggleExcludeFromBudget: (id: string) => void;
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
  const [monthlyBudgetCents, setMonthlyBudgetCents] = useState<number>(0);
  const [toast, setToast] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [localBackupCount, setLocalBackupCount] = useState<number>(0);

  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);
  const transactionsRef = useRef<Transaction[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadLocalState = useCallback(() => {
    ledgerRepo.ensureInitialized();
    const cats = ledgerRepo.getCategories();
    const txs = ledgerRepo.getTransactions();
    const savedTheme = ledgerRepo.getTheme();
    const savedBudget = ledgerRepo.getMonthlyBudget();
    categoriesRef.current = cats;
    transactionsRef.current = txs;
    setCategories(cats);
    setTransactions(txs);
    setThemeId(savedTheme);
    setMonthlyBudgetCents(savedBudget);
    setLocalBackupCount(txs.length);
    setSyncStatus("local");
  }, []);

  const persistTransactionsLocally = useCallback((next: Transaction[]) => {
    if (userRef.current) {
      // 云端模式下本地仅缓存最近 500 条用于秒开，永不触发 localStorage 5MB 上限
      ledgerRepo.saveTransactionsCache(next, 500);
    } else {
      ledgerRepo.saveTransactions(next);
      setLocalBackupCount(next.length);
    }
  }, []);

  const syncFromCloud = useCallback(
    async (targetUser: User, silent = false) => {
      setSyncStatus("syncing");
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("云端同步超时（30s）")), 30000);
        });

        const { categories: cloudCats, transactions: cloudTxs } = await Promise.race([
          cloudRepo.fetchAll(targetUser.id),
          timeoutPromise,
        ]);

        let finalCats = cloudCats;
        if (finalCats.length === 0) {
          // 首次登录的新账号：自动初始化默认分类
          await cloudRepo.upsertCategories(targetUser.id, DEFAULT_CATEGORIES);
          finalCats = DEFAULT_CATEGORIES;
        }

        categoriesRef.current = finalCats;
        transactionsRef.current = cloudTxs;
        setCategories(finalCats);
        setTransactions(cloudTxs);
        // 同步缓存最近 500 条到本地，确保下次打开秒开且不超 5MB 上限
        ledgerRepo.saveCategories(finalCats);
        ledgerRepo.saveTransactionsCache(cloudTxs, 500);

        // 同步云端月度预算设置（若云端已有配置则覆盖本地）
        const cloudBudget = await cloudRepo.fetchMonthlyBudget(targetUser.id);
        if (cloudBudget !== null) {
          setMonthlyBudgetCents(cloudBudget);
          ledgerRepo.saveMonthlyBudget(cloudBudget);
        }

        setSyncStatus("synced");
        if (!silent) {
          showToast(`云端已同步（共 ${cloudTxs.length} 笔）`);
        }
      } catch (err) {
        console.error("Supabase sync error:", err);
        setSyncStatus("error");
        const reason = err instanceof Error ? err.message : "网络或配置异常";
        if (!silent) {
          showToast(`同步失败：${reason}`);
        }
      }
    },
    [showToast]
  );

  // 初始化本地数据（立即渲染首屏，不阻塞）& 后台监听 Supabase Auth 会话
  useEffect(() => {
    loadLocalState();
    // 立即结束首屏加载态，避免弱网/代理波动时卡死在“加载中...”
    setReady(true);

    const supabase = getSupabaseClient();
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const currentUser = data.session?.user || null;
        setUser(currentUser);
        if (currentUser) {
          void syncFromCloud(currentUser, true);
        }
      })
      .catch((err) => {
        console.error("Supabase getSession error:", err);
        if (mounted) {
          setSyncStatus("error");
        }
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;
        const nextUser = session?.user || null;
        setUser(nextUser);
        if (event === "SIGNED_IN" && nextUser) {
          void syncFromCloud(nextUser, true);
        } else if (event === "SIGNED_OUT") {
          loadLocalState();
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadLocalState, syncFromCloud]);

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

  const runCloudTask = useCallback(
    (task: (userId: string) => Promise<void>) => {
      const current = userRef.current;
      if (!current) return;
      setSyncStatus("syncing");
      task(current.id)
        .then(() => setSyncStatus("synced"))
        .catch((err) => {
          console.error("Cloud write failed:", err);
          setSyncStatus("error");
          showToast("云端同步失败，请稍后重试");
        });
    },
    [showToast]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { error: "尚未配置 Supabase 环境变量" };
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: error.message };
      }
      showToast("登录成功，正在同步云端数据");
      return {};
    },
    [showToast]
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ error?: string; needsEmailConfirm?: boolean }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { error: "尚未配置 Supabase 环境变量" };
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: error.message };
      }
      if (!data.session) {
        return { needsEmailConfirm: true };
      }
      showToast("注册成功，已开启云端同步");
      return {};
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    loadLocalState();
    showToast("已退出登录，切换回本地模式");
  }, [loadLocalState, showToast]);

  const refreshCloudData = useCallback(async () => {
    if (!userRef.current) return;
    await syncFromCloud(userRef.current, false);
  }, [syncFromCloud]);

  const uploadLocalToCloud = useCallback(async () => {
    const current = userRef.current;
    if (!current) return;
    const localCats = ledgerRepo.getCategories();
    const localTxs = ledgerRepo.getTransactions();
    setSyncStatus("syncing");
    try {
      await cloudRepo.upsertCategories(current.id, localCats);
      await cloudRepo.upsertTransactions(current.id, localTxs);
      await syncFromCloud(current, true);
      showToast(`已将本地 ${localTxs.length} 条记录合并至云端`);
    } catch (err) {
      console.error("Upload local failed:", err);
      setSyncStatus("error");
      showToast("上传本地数据失败");
    }
  }, [syncFromCloud, showToast]);

  const addTransaction = useCallback(
    (input: {
      category_id: string;
      type: TransactionType;
      amount_cents: number;
      note: string;
      occurred_on: string;
      exclude_from_budget?: boolean;
    }) => {
      const now = new Date().toISOString();
      const tx: Transaction = {
        id: generateId("tx"),
        ...input,
        exclude_from_budget: Boolean(input.exclude_from_budget),
        created_at: now,
        updated_at: now,
      };
      const next = [tx, ...transactionsRef.current];
      transactionsRef.current = next;
      setTransactions(next);
      persistTransactionsLocally(next);
      runCloudTask((uid) => cloudRepo.upsertTransactions(uid, [tx]));
      showToast("记账成功");
    },
    [persistTransactionsLocally, runCloudTask, showToast]
  );

  const batchAddTransactions = useCallback(
    (
      items: Array<{
        id?: string;
        category_id: string;
        type: TransactionType;
        amount_cents: number;
        note: string;
        occurred_on: string;
        exclude_from_budget?: boolean;
      }>
    ) => {
      if (items.length === 0) return;
      const now = new Date().toISOString();
      const createdMap = new Map<string, Transaction>();
      for (const item of items) {
        const id = item.id || generateId("tx");
        createdMap.set(id, {
          id,
          category_id: item.category_id,
          type: item.type,
          amount_cents: item.amount_cents,
          note: item.note,
          occurred_on: item.occurred_on,
          exclude_from_budget: Boolean(item.exclude_from_budget),
          created_at: now,
          updated_at: now,
        });
      }
      // 按 id 去重，防止同批次内重复单号触发 PostgreSQL ON CONFLICT 报错
      const dedupedCreated = Array.from(createdMap.values());

      const map = new Map(transactionsRef.current.map((t) => [t.id, t]));
      for (const tx of dedupedCreated) {
        map.set(tx.id, tx);
      }
      const next = Array.from(map.values());
      transactionsRef.current = next;
      setTransactions(next);
      persistTransactionsLocally(next);

      // 分批 upsert 到云端（每批 200 条，避免单次请求体过大）
      runCloudTask(async (uid) => {
        const chunkSize = 200;
        for (let i = 0; i < dedupedCreated.length; i += chunkSize) {
          await cloudRepo.upsertTransactions(
            uid,
            dedupedCreated.slice(i, i + chunkSize)
          );
        }
      });

      showToast(`已成功导入 ${dedupedCreated.length} 笔账单`);
    },
    [persistTransactionsLocally, runCloudTask, showToast]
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
        exclude_from_budget?: boolean;
      }
    ) => {
      const now = new Date().toISOString();
      let updatedTx: Transaction | null = null;
      const next = transactionsRef.current.map((tx) => {
        if (tx.id === id) {
          updatedTx = {
            ...tx,
            ...input,
            exclude_from_budget: Boolean(input.exclude_from_budget),
            updated_at: now,
          };
          return updatedTx;
        }
        return tx;
      });

      if (!updatedTx) return;
      const target: Transaction = updatedTx;

      transactionsRef.current = next;
      setTransactions(next);
      persistTransactionsLocally(next);
      runCloudTask((uid) => cloudRepo.upsertTransactions(uid, [target]));
      showToast("已更新记录");
    },
    [persistTransactionsLocally, runCloudTask, showToast]
  );

  const toggleExcludeFromBudget = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      let updatedTx: Transaction | null = null;
      const next = transactionsRef.current.map((tx) => {
        if (tx.id === id) {
          updatedTx = {
            ...tx,
            exclude_from_budget: !tx.exclude_from_budget,
            updated_at: now,
          };
          return updatedTx;
        }
        return tx;
      });
      if (!updatedTx) return;
      const target: Transaction = updatedTx;
      transactionsRef.current = next;
      setTransactions(next);
      persistTransactionsLocally(next);
      runCloudTask((uid) => cloudRepo.upsertTransactions(uid, [target]));
      showToast(target.exclude_from_budget ? "已设为不计入预算" : "已恢复计入预算");
    },
    [persistTransactionsLocally, runCloudTask, showToast]
  );

  const setMonthlyBudget = useCallback(
    (budgetCents: number) => {
      const safe = Math.max(0, Math.round(budgetCents));
      setMonthlyBudgetCents(safe);
      ledgerRepo.saveMonthlyBudget(safe);
      if (userRef.current) {
        void cloudRepo.saveMonthlyBudget(userRef.current.id, safe);
      }
      showToast(safe > 0 ? "已更新月度预算" : "已关闭月度预算");
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      const next = transactionsRef.current.filter((tx) => tx.id !== id);
      transactionsRef.current = next;
      setTransactions(next);
      persistTransactionsLocally(next);
      runCloudTask((uid) => cloudRepo.deleteTransaction(uid, id));
      showToast("已删除记录");
    },
    [persistTransactionsLocally, runCloudTask, showToast]
  );

  const addCategory = useCallback(
    (input: { name: string; type: TransactionType; icon: string }) => {
      const now = new Date().toISOString();
      const sameType = categoriesRef.current.filter((c) => c.type === input.type);
      const maxOrder = sameType.reduce((m, c) => Math.max(m, c.sort_order), 0);
      const createdCat: Category = {
        id: generateId("cat"),
        name: input.name.trim().slice(0, 6),
        type: input.type,
        icon: input.icon,
        sort_order: maxOrder + 1,
        is_default: false,
        hidden: false,
        created_at: now,
      };
      const next = [...categoriesRef.current, createdCat];
      categoriesRef.current = next;
      setCategories(next);
      ledgerRepo.saveCategories(next);
      runCloudTask((uid) => cloudRepo.upsertCategories(uid, [createdCat]));
      showToast("已添加分类");
    },
    [runCloudTask, showToast]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      const target = categoriesRef.current.find((c) => c.id === id);
      if (!target || target.is_default) return;
      const next = categoriesRef.current.filter((c) => c.id !== id);
      categoriesRef.current = next;
      setCategories(next);
      ledgerRepo.saveCategories(next);
      runCloudTask((uid) => cloudRepo.deleteCategory(uid, id));
      showToast("已删除分类");
    },
    [runCloudTask, showToast]
  );

  const toggleCategoryVisibility = useCallback(
    (id: string) => {
      let updatedCat: Category | null = null;
      const next = categoriesRef.current.map((c) => {
        if (c.id === id) {
          updatedCat = { ...c, hidden: !c.hidden };
          return updatedCat;
        }
        return c;
      });
      if (!updatedCat) return;
      const target: Category = updatedCat;
      categoriesRef.current = next;
      setCategories(next);
      ledgerRepo.saveCategories(next);
      runCloudTask((uid) => cloudRepo.upsertCategories(uid, [target]));
    },
    [runCloudTask]
  );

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
        categoriesRef.current = nextCats;
        transactionsRef.current = nextTxs;
        setCategories(nextCats);
        setTransactions(nextTxs);
        ledgerRepo.saveCategories(nextCats);
        persistTransactionsLocally(nextTxs);
        if (userRef.current) {
          runCloudTask((uid) => cloudRepo.replaceAll(uid, nextCats, nextTxs));
        }
        showToast(`已恢复 ${nextTxs.length} 条记录`);
      } else {
        const catMap = new Map(categoriesRef.current.map((c) => [c.id, c]));
        const addedCats: Category[] = [];
        for (const c of backup.categories || []) {
          if (!catMap.has(c.id)) {
            catMap.set(c.id, c);
            addedCats.push(c);
          }
        }
        const mergedCats = Array.from(catMap.values());
        categoriesRef.current = mergedCats;
        setCategories(mergedCats);
        ledgerRepo.saveCategories(mergedCats);

        const txMap = new Map(transactionsRef.current.map((t) => [t.id, t]));
        const addedTxs: Transaction[] = [];
        for (const t of backup.transactions || []) {
          if (!txMap.has(t.id)) {
            txMap.set(t.id, t);
            addedTxs.push(t);
          }
        }
        const mergedTxs = Array.from(txMap.values());
        transactionsRef.current = mergedTxs;
        setTransactions(mergedTxs);
        persistTransactionsLocally(mergedTxs);

        runCloudTask(async (uid) => {
          if (addedCats.length > 0) await cloudRepo.upsertCategories(uid, addedCats);
          if (addedTxs.length > 0) {
            const chunkSize = 200;
            for (let i = 0; i < addedTxs.length; i += chunkSize) {
              await cloudRepo.upsertTransactions(uid, addedTxs.slice(i, i + chunkSize));
            }
          }
        });
        showToast(`已合并新增 ${addedTxs.length} 条记录`);
      }
    },
    [persistTransactionsLocally, runCloudTask, showToast]
  );

  const clearAllTransactions = useCallback(() => {
    transactionsRef.current = [];
    setTransactions([]);
    persistTransactionsLocally([]);
    if (userRef.current) {
      runCloudTask((uid) => cloudRepo.clearAllTransactions(uid));
    }
    showToast("已清空所有账单记录");
  }, [persistTransactionsLocally, runCloudTask, showToast]);

  return (
    <LedgerContext.Provider
      value={{
        ready,
        categories,
        transactions,
        themeId,
        theme,
        monthlyBudgetCents,
        setMonthlyBudget,
        toast,
        showToast,
        isCloudConfigured: isSupabaseConfigured,
        user,
        syncStatus,
        localBackupCount,
        signIn,
        signUp,
        signOut,
        refreshCloudData,
        uploadLocalToCloud,
        addTransaction,
        batchAddTransactions,
        updateTransaction,
        toggleExcludeFromBudget,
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
