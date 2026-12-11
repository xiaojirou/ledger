"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckSquare,
  FileSpreadsheet,
  Square,
  Upload,
  X,
} from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import {
  BillParseResult,
  ParsedBillItem,
  parseBillFile,
} from "@/lib/billParser";
import { formatCents } from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";

interface BillImportModalProps {
  open: boolean;
  onClose: () => void;
}

const PLATFORM_LABEL = {
  wechat: "微信支付账单",
  alipay: "支付宝账单",
  generic: "标准账单",
};

export function BillImportModal({ open, onClose }: BillImportModalProps) {
  const { categories, transactions, batchAddTransactions, showToast } = useLedger();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parseResult, setParseResult] = useState<BillParseResult | null>(null);
  const [items, setItems] = useState<ParsedBillItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  const expenseCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === "expense" && !c.hidden)
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const incomeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === "income" && !c.hidden)
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const summary = useMemo(() => {
    let selectedCount = 0;
    let expenseCents = 0;
    let incomeCents = 0;
    for (const item of items) {
      if (!item.selected) continue;
      selectedCount++;
      if (item.type === "expense") expenseCents += item.amount_cents;
      else incomeCents += item.amount_cents;
    }
    return { selectedCount, expenseCents, incomeCents };
  }, [items]);

  if (!open) return null;

  const handleClose = () => {
    setParseResult(null);
    setItems([]);
    setErrorMsg(null);
    onClose();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMsg(null);
    setParsing(true);
    try {
      const result = await parseBillFile(file, categories, transactions);
      if (result.items.length === 0) {
        setErrorMsg("未解析到可导入的收支记录（已自动跳过不计收支和交易关闭订单）");
        setParseResult(null);
        setItems([]);
      } else {
        setParseResult(result);
        setItems(result.items);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "账单解析失败，请检查文件格式");
      setParseResult(null);
      setItems([]);
    } finally {
      setParsing(false);
    }
  };

  const toggleSelect = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, selected: !it.selected } : it))
    );
  };

  const toggleAll = () => {
    const allSelected = items.length > 0 && items.every((it) => it.selected);
    setItems((prev) => prev.map((it) => ({ ...it, selected: !allSelected })));
  };

  const handleCategoryChange = (tempId: string, nextCatId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, category_id: nextCatId } : it))
    );
  };

  const handleConfirmImport = () => {
    const chosen = items.filter((it) => it.selected);
    if (chosen.length === 0) {
      showToast("请至少勾选一条记录");
      return;
    }

    batchAddTransactions(
      chosen.map((it) => ({
        id: it.externalId,
        category_id: it.category_id,
        type: it.type,
        amount_cents: it.amount_cents,
        note: it.note,
        occurred_on: it.occurred_on,
      }))
    );
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[430px] h-[88vh] bg-white rounded-t-2xl flex flex-col pb-safe overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部栏 */}
        <div className="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <span className="font-bold text-gray-900">微信 / 支付宝账单导入</span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 text-gray-400 active:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容区 */}
        {!parseResult ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* 上传框 */}
            <button
              type="button"
              disabled={parsing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-gray-300 rounded-2xl p-8 flex flex-col items-center justify-center gap-2.5 bg-gray-50/70 active:bg-gray-100 transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-brand text-brand-text flex items-center justify-center shadow-sm">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-gray-900">
                {parsing ? "正在解析账单..." : "点击选择账单文件"}
              </div>
              <div className="text-xs text-gray-400 text-center">
                支持微信支付 <strong>.xlsx / .csv</strong> 与支付宝 <strong>.csv</strong>
                <br />
                自动识别编码（UTF-8 / GBK）、智能匹配分类并去重
              </div>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileSelected}
              className="hidden"
            />

            {errorMsg && (
              <div className="flex items-start gap-2 text-xs text-red-600 bg-red-50 px-3.5 py-3 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 导出指引 */}
            <div className="bg-gray-50 rounded-2xl p-4 space-y-3 text-xs text-gray-600">
              <div className="font-semibold text-gray-800 text-sm">
                如何导出官方账单文件？
              </div>
              <div>
                <div className="font-semibold text-gray-700 mb-1">1. 微信支付（.xlsx）</div>
                <p className="leading-relaxed text-gray-500">
                  微信 → 我 → 服务 → 钱包 → 右上角“账单” → 常见问题 → 下载账单 → 用于个人对账 → 选择时间范围并填邮箱，解压邮件附件即可得到 <code>.xlsx</code> 文件。
                </p>
              </div>
              <div>
                <div className="font-semibold text-gray-700 mb-1">2. 支付宝（.csv）</div>
                <p className="leading-relaxed text-gray-500">
                  支付宝 → 我的 → 账单 → 右上角“…” → 开具交易流水证明 → 用于个人对账 → 选择时间范围并填邮箱，解压邮件附件即可得到 <code>.csv</code> 文件。
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* 识别结果摘要栏 */}
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-brand text-brand-text text-[11px] font-semibold">
                    {PLATFORM_LABEL[parseResult.platform]}
                  </span>
                  <span className="text-xs text-gray-500">
                    解析 {items.length} 笔
                    {parseResult.duplicateCount > 0 && ` · 疑似重复 ${parseResult.duplicateCount} 笔`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParseResult(null);
                    setItems([]);
                  }}
                  className="text-xs text-blue-600 font-medium"
                >
                  重选文件
                </button>
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="inline-flex items-center gap-1.5 text-gray-700 font-medium"
                >
                  {items.length > 0 && items.every((i) => i.selected) ? (
                    <CheckSquare className="w-4 h-4 text-gray-900" />
                  ) : (
                    <Square className="w-4 h-4 text-gray-400" />
                  )}
                  <span>全选 ({summary.selectedCount}/{items.length})</span>
                </button>
                <div className="flex items-center gap-3 tabular-nums text-gray-600">
                  <span>支出 ¥{formatCents(summary.expenseCents)}</span>
                  {summary.incomeCents > 0 && (
                    <span className="text-emerald-600">
                      收入 ¥{formatCents(summary.incomeCents)}
                    </span>
                  )}
                </div>
              </div>

              {(parseResult.skippedNeutral > 0 || parseResult.skippedRefundOrClosed > 0) && (
                <div className="text-[11px] text-gray-400">
                  已自动过滤：不计收支 {parseResult.skippedNeutral} 笔、已关闭/失败{" "}
                  {parseResult.skippedRefundOrClosed} 笔（退款记录已保留）
                </div>
              )}
            </div>

            {/* 校对列表 */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 px-3">
              {items.map((item) => {
                const cat = categoryMap.get(item.category_id);
                const catOptions =
                  item.type === "expense" ? expenseCategories : incomeCategories;

                return (
                  <div
                    key={item.tempId}
                    className={`py-2.5 flex items-center gap-2.5 transition-opacity ${
                      item.selected ? "opacity-100" : "opacity-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSelect(item.tempId)}
                      className="p-1 shrink-0"
                    >
                      {item.selected ? (
                        <CheckSquare className="w-4 h-4 text-gray-900" />
                      ) : (
                        <Square className="w-4 h-4 text-gray-300" />
                      )}
                    </button>

                    <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                      <CategoryIcon
                        name={cat?.icon || "MoreHorizontal"}
                        className="w-4 h-4"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-gray-900 truncate">
                          {item.note || cat?.name || "其他"}
                        </span>
                        {item.statusTag && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[10px] shrink-0">
                            {item.statusTag}
                          </span>
                        )}
                        {item.isDuplicate && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] shrink-0">
                            可能重复
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] text-gray-400 tabular-nums">
                          {item.occurred_on}
                        </span>
                        <select
                          value={item.category_id}
                          onChange={(e) =>
                            handleCategoryChange(item.tempId, e.target.value)
                          }
                          className="text-[11px] bg-gray-100 text-gray-700 rounded-md px-1.5 py-0.5 outline-none"
                        >
                          {catOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        item.type === "income" ? "text-emerald-600" : "text-gray-900"
                      }`}
                    >
                      {item.type === "income" ? "+" : "-"}
                      {formatCents(item.amount_cents)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 底部确认按钮 */}
            <div className="p-4 border-t border-gray-100 bg-white shrink-0">
              <button
                type="button"
                disabled={summary.selectedCount === 0}
                onClick={handleConfirmImport}
                className="w-full py-3 rounded-xl bg-brand text-brand-text font-bold text-sm flex items-center justify-center gap-1.5 active:brightness-95 disabled:opacity-40"
              >
                <Check className="w-4 h-4" />
                确认导入（{summary.selectedCount} 笔）
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
