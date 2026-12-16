"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronRight, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  formatCents,
  formatDateToYYYYMMDD,
  getWeekStart,
} from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";
import { Transaction, TransactionType } from "@/types/ledger";

type PeriodMode = "week" | "month" | "year";

interface PeriodOption {
  key: string;
  label: string;
  start: string;
  end: string;
  /** 趋势图横轴槽位 */
  slots: Array<{ key: string; label: string }>;
}

function buildWeekOptions(): PeriodOption[] {
  const today = new Date();
  const currentMonday = getWeekStart(today);
  const options: PeriodOption[] = [];
  const weekLabels = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

  for (let i = 7; i >= 0; i--) {
    const start = new Date(currentMonday);
    start.setDate(start.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);

    const slots: Array<{ key: string; label: string }> = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setDate(cur.getDate() + d);
      slots.push({
        key: formatDateToYYYYMMDD(cur),
        label: weekLabels[d],
      });
    }

    const startStr = formatDateToYYYYMMDD(start);
    const endStr = formatDateToYYYYMMDD(end);
    const label =
      i === 0
        ? "本周"
        : i === 1
          ? "上周"
          : `${start.getMonth() + 1}/${start.getDate()}-${end.getMonth() + 1}/${end.getDate()}`;

    options.push({
      key: `week-${startStr}`,
      label,
      start: startStr,
      end: endStr,
      slots,
    });
  }
  return options;
}

function buildMonthOptions(): PeriodOption[] {
  const today = new Date();
  const options: PeriodOption[] = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

    const slots: Array<{ key: string; label: string }> = [];
    for (let day = 1; day <= daysInMonth; day++) {
      slots.push({
        key: `${monthPrefix}-${String(day).padStart(2, "0")}`,
        label: String(day),
      });
    }

    options.push({
      key: `month-${monthPrefix}`,
      label: i === 0 ? "本月" : i === 1 ? "上月" : `${year === today.getFullYear() ? "" : `${year}-`}${month}月`,
      start: `${monthPrefix}-01`,
      end: `${monthPrefix}-${String(daysInMonth).padStart(2, "0")}`,
      slots,
    });
  }
  return options;
}

function buildYearOptions(transactions: Transaction[]): PeriodOption[] {
  const currentYear = new Date().getFullYear();
  let minYear = currentYear - 3;
  for (const tx of transactions) {
    const y = parseInt(tx.occurred_on.slice(0, 4), 10);
    if (Number.isFinite(y) && y >= 2000 && y < minYear) {
      minYear = y;
    }
  }
  const options: PeriodOption[] = [];

  for (let y = minYear; y <= currentYear; y++) {
    const slots = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      return {
        key: `${y}-${String(m).padStart(2, "0")}`,
        label: `${m}月`,
      };
    });

    options.push({
      key: `year-${y}`,
      label: y === currentYear ? "今年" : `${y}年`,
      start: `${y}-01-01`,
      end: `${y}-12-31`,
      slots,
    });
  }
  return options;
}

