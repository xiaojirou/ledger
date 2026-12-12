export type TransactionType = "expense" | "income";

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  sort_order: number;
  is_default: boolean;
  hidden?: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  category_id: string;
  type: TransactionType;
  /** 金额，单位：分（整数，避免浮点误差） */
  amount_cents: number;
  note: string;
  /** 发生日期，格式 YYYY-MM-DD */
  occurred_on: string;
  /** 是否不计入月度预算（如季度房租、大额一次性支出） */
  exclude_from_budget?: boolean;
  created_at: string;
  updated_at: string;
}

export type ThemeId = "shark-yellow" | "mint-green" | "sky-blue" | "minimal-dark";

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  brand: string;
  brandText: string;
  accentSoft: string;
}

export interface LedgerBackup {
  version: 1;
  exported_at: string;
  categories: Category[];
  transactions: Transaction[];
}

export interface LedgerRepository {
  getCategories(): Category[];
  saveCategories(categories: Category[]): void;
  getTransactions(): Transaction[];
  saveTransactions(transactions: Transaction[]): void;
  getTheme(): ThemeId;
  saveTheme(theme: ThemeId): void;
  getMonthlyBudget(): number;
  saveMonthlyBudget(budgetCents: number): void;
}
