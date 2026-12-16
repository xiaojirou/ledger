"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Flame,
  PiggyBank,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { centsToInputString, formatCents, parseYuanToCents } from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";
import { Transaction } from "@/types/ledger";

interface DiscoverViewProps {
  onEditTransaction: (tx: Transaction) => void;
}

export function DiscoverView({ onEditTransaction }: DiscoverViewProps) {
  const {
    categories,
    transactions,
    monthlyBudgetCents,
    setMonthlyBudget,
    toggleExcludeFromBudget,
  } = useLedger();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentMonthKey = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);

  const [showAnnualModal, setShowAnnualModal] = useState(false);
  const [billCardMode, setBillCardMode] = useState<"month" | "year">("month");
  const [billModalTab, setBillModalTab] = useState<"monthly" | "yearly">("monthly");
  const [annualYear, setAnnualYear] = useState(currentYear);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState("");
  const [showExcludedModal, setShowExcludedModal] = useState(false);

  // 全局搜索状态
  const [searchQuery, setSearchQuery] = useState("");
  const [searchType, setSearchType] = useState<"all" | "expense" | "income">("all");

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // 本月汇总 & 预算计算
  const monthStats = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let budgetedExpense = 0;
    let excludedExpense = 0;
    const excludedItems: Transaction[] = [];
    const monthExpenses: Transaction[] = [];

    for (const tx of transactions) {
      if (!tx.occurred_on.startsWith(currentMonthKey)) continue;
      if (tx.type === "income") {
        totalIncome += tx.amount_cents;
      } else {
        totalExpense += tx.amount_cents;
        monthExpenses.push(tx);
        if (tx.exclude_from_budget) {
          excludedExpense += tx.amount_cents;
          excludedItems.push(tx);
        } else {
          budgetedExpense += tx.amount_cents;
        }
      }
    }

    const topExpenses = [...monthExpenses]
      .sort((a, b) => b.amount_cents - a.amount_cents)
      .slice(0, 5);

    excludedItems.sort((a, b) => b.amount_cents - a.amount_cents);

    return {
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      budgetedExpense,
      excludedExpense,
      excludedItems,
      topExpenses,
    };
  }, [transactions, currentMonthKey]);

  // 年度账单统计
  const annualStats = useMemo(() => {
    const yearPrefix = `${annualYear}-`;
    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      income: 0,
      expense: 0,
    }));
    let yearIncome = 0;
    let yearExpense = 0;

    for (const tx of transactions) {
      if (!tx.occurred_on.startsWith(yearPrefix)) continue;
      const m = parseInt(tx.occurred_on.slice(5, 7), 10);
      if (m < 1 || m > 12) continue;
      if (tx.type === "income") {
        months[m - 1].income += tx.amount_cents;
        yearIncome += tx.amount_cents;
      } else {
        months[m - 1].expense += tx.amount_cents;
        yearExpense += tx.amount_cents;
      }
    }

    return {
      yearIncome,
      yearExpense,
      yearBalance: yearIncome - yearExpense,
      months: [...months].reverse(),
    };
  }, [transactions, annualYear]);

  // 历年账单总表（用于“年账单”Tab 与发现页卡片年视图）
  const allYearsStats = useMemo(() => {
    const yearMap = new Map<number, { year: number; income: number; expense: number }>();
    yearMap.set(currentYear, { year: currentYear, income: 0, expense: 0 });

    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      const y = parseInt(tx.occurred_on.slice(0, 4), 10);
      if (!Number.isFinite(y)) continue;
      let entry = yearMap.get(y);
      if (!entry) {
        entry = { year: y, income: 0, expense: 0 };
        yearMap.set(y, entry);
      }
      if (tx.type === "income") {
        entry.income += tx.amount_cents;
        totalIncome += tx.amount_cents;
      } else {
        entry.expense += tx.amount_cents;
        totalExpense += tx.amount_cents;
      }
    }

    const years = Array.from(yearMap.values()).sort((a, b) => b.year - a.year);
    const currentYearEntry = yearMap.get(currentYear) || {
      year: currentYear,
      income: 0,
      expense: 0,
    };

    return {
      totalIncome,
      totalExpense,
      totalBalance: totalIncome - totalExpense,
      currentYearIncome: currentYearEntry.income,
      currentYearExpense: currentYearEntry.expense,
      currentYearBalance: currentYearEntry.income - currentYearEntry.expense,
      years,
    };
  }, [transactions, currentYear]);

  // 全局搜索结果
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    const matched = transactions
      .filter((tx) => {
        if (searchType !== "all" && tx.type !== searchType) return false;
        const catName = categoryMap.get(tx.category_id)?.name || "";
        return (
          tx.note.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          tx.occurred_on.includes(q)
        );
      })
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));

    let totalExp = 0;
    let totalInc = 0;
    for (const tx of matched) {
      if (tx.type === "expense") totalExp += tx.amount_cents;
      else totalInc += tx.amount_cents;
    }

    return {
      totalCount: matched.length,
      totalExp,
      totalInc,
      items: matched.slice(0, 50),
    };
  }, [transactions, searchQuery, searchType, categoryMap]);

  const budgetRemaining = monthlyBudgetCents - monthStats.budgetedExpense;
  const budgetRatio =
    monthlyBudgetCents > 0
      ? Math.min(100, Math.round((monthStats.budgetedExpense / monthlyBudgetCents) * 100))
      : 0;
  const rawBudgetPercent =
    monthlyBudgetCents > 0
      ? Math.round((monthStats.budgetedExpense / monthlyBudgetCents) * 100)
      : 0;
  const isOverBudget = monthlyBudgetCents > 0 && budgetRemaining < 0;
  const isWarningBudget =
    monthlyBudgetCents > 0 && !isOverBudget && rawBudgetPercent >= 80;
  const dailyAvailable =
    monthlyBudgetCents > 0 && budgetRemaining > 0
      ? Math.floor(budgetRemaining / remainingDays)
      : 0;

  const openBudgetEditor = () => {
    setBudgetInput(
      monthlyBudgetCents > 0 ? centsToInputString(monthlyBudgetCents) : ""
    );
    setShowBudgetModal(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseYuanToCents(budgetInput || "0");
    setMonthlyBudget(Math.max(0, cents));
    setShowBudgetModal(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* 顶部栏 */}
      <header className="bg-brand text-brand-text pt-safe shrink-0 shadow-sm">
        <div className="h-12 px-4 flex items-center justify-between">
          <h1 className="text-base font-bold tracking-tight">发现</h1>
          <span className="text-xs opacity-75">
            {currentYear}年{currentMonth}月
          </span>
        </div>
      </header>

      {/* 主体卡片流 */}
      <main className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* 1. 账单总览卡（支持月/年切换 + 完整月账单/年账单弹窗） */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-900">账单</span>
              <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setBillCardMode("month")}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    billCardMode === "month"
                      ? "bg-white text-gray-900 font-semibold shadow-sm"
                      : "text-gray-500"
                  }`}
                >
                  月
                </button>
                <button
                  type="button"
                  onClick={() => setBillCardMode("year")}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    billCardMode === "year"
                      ? "bg-white text-gray-900 font-semibold shadow-sm"
                      : "text-gray-500"
                  }`}
                >
                  年
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAnnualYear(currentYear);
                setBillModalTab(billCardMode === "year" ? "yearly" : "monthly");
                setShowAnnualModal(true);
              }}
              className="inline-flex items-center gap-0.5 text-xs text-gray-500 active:text-gray-900"
            >
              <span>{billCardMode === "year" ? "历年账单" : "月/年账单"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setAnnualYear(currentYear);
              setBillModalTab(billCardMode === "year" ? "yearly" : "monthly");
              setShowAnnualModal(true);
            }}
            className="w-full grid grid-cols-12 items-center text-left active:opacity-75 transition-opacity"
          >
            <div className="col-span-3 border-r border-gray-100 pr-2">
              {billCardMode === "month" ? (
                <>
                  <div className="text-2xl font-bold text-gray-900 tabular-nums leading-none">
                    {String(currentMonth).padStart(2, "0")}
                    <span className="text-xs font-normal text-gray-500 ml-0.5">月</span>
                  </div>
                  <div className="text-[11px] text-gray-400 mt-1">{currentYear}</div>
                </>
              ) : (
                <>
                  <div className="text-lg font-bold text-gray-900 tabular-nums leading-tight">
                    {currentYear}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">全年</div>
                </>
              )}
            </div>
            <div className="col-span-3 pl-3">
              <div className="text-[11px] text-gray-400">收入</div>
              <div className="text-sm font-semibold text-gray-900 tabular-nums mt-0.5 truncate">
                {formatCents(
                  billCardMode === "month"
                    ? monthStats.totalIncome
                    : allYearsStats.currentYearIncome
                )}
              </div>
            </div>
            <div className="col-span-3">
              <div className="text-[11px] text-gray-400">支出</div>
              <div className="text-sm font-semibold text-gray-900 tabular-nums mt-0.5 truncate">
                {formatCents(
                  billCardMode === "month"
                    ? monthStats.totalExpense
                    : allYearsStats.currentYearExpense
                )}
              </div>
            </div>
            <div className="col-span-3">
              <div className="text-[11px] text-gray-400">结余</div>
              {(() => {
                const bal =
                  billCardMode === "month"
                    ? monthStats.balance
                    : allYearsStats.currentYearBalance;
                return (
                  <div
                    className={`text-sm font-semibold tabular-nums mt-0.5 truncate ${
                      bal < 0 ? "text-red-500" : "text-gray-900"
                    }`}
                  >
                    {bal < 0 ? "-" : ""}
                    {formatCents(Math.abs(bal))}
                  </div>
                );
              })()}
            </div>
          </button>
        </section>

        {/* 2. 本月预算卡 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <PiggyBank className="w-4 h-4 text-amber-500" />
              <span className="text-sm font-bold text-gray-900">
                {currentMonth}月总预算
              </span>
            </div>
            <button
              type="button"
              onClick={openBudgetEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-xs text-gray-700 font-medium active:bg-gray-200"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{monthlyBudgetCents > 0 ? "设置预算" : "去设置"}</span>
            </button>
          </div>

          {monthlyBudgetCents <= 0 ? (
            <div className="py-4 text-center">
              <p className="text-xs text-gray-400 mb-3">
                设置每月预算，实时掌控花销节奏（支持将房租等大额单笔设为不计预算）
              </p>
              <button
                type="button"
                onClick={openBudgetEditor}
                className="px-4 py-2 rounded-full bg-brand text-brand-text text-xs font-semibold shadow-sm active:scale-95 transition-transform"
              >
                设置本月预算
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[11px] text-gray-400">
                    {isOverBudget ? "已超支" : "剩余预算"}
                  </div>
                  <div
                    className={`text-2xl font-bold tabular-nums mt-0.5 ${
                      isOverBudget ? "text-red-500" : "text-gray-900"
                    }`}
                  >
                    ¥{formatCents(Math.abs(budgetRemaining))}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-gray-400">
                    剩余 {remainingDays} 天日均可用
                  </div>
                  <div className="text-sm font-semibold text-gray-700 tabular-nums mt-0.5">
                    ¥{formatCents(dailyAvailable)}
                  </div>
                </div>
              </div>

              {/* 预算进度条 */}
              <div>
                <div className="h-2.5 w-full bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverBudget
                        ? "bg-red-500"
                        : isWarningBudget
                          ? "bg-orange-400"
                          : "bg-brand"
                    }`}
                    style={{ width: `${budgetRatio}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1.5 tabular-nums">
                  <span>
                    计入预算支出 ¥{formatCents(monthStats.budgetedExpense)}（{rawBudgetPercent}%）
                  </span>
                  <span>预算 ¥{formatCents(monthlyBudgetCents)}</span>
                </div>
              </div>

              {/* 已忽略支出提示 */}
              {monthStats.excludedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowExcludedModal(true)}
                  className="w-full px-3 py-2 rounded-xl bg-amber-50 text-amber-800 text-xs flex items-center justify-between active:bg-amber-100 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      已忽略 {monthStats.excludedItems.length} 笔不计预算支出（共 ¥
                      {formatCents(monthStats.excludedExpense)}）
                    </span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          )}
        </section>

        {/* 3. 全局账单搜索 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-900">搜索账单</span>
            <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-[11px]">
              {(
                [
                  { id: "all", label: "全部" },
                  { id: "expense", label: "支出" },
                  { id: "income", label: "收入" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSearchType(tab.id)}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    searchType === tab.id
                      ? "bg-white text-gray-900 font-semibold shadow-sm"
                      : "text-gray-500"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200/80">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜备注、分类或日期（如 房租、瑞幸、2026-11）"
              className="w-full bg-transparent text-xs text-gray-800 placeholder:text-gray-400 outline-none select-text"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-gray-400 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchResults && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-gray-400 tabular-nums">
                <span>
                  共找到 {searchResults.totalCount} 笔
                  {searchResults.totalCount > 50 ? "（仅展示前 50 笔）" : ""}
                </span>
                <div className="flex items-center gap-2.5">
                  {searchResults.totalExp > 0 && (
                    <span>支出 ¥{formatCents(searchResults.totalExp)}</span>
                  )}
                  {searchResults.totalInc > 0 && (
                    <span className="text-emerald-600">
                      收入 ¥{formatCents(searchResults.totalInc)}
                    </span>
                  )}
                </div>
              </div>

              {searchResults.items.length === 0 ? (
                <div className="py-5 text-center text-xs text-gray-400">
                  没有找到匹配的账单记录
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto divide-y divide-gray-50 border-t border-gray-100">
                  {searchResults.items.map((tx) => {
                    const cat = categoryMap.get(tx.category_id);
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="w-full py-2.5 flex items-center justify-between gap-2 text-left active:bg-gray-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                            <CategoryIcon
                              name={cat?.icon || "MoreHorizontal"}
                              className="w-4 h-4"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-gray-900 truncate">
                              {tx.note || cat?.name || "其他"}
                            </div>
                            <div className="text-[10px] text-gray-400 tabular-nums">
                              {tx.occurred_on} · {cat?.name || "其他"}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`text-xs font-semibold tabular-nums shrink-0 ${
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
              )}
            </div>
          )}
        </section>

        {/* 4. 本月大额支出 Top 5（支持一键切换“不计预算”） */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-500" />
              <span className="text-sm font-bold text-gray-900">本月大额支出 Top 5</span>
            </div>
            <span className="text-[11px] text-gray-400">可一键忽略预算</span>
          </div>

          {monthStats.topExpenses.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-400">本月暂无支出记录</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {monthStats.topExpenses.map((tx) => {
                const cat = categoryMap.get(tx.category_id);
                return (
                  <div
                    key={tx.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left active:opacity-70"
                    >
                      <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                        <CategoryIcon
                          name={cat?.icon || "MoreHorizontal"}
                          className="w-4 h-4"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-gray-900 truncate">
                          {tx.note || cat?.name || "其他"}
                        </div>
                        <div className="text-[11px] text-gray-400 tabular-nums mt-0.5">
                          {tx.occurred_on} · {cat?.name || "其他"}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-semibold text-gray-900 tabular-nums">
                        ¥{formatCents(tx.amount_cents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExcludeFromBudget(tx.id)}
                        className={`px-2 py-1 rounded-full text-[10px] font-medium border transition-colors ${
                          tx.exclude_from_budget
                            ? "bg-amber-100 text-amber-800 border-amber-300"
                            : "bg-gray-50 text-gray-500 border-gray-200 active:bg-gray-100"
                        }`}
                      >
                        {tx.exclude_from_budget ? "已忽略" : "不计预算"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* 完整账单弹窗（仿鲨鱼记账：支持 月账单 / 年账单 切换） */}
      {showAnnualModal && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowAnnualModal(false)}
        >
          <div
            className="w-full max-w-[430px] h-[84vh] bg-white rounded-t-2xl flex flex-col pb-safe overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-brand text-brand-text px-4 pt-4 pb-5 shrink-0">
              {/* 顶部：月账单 / 年账单 切换 + 关闭 */}
              <div className="flex items-center justify-between mb-4">
                <div className="w-7" />
                <div className="inline-flex border border-current/25 rounded-lg overflow-hidden text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setBillModalTab("monthly")}
                    className={`px-4 py-1.5 transition-colors ${
                      billModalTab === "monthly"
                        ? "bg-black/80 text-white"
                        : "bg-transparent opacity-80"
                    }`}
                  >
                    月账单
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillModalTab("yearly")}
                    className={`px-4 py-1.5 transition-colors ${
                      billModalTab === "yearly"
                        ? "bg-black/80 text-white"
                        : "bg-transparent opacity-80"
                    }`}
                  >
                    年账单
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAnnualModal(false)}
                  className="p-1 opacity-75"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {billModalTab === "monthly" ? (
                <>
                  <div className="flex items-center justify-center gap-3 mb-3">
                    <button
                      type="button"
                      onClick={() => setAnnualYear((y) => y - 1)}
                      className="p-1 rounded-full bg-black/10 active:bg-black/20"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-bold text-sm tabular-nums">{annualYear}年</span>
                    <button
                      type="button"
                      onClick={() => setAnnualYear((y) => y + 1)}
                      className="p-1 rounded-full bg-black/10 active:bg-black/20"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-center mb-3">
                    <div className="text-xs opacity-75">{annualYear}年结余</div>
                    <div className="text-2xl font-bold tabular-nums mt-0.5">
                      {annualStats.yearBalance < 0 ? "-" : ""}¥
                      {formatCents(Math.abs(annualStats.yearBalance))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 bg-white/25 rounded-xl py-2.5 text-center">
                    <div className="border-r border-black/10">
                      <div className="text-[11px] opacity-75">年收入</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        ¥{formatCents(annualStats.yearIncome)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] opacity-75">年支出</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        ¥{formatCents(annualStats.yearExpense)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center mb-3">
                    <div className="text-xs opacity-75">
                      累计总结余（共 {allYearsStats.years.length} 年）
                    </div>
                    <div className="text-2xl font-bold tabular-nums mt-0.5">
                      {allYearsStats.totalBalance < 0 ? "-" : ""}¥
                      {formatCents(Math.abs(allYearsStats.totalBalance))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 bg-white/25 rounded-xl py-2.5 text-center">
                    <div className="border-r border-black/10">
                      <div className="text-[11px] opacity-75">累计总收入</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        ¥{formatCents(allYearsStats.totalIncome)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] opacity-75">累计总支出</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        ¥{formatCents(allYearsStats.totalExpense)}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* 表头 */}
            <div className="grid grid-cols-4 px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-[11px] font-medium text-gray-500 text-right shrink-0">
              <span className="text-left">
                {billModalTab === "monthly" ? "月份" : "年份"}
              </span>
              <span>收入</span>
              <span>支出</span>
              <span>结余</span>
            </div>

            {billModalTab === "monthly" ? (
              <div className="flex-1 overflow-y-auto divide-y divide-gray-50 px-4">
                {annualStats.months.map((row) => {
                  const bal = row.income - row.expense;
                  const isEmpty = row.income === 0 && row.expense === 0;
                  return (
                    <div
                      key={row.month}
                      className={`grid grid-cols-4 py-3 text-xs tabular-nums text-right ${
                        isEmpty ? "text-gray-300" : "text-gray-800"
                      }`}
                    >
                      <span className="text-left font-medium">{row.month}月</span>
                      <span>{formatCents(row.income)}</span>
                      <span>{formatCents(row.expense)}</span>
                      <span
                        className={
                          !isEmpty && bal < 0 ? "text-red-500 font-medium" : "font-medium"
                        }
                      >
                        {bal < 0 ? "-" : ""}
                        {formatCents(Math.abs(bal))}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-gray-50 px-4">
                {allYearsStats.years.map((row) => {
                  const bal = row.income - row.expense;
                  const isEmpty = row.income === 0 && row.expense === 0;
                  return (
                    <button
                      key={row.year}
                      type="button"
                      onClick={() => {
                        setAnnualYear(row.year);
                        setBillModalTab("monthly");
                      }}
                      className={`w-full grid grid-cols-4 py-3.5 text-xs tabular-nums text-right active:bg-gray-50 transition-colors ${
                        isEmpty ? "text-gray-300" : "text-gray-800"
                      }`}
                    >
                      <span className="text-left font-semibold inline-flex items-center gap-0.5">
                        {row.year}年
                        <ChevronRight className="w-3 h-3 text-gray-300" />
                      </span>
                      <span>{formatCents(row.income)}</span>
                      <span>{formatCents(row.expense)}</span>
                      <span
                        className={
                          !isEmpty && bal < 0 ? "text-red-500 font-medium" : "font-medium"
                        }
                      >
                        {bal < 0 ? "-" : ""}
                        {formatCents(Math.abs(bal))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 设置月度预算弹窗 */}
      {showBudgetModal && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40"
          onClick={() => setShowBudgetModal(false)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl sm:rounded-2xl p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-bold text-gray-900">设置每月总预算</span>
              <button type="button" onClick={() => setShowBudgetModal(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1.5">
                  每月预算金额（元，填 0 可关闭预算）
                </label>
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200">
                  <span className="text-lg font-bold text-gray-500">¥</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="例如 5000"
                    className="w-full bg-transparent text-lg font-bold text-gray-900 outline-none select-text tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {["2000", "3000", "5000", "8000", "10000"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBudgetInput(preset)}
                    className="px-3 py-1 rounded-full bg-gray-100 text-xs text-gray-700 font-medium active:bg-gray-200 tabular-nums"
                  >
                    ¥{preset}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-brand text-brand-text font-bold text-sm active:brightness-95"
              >
                保存预算
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 本月已忽略（不计预算）支出管理弹窗 */}
      {showExcludedModal && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowExcludedModal(false)}
        >
          <div
            className="w-full max-w-[430px] max-h-[70vh] bg-white rounded-t-2xl flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between">
              <span className="font-bold text-sm text-gray-900">
                本月不计预算的支出（{monthStats.excludedItems.length} 笔）
              </span>
              <button type="button" onClick={() => setShowExcludedModal(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-50 px-4">
              {monthStats.excludedItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-400">
                  暂无不计预算的支出
                </div>
              ) : (
                monthStats.excludedItems.map((tx) => {
                  const cat = categoryMap.get(tx.category_id);
                  return (
                    <div
                      key={tx.id}
                      className="py-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">
                          {tx.note || cat?.name || "其他"}
                        </div>
                        <div className="text-xs text-gray-400 tabular-nums mt-0.5">
                          {tx.occurred_on} · {cat?.name || "其他"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-sm font-semibold text-gray-900 tabular-nums">
                          ¥{formatCents(tx.amount_cents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleExcludeFromBudget(tx.id)}
                          className="px-2.5 py-1 rounded-full bg-gray-100 text-xs text-gray-700 font-medium active:bg-gray-200"
                        >
                          恢复计入
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
