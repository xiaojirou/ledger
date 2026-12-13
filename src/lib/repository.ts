import { DEFAULT_CATEGORIES } from "@/lib/constants";
import { getOffsetDateStr } from "@/lib/format";
import {
  Category,
  LedgerBackup,
  LedgerRepository,
  ThemeId,
  Transaction,
} from "@/types/ledger";

const STORAGE_KEYS = {
  CATEGORIES: "shark_ledger_categories_v1",
  TRANSACTIONS: "shark_ledger_transactions_v1",
  THEME: "shark_ledger_theme_v1",
  BUDGET: "shark_ledger_budget_v1",
  INITIALIZED: "shark_ledger_initialized_v1",
};

/**
 * 生成少量示例数据，便于首次打开即刻体验明细与图表（用户可在设置中一键清空）
 */
export function createSampleTransactions(): Transaction[] {
  const now = new Date().toISOString();
  const samples: Array<Omit<Transaction, "created_at" | "updated_at">> = [
    {
      id: "sample-1",
      category_id: "cat-exp-food",
      type: "expense",
      amount_cents: 3250,
      note: "午餐牛肉面",
      occurred_on: getOffsetDateStr(0),
    },
    {
      id: "sample-2",
      category_id: "cat-exp-transport",
      type: "expense",
      amount_cents: 600,
      note: "地铁通勤",
      occurred_on: getOffsetDateStr(0),
    },
    {
      id: "sample-3",
      category_id: "cat-exp-shopping",
      type: "expense",
      amount_cents: 12900,
      note: "日用品采购",
      occurred_on: getOffsetDateStr(-1),
    },
    {
      id: "sample-4",
      category_id: "cat-exp-food",
      type: "expense",
      amount_cents: 2400,
      note: "瑞幸咖啡",
      occurred_on: getOffsetDateStr(-1),
    },
    {
      id: "sample-5",
      category_id: "cat-exp-entertainment",
      type: "expense",
      amount_cents: 6800,
      note: "看电影",
      occurred_on: getOffsetDateStr(-2),
    },
    {
      id: "sample-6",
      category_id: "cat-inc-salary",
      type: "income",
      amount_cents: 1200000,
      note: "本月工资",
      occurred_on: getOffsetDateStr(-3),
    },
    {
      id: "sample-7",
      category_id: "cat-exp-housing",
      type: "expense",
      amount_cents: 280000,
      note: "房租",
      occurred_on: getOffsetDateStr(-3),
    },
    {
      id: "sample-8",
      category_id: "cat-exp-telecom",
      type: "expense",
      amount_cents: 5900,
      note: "手机话费",
      occurred_on: getOffsetDateStr(-5),
    },
    {
      id: "sample-9",
      category_id: "cat-exp-study",
      type: "expense",
      amount_cents: 8900,
      note: "技术书籍",
      occurred_on: getOffsetDateStr(-6),
    },
    {
      id: "sample-10",
      category_id: "cat-inc-finance",
      type: "income",
      amount_cents: 35600,
      note: "基金收益",
      occurred_on: getOffsetDateStr(-7),
    },
  ];

  return samples.map((item) => ({
    ...item,
    created_at: now,
    updated_at: now,
  }));
}

export class LocalLedgerRepository implements LedgerRepository {
  private isBrowser(): boolean {
    return typeof window !== "undefined";
  }

  private safeSetItem(key: string, value: string): boolean {
    if (!this.isBrowser()) return false;
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      console.warn(`localStorage.setItem(${key}) failed:`, err);
      return false;
    }
  }

  ensureInitialized(): void {
    if (!this.isBrowser()) return;
    const initialized = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    if (!initialized) {
      this.saveCategories(DEFAULT_CATEGORIES);
      this.saveTransactions(createSampleTransactions());
      this.saveTheme("shark-yellow");
      this.safeSetItem(STORAGE_KEYS.INITIALIZED, "true");
    }
  }

  getCategories(): Category[] {
    if (!this.isBrowser()) return DEFAULT_CATEGORIES;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.CATEGORIES);
      if (!raw) return DEFAULT_CATEGORIES;
      const parsed = JSON.parse(raw) as Category[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CATEGORIES;
    } catch {
      return DEFAULT_CATEGORIES;
    }
  }

  saveCategories(categories: Category[]): void {
    this.safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  }

  getTransactions(): Transaction[] {
    if (!this.isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Transaction[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveTransactions(transactions: Transaction[]): void {
    const ok = this.safeSetItem(
      STORAGE_KEYS.TRANSACTIONS,
      JSON.stringify(transactions)
    );
    // 若本地存储接近 5MB 上限导致写入失败，自动降级为仅缓存最近 500 条
    if (!ok && transactions.length > 500) {
      this.saveTransactionsCache(transactions, 500);
    }
  }

  /**
   * 云端模式专用秒开缓存：仅缓存最近 maxItems 条账单，彻底避免 localStorage 5MB 配额溢出
   */
  saveTransactionsCache(transactions: Transaction[], maxItems = 500): void {
    const recent = [...transactions]
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
      .slice(0, maxItems);
    this.safeSetItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(recent));
  }

  getTheme(): ThemeId {
    if (!this.isBrowser()) return "shark-yellow";
    const raw = window.localStorage.getItem(STORAGE_KEYS.THEME) as ThemeId | null;
    return raw || "shark-yellow";
  }

  saveTheme(theme: ThemeId): void {
    this.safeSetItem(STORAGE_KEYS.THEME, theme);
  }

  getMonthlyBudget(): number {
    if (!this.isBrowser()) return 0;
    const raw = window.localStorage.getItem(STORAGE_KEYS.BUDGET);
    const num = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }

  saveMonthlyBudget(budgetCents: number): void {
    this.safeSetItem(
      STORAGE_KEYS.BUDGET,
      String(Math.max(0, Math.round(budgetCents)))
    );
  }
}

export const ledgerRepo = new LocalLedgerRepository();

/**
 * 导出 CSV（UTF-8 BOM，确保 Excel 直接打开中文不乱码）
 */
export function buildCsvContent(
  transactions: Transaction[],
  categories: Category[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const header = ["日期", "类型", "分类", "金额(元)", "备注"];
  const rows = [...transactions]
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
    .map((tx) => {
      const typeLabel = tx.type === "expense" ? "支出" : "收入";
      const catName = catMap.get(tx.category_id) || "其他";
      const amount = (tx.amount_cents / 100).toFixed(2);
      const safeNote = `"${(tx.note || "").replace(/"/g, '""')}"`;
      return [tx.occurred_on, typeLabel, catName, amount, safeNote].join(",");
    });

  return "\uFEFF" + [header.join(","), ...rows].join("\r\n");
}

export function buildJsonBackup(
  categories: Category[],
  transactions: Transaction[]
): string {
  const payload: LedgerBackup = {
    version: 1,
    exported_at: new Date().toISOString(),
    categories,
    transactions,
  };
  return JSON.stringify(payload, null, 2);
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
