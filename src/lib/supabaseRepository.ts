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

    const catRes = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", userId)
      .order("sort_order", { ascending: true });

    if (catRes.error) throw catRes.error;

    // 分页循环拉取全部账单，绕过 Supabase(PostgREST) 单次默认 1000 行的限制
    const pageSize = 1000;
    const allTxRows: CloudTransactionRow[] = [];
    let from = 0;

    while (true) {
      const txRes = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);

      if (txRes.error) throw txRes.error;
      const batch = (txRes.data || []) as CloudTransactionRow[];
      allTxRows.push(...batch);

      if (batch.length < pageSize) {
        break;
      }
      from += pageSize;
    }

    return {
      categories: ((catRes.data || []) as CloudCategoryRow[]).map(fromCategoryRow),
      transactions: allTxRows.map(fromTransactionRow),
    };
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
    if (error) throw error;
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