export function ChartsView({
  onEditTransaction,
}: {
  onEditTransaction: (tx: Transaction) => void;
}) {
  const { categories, transactions, theme } = useLedger();

  const [type, setType] = useState<TransactionType>("expense");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [selectedOffset, setSelectedOffset] = useState<number>(-1); // -1 表示选中最后一个（本周/本月/今年）
  const [drillCategoryId, setDrillCategoryId] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = timelineRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [periodMode]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const periodOptions = useMemo(() => {
    if (periodMode === "week") return buildWeekOptions();
    if (periodMode === "month") return buildMonthOptions();
    return buildYearOptions(transactions);
  }, [periodMode, transactions]);

  const activePeriod = useMemo(() => {
    if (selectedOffset < 0 || selectedOffset >= periodOptions.length) {
      return periodOptions[periodOptions.length - 1];
    }
    return periodOptions[selectedOffset];
  }, [periodOptions, selectedOffset]);

  const handleModeChange = (mode: PeriodMode) => {
    setPeriodMode(mode);
    setSelectedOffset(-1);
  };

  const filteredTxs = useMemo(() => {
    return transactions.filter(
      (tx) =>
        tx.type === type &&
        tx.occurred_on >= activePeriod.start &&
        tx.occurred_on <= activePeriod.end
    );
  }, [transactions, type, activePeriod]);

  const totalCents = useMemo(
    () => filteredTxs.reduce((sum, tx) => sum + tx.amount_cents, 0),
    [filteredTxs]
  );

  const avgCents = useMemo(() => {
    const divisor = activePeriod.slots.length || 1;
    return Math.round(totalCents / divisor);
  }, [totalCents, activePeriod]);

  const chartData = useMemo(() => {
    const bucket = new Map<string, number>();
    for (const tx of filteredTxs) {
      const key = periodMode === "year" ? tx.occurred_on.slice(0, 7) : tx.occurred_on;
      bucket.set(key, (bucket.get(key) || 0) + tx.amount_cents);
    }

    return activePeriod.slots.map((slot) => ({
      name: slot.label,
      fullKey: slot.key,
      amount: Number(((bucket.get(slot.key) || 0) / 100).toFixed(2)),
    }));
  }, [filteredTxs, activePeriod, periodMode]);

  const ranking = useMemo(() => {
    const map = new Map<string, { categoryId: string; totalCents: number; count: number }>();
    for (const tx of filteredTxs) {
      const existing = map.get(tx.category_id);
      if (existing) {
        existing.totalCents += tx.amount_cents;
        existing.count += 1;
      } else {
        map.set(tx.category_id, {
          categoryId: tx.category_id,
          totalCents: tx.amount_cents,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalCents - a.totalCents);
  }, [filteredTxs]);

  const drillTxs = useMemo(() => {
    if (!drillCategoryId) return [];
    return filteredTxs
      .filter((tx) => tx.category_id === drillCategoryId)
      .sort((a, b) => b.amount_cents - a.amount_cents);
  }, [filteredTxs, drillCategoryId]);

  const maxRankCents = ranking[0]?.totalCents || 1;
  const lineColor = theme.id === "minimal-dark" ? "#1F2937" : "#F59E0B";

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* 顶部控制区 */}
      <header className="bg-brand text-brand-text pt-safe shrink-0 shadow-sm">
        <div className="px-4 pt-3 pb-2.5 space-y-2.5">
          {/* 支出 / 收入切换 */}
          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={`text-[15px] pb-1 relative ${
                type === "expense" ? "font-bold opacity-100" : "opacity-60"
              }`}
            >
              支出
              {type === "expense" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-current rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setType("income")}
              className={`text-[15px] pb-1 relative ${
                type === "income" ? "font-bold opacity-100" : "opacity-60"
              }`}
            >
              收入
              {type === "income" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-current rounded-full" />
              )}
            </button>
          </div>

          {/* 周 / 月 / 年分段控件 */}
          <div className="grid grid-cols-3 border border-current/25 rounded-lg overflow-hidden text-xs font-medium">
            {(
              [
                { id: "week", label: "周" },
                { id: "month", label: "月" },
                { id: "year", label: "年" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleModeChange(item.id)}
                className={`py-1.5 transition-colors ${
                  periodMode === item.id
                    ? "bg-black/80 text-white"
                    : "bg-transparent opacity-80"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* 时间轴横向滚动条 */}
        <div
          ref={timelineRef}
          className="bg-white/95 border-t border-black/5 px-2 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {periodOptions.map((opt, idx) => {
            const isActive = opt.key === activePeriod.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedOffset(idx)}
                className={`px-3 py-1 rounded-full text-xs whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-brand text-brand-text font-semibold"
                    : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* 主体统计内容 */}
      <main className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* 汇总与折线图卡片 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-baseline justify-between mb-3">
            <div>
              <div className="text-xs text-gray-400">
                总{type === "expense" ? "支出" : "收入"}
              </div>
              <div className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">
                ¥{formatCents(totalCents)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-gray-400">
                {periodMode === "year" ? "月均" : "日均"}
              </div>
              <div className="text-sm font-semibold text-gray-600 tabular-nums mt-0.5">
                ¥{formatCents(avgCents)}
              </div>
            </div>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#9CA3AF" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  interval={periodMode === "month" ? 4 : 0}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "#9CA3AF" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: number) => [`¥${Number(value).toFixed(2)}`, type === "expense" ? "支出" : "收入"]}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload as { fullKey?: string } | undefined;
                    return item?.fullKey || String(label);
                  }}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #E5E7EB",
                    fontSize: "12px",
                    padding: "6px 10px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="amount"
                  stroke={lineColor}
                  strokeWidth={2.2}
                  dot={{ r: 2.5, fill: lineColor, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 分类排行榜 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-gray-900">
              {type === "expense" ? "支出排行榜" : "收入排行榜"}
            </h2>
            <span className="text-xs text-gray-400">
              共 {filteredTxs.length} 笔
            </span>
          </div>

          {ranking.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">
              当前周期暂无{type === "expense" ? "支出" : "收入"}数据
            </div>
          ) : (
            <div className="space-y-3.5">
              {ranking.map((item) => {
                const cat = categoryMap.get(item.categoryId);
                const percent =
                  totalCents > 0 ? ((item.totalCents / totalCents) * 100).toFixed(1) : "0.0";
                const barWidth = Math.max(4, Math.round((item.totalCents / maxRankCents) * 100));

                return (
                  <button
                    key={item.categoryId}
                    type="button"
                    onClick={() => setDrillCategoryId(item.categoryId)}
                    className="w-full flex items-center gap-3 text-left active:opacity-75 transition-opacity"
                  >
                    <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                      <CategoryIcon
                        name={cat?.icon || "MoreHorizontal"}
                        className="w-4 h-4"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-gray-900 truncate">
                            {cat?.name || "其他"}
                          </span>
                          <span className="text-xs text-gray-400 tabular-nums">
                            {percent}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-semibold text-gray-900 tabular-nums">
                            ¥{formatCents(item.totalCents)}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand rounded-full transition-all duration-300"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* 分类明细下钻弹窗 */}
      {drillCategoryId && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setDrillCategoryId(null)}
        >
          <div
            className="w-full max-w-[430px] max-h-[75vh] bg-white rounded-t-2xl flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between">
              <div className="font-bold text-gray-900 text-sm">
                {categoryMap.get(drillCategoryId)?.name || "其他"} · {activePeriod.label}明细
              </div>
              <button
                type="button"
                onClick={() => setDrillCategoryId(null)}
                className="p-1 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-50 px-4">
              {drillTxs.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    setDrillCategoryId(null);
                    onEditTransaction(tx);
                  }}
                  className="w-full py-3 flex items-center justify-between text-left active:bg-gray-50"
                >
                  <div className="min-w-0 pr-3">
                    <div className="text-sm font-medium text-gray-900 truncate">
                      {tx.note || categoryMap.get(tx.category_id)?.name || "其他"}
                    </div>
                    <div className="text-xs text-gray-400 tabular-nums mt-0.5">
                      {tx.occurred_on}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-gray-900 tabular-nums shrink-0">
                    ¥{formatCents(tx.amount_cents)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
