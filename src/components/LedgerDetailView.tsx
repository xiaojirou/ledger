"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { formatCents, formatDayHeader } from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";
import { Transaction } from "@/types/ledger";

interface LedgerDetailViewProps {
  onEditTransaction: (tx: Transaction) => void;
  onQuickAdd: () => void;
}

export function LedgerDetailView({
  onEditTransaction,
  onQuickAdd,
}: LedgerDetailViewProps) {
  const { categories, transactions, deleteTransaction, toggleExcludeFromBudget } = useLedger();

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(now.getFullYear());
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;

  const monthTransactions = useMemo(() => {
    return transactions
      .filter((tx) => tx.occurred_on.startsWith(monthKey))
      .sort((a, b) => {
        if (a.occurred_on !== b.occurred_on) {
          return b.occurred_on.localeCompare(a.occurred_on);
        }
        return b.created_at.localeCompare(a.created_at);
      });
  }, [transactions, monthKey]);

  const { monthIncome, monthExpense, groupedDays } = useMemo(() => {
    let income = 0;
    let expense = 0;
    const dayMap = new Map<
      string,
      { date: string; income: number; expense: number; items: Transaction[] }
    >();

    for (const tx of monthTransactions) {
      if (tx.type === "income") income += tx.amount_cents;
      else expense += tx.amount_cents;

      let group = dayMap.get(tx.occurred_on);
      if (!group) {
        group = { date: tx.occurred_on, income: 0, expense: 0, items: [] };
        dayMap.set(tx.occurred_on, group);
      }
      if (tx.type === "income") group.income += tx.amount_cents;
      else group.expense += tx.amount_cents;
      group.items.push(tx);
    }

    return {
      monthIncome: income,
      monthExpense: expense,
      groupedDays: Array.from(dayMap.values()),
    };
  }, [monthTransactions]);

  const monthBalance = monthIncome - monthExpense;

  const openMonthPicker = () => {
    setPickerYear(selectedYear);
    setShowMonthPicker(true);
  };

  const handleOpenDetail = (tx: Transaction) => {
    setDetailTx(tx);
    setConfirmDelete(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* 顶部明黄汇总栏 */}
      <header className="bg-brand text-brand-text pt-safe shrink-0 shadow-sm">
        <div className="px-4 pt-3 pb-4">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-base font-bold tracking-tight">JR记账</h1>
            <span className="text-xs opacity-75 tabular-nums">
              结余 {monthBalance >= 0 ? "" : "-"}
              {formatCents(Math.abs(monthBalance))}
            </span>
          </div>

          <div className="grid grid-cols-12 items-end gap-2">
            {/* 年月选择器 */}
            <button
              type="button"
              onClick={openMonthPicker}
              className="col-span-4 text-left border-r border-black/15 pr-2 active:opacity-70"
            >
              <div className="text-xs opacity-70">{selectedYear}年</div>
              <div className="flex items-center gap-0.5 mt-0.5">
                <span className="text-2xl font-bold tabular-nums leading-none">
                  {String(selectedMonth).padStart(2, "0")}
                </span>
                <span className="text-xs mt-1">月</span>
                <ChevronDown className="w-4 h-4 mt-0.5 opacity-75" />
              </div>
            </button>

            {/* 收入 */}
            <div className="col-span-4 pl-2">
              <div className="text-xs opacity-70">收入</div>
              <div className="text-lg font-bold tabular-nums mt-0.5 truncate">
                {formatCents(monthIncome)}
              </div>
            </div>

            {/* 支出 */}
            <div className="col-span-4">
              <div className="text-xs opacity-70">支出</div>
              <div className="text-lg font-bold tabular-nums mt-0.5 truncate">
                {formatCents(monthExpense)}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* 按日分组的流水列表 */}
      <main className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {groupedDays.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-3">
              <CategoryIcon name="Wallet" className="w-8 h-8" />
            </div>
            <p className="text-sm text-gray-500">本月还没有记账记录</p>
            <button
              type="button"
              onClick={onQuickAdd}
              className="mt-4 px-5 py-2 rounded-full bg-brand text-brand-text text-sm font-semibold shadow-sm active:scale-95 transition-transform"
            >
              马上记一笔
            </button>
          </div>
        ) : (
          groupedDays.map((group) => (
            <section
              key={group.date}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
            >
              {/* 日期分组头 */}
              <div className="px-3.5 py-2 bg-gray-50/70 border-b border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <span className="font-medium">{formatDayHeader(group.date)}</span>
                <div className="flex items-center gap-3 tabular-nums">
                  {group.income > 0 && <span>收入: {formatCents(group.income)}</span>}
                  {group.expense > 0 && <span>支出: {formatCents(group.expense)}</span>}
                </div>
              </div>

              {/* 当日明细项 */}
              <div className="divide-y divide-gray-50">
                {group.items.map((tx) => {
                  const cat = categoryMap.get(tx.category_id);
                  const catName = cat?.name || "其他";
                  const iconName = cat?.icon || "MoreHorizontal";
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => handleOpenDetail(tx)}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-3 active:bg-gray-50 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                          <CategoryIcon name={iconName} className="w-5 h-5" strokeWidth={1.9} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-medium text-gray-900 truncate">
                              {tx.note || catName}
                            </span>
                            {tx.type === "expense" && tx.exclude_from_budget && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-medium shrink-0">
                                不计预算
                              </span>
                            )}
                          </div>
                          {tx.note && (
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              {catName}
                            </div>
                          )}
                        </div>
                      </div>
                      <div
                        className={`text-[15px] font-semibold tabular-nums shrink-0 ${
                          tx.type === "income" ? "text-emerald-600" : "text-gray-900"
                        }`}
                      >
                        {tx.type === "income" ? "+" : "-"}
                        {formatCents(tx.amount_cents)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* 年月选择弹窗 */}
      {showMonthPicker && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowMonthPicker(false)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-4 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => setPickerYear((y) => y - 1)}
                className="p-2 rounded-full active:bg-gray-100"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>
              <span className="text-base font-bold text-gray-900">{pickerYear}年</span>
              <button
                type="button"
                onClick={() => setPickerYear((y) => y + 1)}
                className="p-2 rounded-full active:bg-gray-100"
              >
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2.5 mb-3">
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => {
                const isSelected = pickerYear === selectedYear && m === selectedMonth;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setSelectedYear(pickerYear);
                      setSelectedMonth(m);
                      setShowMonthPicker(false);
                    }}
                    className={`py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isSelected
                        ? "bg-brand text-brand-text font-bold"
                        : "bg-gray-50 text-gray-700 active:bg-gray-100"
                    }`}
                  >
                    {m}月
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                const today = new Date();
                setSelectedYear(today.getFullYear());
                setSelectedMonth(today.getMonth() + 1);
                setShowMonthPicker(false);
              }}
              className="w-full py-2.5 rounded-xl text-sm text-gray-600 bg-gray-100 font-medium"
            >
              回到本月
            </button>
          </div>
        </div>
      )}

      {/* 账单详情/编辑/删除抽屉 */}
      {detailTx && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setDetailTx(null)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-brand text-brand-text flex items-center justify-center">
                  <CategoryIcon
                    name={categoryMap.get(detailTx.category_id)?.icon || "MoreHorizontal"}
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <div className="text-base font-bold text-gray-900">
                    {categoryMap.get(detailTx.category_id)?.name || "其他"}
                  </div>
                  <div className="text-xs text-gray-400">
                    {detailTx.type === "income" ? "收入" : "支出"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                className="p-1.5 text-gray-400 rounded-full active:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 space-y-2.5 text-sm mb-5">
              <div className="flex justify-between">
                <span className="text-gray-500">金额</span>
                <span
                  className={`font-bold text-base tabular-nums ${
                    detailTx.type === "income" ? "text-emerald-600" : "text-gray-900"
                  }`}
                >
                  {detailTx.type === "income" ? "+" : "-"}¥{formatCents(detailTx.amount_cents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">日期</span>
                <span className="text-gray-800 tabular-nums">{detailTx.occurred_on}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-500 shrink-0">备注</span>
                <span className="text-gray-800 text-right break-all">
                  {detailTx.note || "无"}
                </span>
              </div>
              {detailTx.type === "expense" && (
                <div className="flex items-center justify-between pt-2 border-t border-gray-200/70">
                  <div>
                    <div className="text-gray-700 font-medium">不计入月度预算</div>
                    <div className="text-[11px] text-gray-400">
                      开启后该笔支出不扣减本月预算（如季度房租）
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(detailTx.exclude_from_budget)}
                    onClick={() => {
                      toggleExcludeFromBudget(detailTx.id);
                      setDetailTx((prev) =>
                        prev
                          ? { ...prev, exclude_from_budget: !prev.exclude_from_budget }
                          : null
                      );
                    }}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                      detailTx.exclude_from_budget ? "bg-amber-500" : "bg-gray-300"
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        detailTx.exclude_from_budget ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {!confirmDelete ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTx;
                    setDetailTx(null);
                    onEditTransaction(target);
                  }}
                  className="py-3 rounded-xl bg-brand text-brand-text font-semibold text-sm flex items-center justify-center gap-1.5 active:brightness-95"
                >
                  <Pencil className="w-4 h-4" />
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="py-3 rounded-xl bg-red-50 text-red-600 font-semibold text-sm flex items-center justify-center gap-1.5 active:bg-red-100"
                >
                  <Trash2 className="w-4 h-4" />
                  删除
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-center text-red-500 font-medium">
                  确认删除这条账单记录吗？删除后无法撤销。
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="py-2.5 rounded-xl bg-gray-100 text-gray-700 font-medium text-sm"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteTransaction(detailTx.id);
                      setDetailTx(null);
                    }}
                    className="py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm"
                  >
                    确认删除
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
