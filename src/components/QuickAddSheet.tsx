"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Delete, Settings, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { getDefaultNoteForCategory } from "@/lib/constants";
import {
  centsToInputString,
  evaluateExpressionToCents,
  formatDateChip,
  getOffsetDateStr,
  getTodayStr,
  hasPendingOperator,
} from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";
import { Transaction, TransactionType } from "@/types/ledger";

interface QuickAddSheetProps {
  open: boolean;
  editingTx: Transaction | null;
  onClose: () => void;
  onOpenCategoryManager: () => void;
}

export function QuickAddSheet({
  open,
  editingTx,
  onClose,
  onOpenCategoryManager,
}: QuickAddSheetProps) {
  const { categories, addTransaction, updateTransaction, showToast } = useLedger();

  const [type, setType] = useState<TransactionType>("expense");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [expr, setExpr] = useState<string>("0");
  const [note, setNote] = useState<string>("");
  const [occurredOn, setOccurredOn] = useState<string>(getTodayStr());
  const [excludeFromBudget, setExcludeFromBudget] = useState<boolean>(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const initializedKeyRef = useRef<string | null>(null);
  // 记录当前备注是否由系统自动填充，切换分类时只替换自动备注，绝不覆盖用户手写内容
  const isAutoNoteRef = useRef<boolean>(false);

  const visibleCategories = useMemo(
    () =>
      categories
        .filter(
          (c) =>
            c.type === type &&
            (!c.hidden || (editingTx && c.id === editingTx.category_id))
        )
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories, type, editingTx]
  );

  const blurActiveInput = () => {
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement.tagName === "INPUT"
    ) {
      document.activeElement.blur();
    }
  };

  // 仅在弹窗刚打开或切换编辑对象时初始化表单，绝不因后台同步刷新 categories 而清空用户输入
  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }

    const sessionKey = editingTx ? `edit:${editingTx.id}` : "new";
    if (initializedKeyRef.current === sessionKey) {
      return;
    }
    initializedKeyRef.current = sessionKey;

    if (editingTx) {
      setType(editingTx.type);
      setSelectedCategoryId(editingTx.category_id);
      setExpr(centsToInputString(editingTx.amount_cents));
      setNote(editingTx.note || "");
      isAutoNoteRef.current = false;
      setOccurredOn(editingTx.occurred_on);
      setExcludeFromBudget(Boolean(editingTx.exclude_from_budget));
    } else {
      setType("expense");
      const firstExp = categoriesRef.current
        .filter((c) => c.type === "expense" && !c.hidden)
        .sort((a, b) => a.sort_order - b.sort_order)[0];
      setSelectedCategoryId(firstExp?.id || "");
      setExpr("0");
      const defaultNote = getDefaultNoteForCategory(firstExp);
      setNote(defaultNote);
      isAutoNoteRef.current = Boolean(defaultNote);
      setOccurredOn(getTodayStr());
      setExcludeFromBudget(false);
    }
    setShowDatePicker(false);
  }, [open, editingTx]);

  // 兜底：若刚打开时分类尚未选定且分类列表随后加载完成，仅补选默认分类，不触碰金额与备注
  useEffect(() => {
    if (!open || selectedCategoryId) return;
    const first = visibleCategories[0];
    if (first) {
      setSelectedCategoryId(first.id);
    }
  }, [open, selectedCategoryId, visibleCategories]);

  const applyDefaultNoteIfSafe = (cat?: { id: string; name: string }) => {
    if (editingTx) return;
    if (note.trim() === "" || isAutoNoteRef.current) {
      const nextDefault = getDefaultNoteForCategory(cat);
      setNote(nextDefault);
      isAutoNoteRef.current = Boolean(nextDefault);
    }
  };

  const handleSelectCategory = (cat: { id: string; name: string }) => {
    setSelectedCategoryId(cat.id);
    applyDefaultNoteIfSafe(cat);
  };

  const handleSwitchType = (nextType: TransactionType) => {
    if (nextType === type) return;
    setType(nextType);
    const first = categories
      .filter((c) => c.type === nextType && !c.hidden)
      .sort((a, b) => a.sort_order - b.sort_order)[0];
    setSelectedCategoryId(first?.id || "");
    applyDefaultNoteIfSafe(first);
  };

  const pendingEquals = useMemo(() => {
    // 只有包含 +/- 且运算符后面跟了数字，才显示 "="
    if (!hasPendingOperator(expr)) return false;
    return !/[+-]$/.test(expr);
  }, [expr]);

  const handleDigit = (digit: string) => {
    blurActiveInput();
    setExpr((prev) => {
      // 获取当前正在输入的最后一个数字段
      const segments = prev.split(/[+-]/);
      const lastSeg = segments[segments.length - 1] || "";

      // 限制小数点后最多 2 位
      if (lastSeg.includes(".")) {
        const decLen = lastSeg.split(".")[1]?.length || 0;
        if (decLen >= 2) return prev;
      }
      // 限制整数部分最长 8 位
      const intPart = lastSeg.split(".")[0] || "";
      if (!lastSeg.includes(".") && intPart.length >= 8) return prev;

      if (prev === "0") return digit;
      if (lastSeg === "0" && prev.length > 1) {
        return prev.slice(0, -1) + digit;
      }
      return prev + digit;
    });
  };

  const handleDot = () => {
    blurActiveInput();
    setExpr((prev) => {
      const segments = prev.split(/[+-]/);
      const lastSeg = segments[segments.length - 1] || "";
      if (lastSeg.includes(".")) return prev;
      if (lastSeg === "") return prev + "0.";
      return prev + ".";
    });
  };

  const handleOperator = (op: "+" | "-") => {
    blurActiveInput();
    if (expr === "0") return;
    if (/[+-]$/.test(expr)) {
      setExpr(expr.slice(0, -1) + op);
      return;
    }
    // 如果已有待计算算式，先在 setState 外求出中间结果再接运算符，避免在 updater 内调用 showToast
    if (hasPendingOperator(expr)) {
      const res = evaluateExpressionToCents(expr);
      if (res <= 0) {
        showToast("中间计算结果需大于 0");
        setExpr("0");
        return;
      }
      setExpr(centsToInputString(res) + op);
      return;
    }
    setExpr(expr + op);
  };

  const handleBackspace = () => {
    blurActiveInput();
    setExpr((prev) => {
      if (prev.length <= 1) return "0";
      const next = prev.slice(0, -1);
      return next === "-" ? "0" : next;
    });
  };

  const handleSubmitOrEquals = () => {
    if (pendingEquals) {
      const resultCents = evaluateExpressionToCents(expr);
      if (resultCents <= 0) {
        setExpr("0");
        showToast("计算结果需大于 0");
      } else {
        setExpr(centsToInputString(resultCents));
      }
      return;
    }

    const amountCents = evaluateExpressionToCents(expr);
    if (amountCents <= 0) {
      showToast("请输入有效金额");
      return;
    }
    if (!selectedCategoryId) {
      showToast("请选择一个分类");
      return;
    }

    const payload = {
      category_id: selectedCategoryId,
      type,
      amount_cents: amountCents,
      note: note.trim().slice(0, 50),
      occurred_on: occurredOn,
      exclude_from_budget: type === "expense" ? excludeFromBudget : false,
    };

    if (editingTx) {
      updateTransaction(editingTx.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/40">
      <div className="w-full max-w-[430px] h-full bg-white flex flex-col animate-in slide-in-from-bottom duration-200">
        {/* 顶部栏 */}
        <header className="bg-brand text-brand-text pt-safe shrink-0">
          <div className="h-12 px-4 flex items-center justify-between relative">
            <div className="w-12 text-xs opacity-70">
              {editingTx ? "编辑" : ""}
            </div>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => handleSwitchType("expense")}
                className={`py-2 text-[15px] relative transition-opacity ${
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
                onClick={() => handleSwitchType("income")}
                className={`py-2 text-[15px] relative transition-opacity ${
                  type === "income" ? "font-bold opacity-100" : "opacity-60"
                }`}
              >
                收入
                {type === "income" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-current rounded-full" />
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-12 text-right text-sm font-medium active:opacity-60"
            >
              取消
            </button>
          </div>
        </header>

        {/* 分类网格区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-4 gap-y-4 gap-x-2">
            {visibleCategories.map((cat) => {
              const selected = cat.id === selectedCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                >
                  <div
                    className={`w-13 h-13 w-[52px] h-[52px] rounded-full flex items-center justify-center transition-colors ${
                      selected
                        ? "bg-brand text-brand-text shadow-sm"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    <CategoryIcon name={cat.icon} className="w-6 h-6" strokeWidth={1.9} />
                  </div>
                  <span
                    className={`text-xs ${
                      selected ? "text-gray-900 font-semibold" : "text-gray-600"
                    }`}
                  >
                    {cat.name}
                    {cat.hidden ? "(已隐藏)" : ""}
                  </span>
                </button>
              );
            })}

            {/* 分类管理入口 */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCategoryManager();
              }}
              className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              <div className="w-[52px] h-[52px] rounded-full bg-gray-50 border border-dashed border-gray-300 text-gray-500 flex items-center justify-center">
                <Settings className="w-5 h-5" />
              </div>
              <span className="text-xs text-gray-500">设置</span>
            </button>
          </div>
        </div>

        {/* 底部自定义计算器键盘 */}
        <div className="shrink-0 bg-gray-100 border-t border-gray-200 pb-safe">
          {/* 快捷日期弹出条 */}
          {showDatePicker && (
            <div className="bg-white border-b border-gray-200 px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[
                  { label: "今天", value: getTodayStr() },
                  { label: "昨天", value: getOffsetDateStr(-1) },
                  { label: "前天", value: getOffsetDateStr(-2) },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setOccurredOn(opt.value);
                      setShowDatePicker(false);
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      occurredOn === opt.value
                        ? "bg-brand text-brand-text"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={occurredOn}
                  onChange={(e) => {
                    if (e.target.value) {
                      setOccurredOn(e.target.value);
                      setShowDatePicker(false);
                    }
                  }}
                  className="text-xs border border-gray-200 rounded-md px-2 py-1 text-gray-700 bg-gray-50"
                />
                <button
                  type="button"
                  onClick={() => setShowDatePicker(false)}
                  className="p-1 text-gray-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* 备注 + 实时金额显示条（加大高度与字号，输入更清晰） */}
          <div className="bg-gray-50 px-3.5 py-3 flex items-center justify-between gap-2 border-b border-gray-200">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="text-xs text-gray-400 shrink-0">备注:</span>
              <input
                type="text"
                value={note}
                onChange={(e) => {
                  isAutoNoteRef.current = false;
                  setNote(e.target.value);
                }}
                placeholder="点击写备注..."
                maxLength={50}
                className="w-full bg-transparent text-[15px] text-gray-800 placeholder:text-gray-400 outline-none select-text"
              />
            </div>
            {type === "expense" && (
              <button
                type="button"
                onClick={() => setExcludeFromBudget((v) => !v)}
                className={`px-2.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors border ${
                  excludeFromBudget
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : "bg-white text-gray-500 border-gray-200"
                }`}
              >
                {excludeFromBudget ? "不计预算" : "计入预算"}
              </button>
            )}
            <div
              className={`text-right font-bold text-gray-900 tabular-nums shrink-0 leading-none ${
                expr.length > 10
                  ? "text-lg"
                  : expr.length > 7
                    ? "text-xl"
                    : "text-3xl"
              }`}
            >
              {expr}
            </div>
          </div>

          {/* 4x4 大号计算器键盘网格（单键高度 72px，大拇指更好按） */}
          <div className="grid grid-cols-4 gap-px bg-gray-200">
            {["7", "8", "9"].map((n) => (
              <KeyButton key={n} label={n} onClick={() => handleDigit(n)} />
            ))}
            <button
              type="button"
              onClick={() => setShowDatePicker((v) => !v)}
              className="h-[72px] bg-white active:bg-gray-100 flex items-center justify-center gap-1.5 text-[15px] font-medium text-gray-700"
            >
              <Calendar className="w-4 h-4 text-gray-500" />
              <span>{formatDateChip(occurredOn)}</span>
            </button>

            {["4", "5", "6"].map((n) => (
              <KeyButton key={n} label={n} onClick={() => handleDigit(n)} />
            ))}
            <KeyButton label="+" onClick={() => handleOperator("+")} />

            {["1", "2", "3"].map((n) => (
              <KeyButton key={n} label={n} onClick={() => handleDigit(n)} />
            ))}
            <KeyButton label="-" onClick={() => handleOperator("-")} />

            <KeyButton label="." onClick={handleDot} />
            <KeyButton label="0" onClick={() => handleDigit("0")} />
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="退格"
              className="h-[72px] bg-white active:bg-gray-100 flex items-center justify-center text-gray-700"
            >
              <Delete className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={handleSubmitOrEquals}
              className="h-[72px] bg-brand text-brand-text active:brightness-95 flex items-center justify-center text-lg font-bold"
            >
              {pendingEquals ? "=" : "完成"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function KeyButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[72px] bg-white active:bg-gray-100 flex items-center justify-center text-2xl font-semibold text-gray-900 tabular-nums"
    >
      {label}
    </button>
  );
}
