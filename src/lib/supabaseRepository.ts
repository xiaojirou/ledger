import { getSupabaseClient } from "@/lib/supabase";
import { Category, Transaction } from "@/types/ledger";

interface CloudCategoryRow {
  id: string;
  user_id: string;
  name: string;
  type: "expense" | "income";
  icon: string;
  sort_order: number;
  is_default: boolean;
  hidden: boolean;
  created_at: string;
}

interface CloudTransactionRow {
  id: string;
  user_id: string;
  category_id: string;
  type: "expense" | "income";
  amount_cents: number;
  note: string;
  occurred_on: string;
  exclude_from_budget?: boolean;
  created_at: string;
  updated_at: string;
}

function fromCategoryRow(row: CloudCategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    icon: row.icon,
    sort_order: row.sort_order,
    is_default: row.is_default,
    hidden: row.hidden,
    created_at: row.created_at,
  };
}

function toCategoryRow(userId: string, cat: Category): CloudCategoryRow {
  return {
    id: cat.id,
    user_id: userId,
    name: cat.name,
    type: cat.type,
    icon: cat.icon,
    sort_order: cat.sort_order,
    is_default: cat.is_default,
    hidden: Boolean(cat.hidden),
    created_at: cat.created_at,
  };
}

function fromTransactionRow(row: CloudTransactionRow): Transaction {
  return {
    id: row.id,
    category_id: row.category_id,
    type: row.type,
    amount_cents: row.amount_cents,
    note: row.note || "",
    occurred_on: row.occurred_on,
    exclude_from_budget: Boolean(row.exclude_from_budget),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function toTransactionRow(userId: string, tx: Transaction): CloudTransactionRow {
  return {
    id: tx.id,
    user_id: userId,
    category_id: tx.category_id,
    type: tx.type,
    amount_cents: tx.amount_cents,
    note: tx.note || "",
    occurred_on: tx.occurred_on,
    exclude_from_budget: Boolean(tx.exclude_from_budget),
    created_at: tx.created_at,
    updated_at: tx.updated_at,
  };
}

export const cloudRepo = {
  async fetchAll(userId: string): Promise<{
    categories: Category[];
    transactions: Transaction[];
  }> {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase 未配置");

    // 1. 并行获取分类列表 + 账单总行数
    const [catRes, countRes] = await Promise.all([
      supabase
        .from("categories")
        .select("*")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
    ]);

    if (catRes.error) throw catRes.error;
    if (countRes.error) throw countRes.error;

    const totalCount = countRes.count || 0;
    const pageSize = 1000;
    const allTxRows: CloudTransactionRow[] = [];

    if (totalCount > 0) {
      // 2. 一次性并发拉取所有分页，把多次串行 RTT 压缩为 1 次并发往返
      const totalPages = Math.ceil(totalCount / pageSize);
      const pagePromises = Array.from({ length: totalPages }, (_, pageIdx) => {
        const from = pageIdx * pageSize;
        const to = from + pageSize - 1;
        return supabase
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("occurred_on", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to);
      });

      const pageResults = await Promise.all(pagePromises);
      for (const res of pageResults) {
        if (res.error) throw res.error;
        if (res.data) {
          allTxRows.push(...(res.data as CloudTransactionRow[]));
        }
      }
    }

    return {
      categories: ((catRes.data || []) as CloudCategoryRow[]).map(fromCategoryRow),
      transactions: allTxRows.map(fromTransactionRow),
    };
  },

  /**
   * 极速增量校验：仅查云端总笔数 + 自上次同步后有更新的记录
   * 如果云端总笔数与本地一致，仅需拉取极少量变更记录（约 200ms 完成同步）
   */
  async fetchDeltaCheck(
    userId: string,
    sinceIso: string
  ): Promise<{
    totalCount: number;
    updatedTransactions: Transaction[];
    categories: Category[];
  }> {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase 未配置");

    const [catRes, countRes, deltaRes] = await Promise.all([
      supabase
        .from("categories")
        .select("*")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .gt("updated_at", sinceIso)
        .order("updated_at", { ascending: false })
        .limit(500),
    ]);

    if (catRes.error) throw catRes.error;
    if (countRes.error) throw countRes.error;
    if (deltaRes.error) throw deltaRes.error;

    return {
      totalCount: countRes.count || 0,
      updatedTransactions: ((deltaRes.data || []) as CloudTransactionRow[]).map(
        fromTransactionRow
      ),
      categories: ((catRes.data || []) as CloudCategoryRow[]).map(fromCategoryRow),
    };
  },

  async fetchMonthlyBudget(userId: string): Promise<number | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from("user_settings")
      .select("monthly_budget_cents")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      // 尚未执行 V2.0 迁移脚本时静默降级为本地预算
      return null;
    }
    return typeof data?.monthly_budget_cents === "number"
      ? data.monthly_budget_cents
      : null;
  },

  async saveMonthlyBudget(userId: string, budgetCents: number): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.from("user_settings").upsert(
      {
        user_id: userId,
        monthly_budget_cents: Math.max(0, Math.round(budgetCents)),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) {
      // 若表尚未迁移，仅记录警告不中断使用
      console.warn("Save cloud budget skipped (run migration_v2_budget.sql):", error.message);
    }
  },

  async upsertCategories(userId: string, categories: Category[]): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase || categories.length === 0) return;
    const rows = categories.map((c) => toCategoryRow(userId, c));
    const { error } = await supabase
      .from("categories")
      .upsert(rows, { onConflict: "user_id,id" });
    if (error) throw error;
  },

  async deleteCategory(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("user_id", userId)
      .eq("id", id);
    if (error) throw error;
  },

  async upsertTransactions(userId: string, transactions: Transaction[]): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase || transactions.length === 0) return;
    const rows = transactions.map((t) => toTransactionRow(userId, t));
    const { error } = await supabase
      .from("transactions")
      .upsert(rows, { onConflict: "user_id,id" });
    if (error) {
      // 兼容尚未执行 migration_v2_budget.sql 的旧库：若报 exclude_from_budget 列不存在则去掉该列重试
      if (error.message?.includes("exclude_from_budget")) {
        const legacyRows = rows.map(({ exclude_from_budget: _omit, ...rest }) => rest);
        const retry = await supabase
          .from("transactions")
          .upsert(legacyRows, { onConflict: "user_id,id" });
        if (retry.error) throw retry.error;
        return;
      }
      throw error;
    }
  },

  async deleteTransaction(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("user_id", userId)
      .eq("id", id);
    if (error) throw error;
  },

  async clearAllTransactions(userId: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("user_id", userId);
    if (error) throw error;
  },

  async replaceAll(
    userId: string,
    categories: Category[],
    transactions: Transaction[]
  ): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const delTx = await supabase.from("transactions").delete().eq("user_id", userId);
    if (delTx.error) throw delTx.error;
    const delCat = await supabase.from("categories").delete().eq("user_id", userId);
    if (delCat.error) throw delCat.error;

    if (categories.length > 0) {
      await this.upsertCategories(userId, categories);
    }
    if (transactions.length > 0) {
      await this.upsertTransactions(userId, transactions);
    }
  },
};
