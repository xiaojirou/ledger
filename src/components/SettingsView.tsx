"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Smartphone,
  Tags,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { BillImportModal } from "@/components/BillImportModal";
import { useLedger } from "@/context/LedgerContext";
import { AVAILABLE_ICONS, THEMES } from "@/lib/constants";
import { getTodayStr } from "@/lib/format";
import { CategoryIcon } from "@/lib/icons";
import {
  buildCsvContent,
  buildJsonBackup,
  triggerFileDownload,
} from "@/lib/repository";
import { LedgerBackup, ThemeId, TransactionType } from "@/types/ledger";

interface SettingsViewProps {
  openCategoryModalTrigger?: number;
}

export function SettingsView({ openCategoryModalTrigger = 0 }: SettingsViewProps) {
  const {
    categories,
    transactions,
    themeId,
    setTheme,
    addCategory,
    deleteCategory,
    toggleCategoryVisibility,
    importBackup,
    clearAllTransactions,
    showToast,
    isCloudConfigured,
    user,
    syncStatus,
    signOut,
    refreshCloudData,
  } = useLedger();

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showBillImport, setShowBillImport] = useState(false);

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [catTab, setCatTab] = useState<TransactionType>("expense");
  const [newCatName, setNewCatName] = useState("");
  const [newCatIcon, setNewCatIcon] = useState<string>("Sparkles");
  const [showAddCatForm, setShowAddCatForm] = useState(false);

  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<LedgerBackup | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (openCategoryModalTrigger > 0) {
      setShowCategoryModal(true);
    }
  }, [openCategoryModalTrigger]);

  const recordedDays = useMemo(() => {
    return new Set(transactions.map((t) => t.occurred_on)).size;
  }, [transactions]);

  const handleExportCsv = () => {
    const csv = buildCsvContent(transactions, categories);
    triggerFileDownload(csv, `JR记账_${getTodayStr()}.csv`, "text/csv;charset=utf-8");
    showToast("已导出 CSV 表格");
  };

  const handleExportJson = () => {
    const json = buildJsonBackup(categories, transactions);
    triggerFileDownload(
      json,
      `JR记账备份_${getTodayStr()}.json`,
      "application/json;charset=utf-8"
    );
    showToast("已导出 JSON 备份");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LedgerBackup;
        if (!Array.isArray(parsed.transactions)) {
          showToast("备份文件格式无效");
          return;
        }
        // 严格清洗脏数据，防止非法金额/日期写入导致统计 NaN
        const validTxs = parsed.transactions.filter(
          (tx) =>
            tx &&
            typeof tx.id === "string" &&
            tx.id.trim().length > 0 &&
            (tx.type === "expense" || tx.type === "income") &&
            typeof tx.amount_cents === "number" &&
            Number.isFinite(tx.amount_cents) &&
            tx.amount_cents > 0 &&
            typeof tx.occurred_on === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(tx.occurred_on)
        );
        const validCats = Array.isArray(parsed.categories)
          ? parsed.categories.filter(
              (c) =>
                c &&
                typeof c.id === "string" &&
                typeof c.name === "string" &&
                (c.type === "expense" || c.type === "income")
            )
          : [];
        if (validTxs.length === 0 && parsed.transactions.length > 0) {
          showToast("备份文件中没有合法的账单记录");
          return;
        }
        setPendingBackup({
          version: 1,
          exported_at: parsed.exported_at || new Date().toISOString(),
          categories: validCats,
          transactions: validTxs,
        });
      } catch {
        showToast("无法解析 JSON 文件");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCreateCategory = () => {
    const trimmed = newCatName.trim().slice(0, 6);
    if (!trimmed) {
      showToast("请输入分类名称");
      return;
    }
    const duplicate = categories.some(
      (c) => c.type === catTab && c.name.trim() === trimmed
    );
    if (duplicate) {
      showToast(`已存在名为「${trimmed}」的分类`);
      return;
    }
    addCategory({
      name: trimmed,
      type: catTab,
      icon: newCatIcon,
    });
    setNewCatName("");
    setShowAddCatForm(false);
  };

  const handleToggleCategoryVisibility = (catId: string, currentlyHidden?: boolean) => {
    if (!currentlyHidden) {
      const visibleCount = filteredCats.filter((c) => !c.hidden).length;
      if (visibleCount <= 1) {
        showToast("至少需要保留 1 个可见分类");
        return;
      }
    }
    toggleCategoryVisibility(catId);
  };

  const filteredCats = useMemo(
    () =>
      categories
        .filter((c) => c.type === catTab)
        .sort((a, b) => a.sort_order - b.sort_order),
    [categories, catTab]
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      {/* 顶部个人状态卡片 */}
      <header className="bg-brand text-brand-text pt-safe shrink-0 shadow-sm">
        <div className="px-5 pt-5 pb-6">
          <div className="flex items-center justify-between mb-5 gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-full bg-white/90 text-gray-900 font-bold text-base flex items-center justify-center shadow-sm shrink-0">
                JR
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold truncate">
                  {user?.email || "个人记账本"}
                </div>
                <div className="inline-flex items-center gap-1 text-xs opacity-80 mt-0.5">
                  {user ? (
                    <>
                      <Cloud className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {syncStatus === "syncing"
                          ? "云端同步中..."
                          : syncStatus === "error"
                            ? "同步异常，请点击刷新"
                            : "云端已同步"}
                      </span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isCloudConfigured
                          ? "未登录（当前本地模式）"
                          : "本地体验模式（待配置云端）"}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {isCloudConfigured && (
              user ? (
                <button
                  type="button"
                  onClick={refreshCloudData}
                  disabled={syncStatus === "syncing"}
                  className="p-2 rounded-full bg-white/30 active:bg-white/50 shrink-0"
                  title="刷新云端数据"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${syncStatus === "syncing" ? "animate-spin" : ""}`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-3 py-1.5 rounded-full bg-black/80 text-white text-xs font-semibold shrink-0 active:opacity-80"
                >
                  登录同步
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 bg-white/25 rounded-2xl p-3.5 backdrop-blur-sm">
            <div className="text-center border-r border-black/10">
              <div className="text-2xl font-bold tabular-nums">{recordedDays}</div>
              <div className="text-xs opacity-75 mt-0.5">记账总天数</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold tabular-nums">{transactions.length}</div>
              <div className="text-xs opacity-75 mt-0.5">记账总笔数</div>
            </div>
          </div>
        </div>
      </header>

      {/* 设置项列表 */}
      <main className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* 云端同步管理区 */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-50 overflow-hidden">
          {!isCloudConfigured ? (
            <SettingRow
              icon={<Cloud className="w-4 h-4 text-blue-500" />}
              title="云端同步（Supabase）"
              subtitle="配置环境变量后即可登录同步多端数据"
              onClick={() => showToast("请按 doc/DEPLOY_GUIDE.md 配置 Supabase 密钥")}
            />
          ) : !user ? (
            <SettingRow
              icon={<LogIn className="w-4 h-4 text-blue-500" />}
              title="登录 / 注册云端同步"
              subtitle="手机与电脑实时同步，换机不丢账单"
              onClick={() => setShowAuthModal(true)}
            />
          ) : (
            <>
              <SettingRow
                icon={<RefreshCw className="w-4 h-4 text-emerald-500" />}
                title="立即刷新云端数据"
                subtitle={`当前账号：${user.email}`}
                onClick={refreshCloudData}
              />
              <SettingRow
                icon={<LogOut className="w-4 h-4 text-gray-500" />}
                title="退出云端登录"
                subtitle="退出后将切换回本地模式"
                onClick={signOut}
              />
            </>
          )}
        </section>

        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-50 overflow-hidden">
          <SettingRow
            icon={<Tags className="w-4 h-4 text-amber-500" />}
            title="分类管理"
            subtitle={`共 ${categories.length} 个收支分类`}
            onClick={() => setShowCategoryModal(true)}
          />
          <SettingRow
            icon={<Palette className="w-4 h-4 text-sky-500" />}
            title="主题配色"
            subtitle={THEMES[themeId].name}
            onClick={() => setShowThemeModal(true)}
          />
        </section>

        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-50 overflow-hidden">
          <SettingRow
            icon={<Upload className="w-4 h-4 text-emerald-600" />}
            title="微信 / 支付宝账单导入"
            subtitle="支持微信 .xlsx/.csv 与支付宝 .csv 智能分类导入"
            onClick={() => setShowBillImport(true)}
          />
          <SettingRow
            icon={<FileSpreadsheet className="w-4 h-4 text-emerald-500" />}
            title="导出 CSV 表格"
            subtitle="可用 Excel / Numbers 直接打开"
            onClick={handleExportCsv}
          />
          <SettingRow
            icon={<Download className="w-4 h-4 text-indigo-500" />}
            title="导出 JSON 完整备份"
            subtitle="包含所有分类和账单数据"
            onClick={handleExportJson}
          />
          <SettingRow
            icon={<Upload className="w-4 h-4 text-purple-500" />}
            title="从 JSON 恢复备份"
            subtitle="支持合并或覆盖导入"
            onClick={() => fileInputRef.current?.click()}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </section>

        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-50 overflow-hidden">
          <SettingRow
            icon={<Smartphone className="w-4 h-4 text-gray-700" />}
            title="添加到 iPhone 主屏幕"
            subtitle="Safari 全屏安装指引"
            onClick={() => setShowIosGuide(true)}
          />
          {!user && (
            <SettingRow
              icon={<Trash2 className="w-4 h-4 text-red-500" />}
              title="清空所有账单记录"
              subtitle="清除本地示例数据或重置账本"
              onClick={() => setConfirmClear(true)}
            />
          )}
        </section>
      </main>

      {/* 分类管理弹窗 */}
      {showCategoryModal && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowCategoryModal(false)}
        >
          <div
            className="w-full max-w-[430px] h-[82vh] bg-white rounded-t-2xl flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between">
              <span className="font-bold text-gray-900">分类管理</span>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="p-1 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 pt-3 flex items-center justify-between gap-2">
              <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setCatTab("expense")}
                  className={`px-4 py-1.5 rounded-md ${
                    catTab === "expense" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                  }`}
                >
                  支出
                </button>
                <button
                  type="button"
                  onClick={() => setCatTab("income")}
                  className={`px-4 py-1.5 rounded-md ${
                    catTab === "income" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                  }`}
                >
                  收入
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCatForm((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-brand text-brand-text text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                新增分类
              </button>
            </div>

            {showAddCatForm && (
              <div className="mx-4 mt-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  maxLength={6}
                  placeholder="输入分类名称（最多6字）"
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-gray-400 select-text"
                />
                <div className="grid grid-cols-6 gap-2 max-h-28 overflow-y-auto">
                  {AVAILABLE_ICONS.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setNewCatIcon(iconName)}
                      className={`h-9 rounded-lg flex items-center justify-center ${
                        newCatIcon === iconName
                          ? "bg-brand text-brand-text"
                          : "bg-white text-gray-600 border border-gray-100"
                      }`}
                    >
                      <CategoryIcon name={iconName} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddCatForm(false)}
                    className="px-3 py-1.5 text-xs text-gray-500"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className="px-4 py-1.5 rounded-lg bg-brand text-brand-text text-xs font-semibold"
                  >
                    保存分类
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-3 divide-y divide-gray-50">
              {filteredCats.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center ${
                        cat.hidden ? "bg-gray-100 text-gray-300" : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      <CategoryIcon name={cat.icon} className="w-4 h-4" />
                    </div>
                    <div>
                      <span
                        className={`text-sm font-medium ${
                          cat.hidden ? "text-gray-400 line-through" : "text-gray-900"
                        }`}
                      >
                        {cat.name}
                      </span>
                      {cat.is_default && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400">
                          默认
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleCategoryVisibility(cat.id, cat.hidden)}
                      className="p-2 text-gray-400 active:text-gray-700"
                      title={cat.hidden ? "显示分类" : "隐藏分类"}
                    >
                      {cat.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    {!cat.is_default && (
                      <button
                        type="button"
                        onClick={() => deleteCategory(cat.id)}
                        className="p-2 text-red-400 active:text-red-600"
                        title="删除分类"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 主题切换弹窗 */}
      {showThemeModal && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowThemeModal(false)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-bold text-gray-900">选择主题配色</span>
              <button type="button" onClick={() => setShowThemeModal(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(THEMES) as ThemeId[]).map((id) => {
                const item = THEMES[id];
                const active = id === themeId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTheme(id);
                      setShowThemeModal(false);
                    }}
                    className={`p-3 rounded-xl border flex items-center justify-between ${
                      active ? "border-gray-900 bg-gray-50" : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-6 h-6 rounded-full border border-black/10"
                        style={{ backgroundColor: item.brand }}
                      />
                      <span className="text-sm font-medium text-gray-800">{item.name}</span>
                    </div>
                    {active && <Check className="w-4 h-4 text-gray-900" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* iPhone 添加主屏幕指引 */}
      {showIosGuide && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-5 pb-safe space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-900">添加到 iPhone 主屏幕</span>
              <button type="button" onClick={() => setShowIosGuide(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <ol className="text-sm text-gray-600 space-y-2 list-decimal list-inside">
              <li>使用 iPhone 自带的 <strong>Safari 浏览器</strong> 打开部署后的记账网址。</li>
              <li>点击底部工具栏正中间的 <strong>分享图标（方框带向上箭头）</strong>。</li>
              <li>向上滑动菜单，点击 <strong>“添加到主屏幕”</strong>。</li>
              <li>点击右上角 <strong>“添加”</strong>，桌面就会出现独立图标，全屏运行无地址栏。</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full py-2.5 rounded-xl bg-brand text-brand-text font-semibold text-sm"
            >
              知道了
            </button>
          </div>
        </div>
      )}

      {/* JSON 导入模式确认 */}
      {pendingBackup && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setPendingBackup(null)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-5 pb-safe space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-bold text-gray-900">恢复 JSON 备份</div>
            <p className="text-sm text-gray-600">
              检测到备份文件包含 <strong>{pendingBackup.transactions.length}</strong> 条账单记录，请选择导入方式：
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  importBackup(pendingBackup, "merge");
                  setPendingBackup(null);
                }}
                className="py-2.5 rounded-xl bg-brand text-brand-text font-semibold text-sm"
              >
                合并导入
              </button>
              <button
                type="button"
                onClick={() => {
                  importBackup(pendingBackup, "replace");
                  setPendingBackup(null);
                }}
                className="py-2.5 rounded-xl bg-red-50 text-red-600 font-semibold text-sm"
              >
                覆盖现有数据
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 清空数据二次确认（仅未登录本地模式可用） */}
      {confirmClear && !user && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40"
          onClick={() => setConfirmClear(false)}
        >
          <div
            className="w-full max-w-[430px] bg-white rounded-t-2xl p-5 pb-safe space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-bold text-gray-900">确认清空所有账单？</div>
            <p className="text-sm text-gray-500">
              将删除本地所有账单记录（分类设置会保留）。建议先导出 JSON 备份再操作。
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="py-2.5 rounded-xl bg-gray-100 text-gray-700 font-medium text-sm"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllTransactions();
                  setConfirmClear(false);
                }}
                className="py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 云端登录/注册弹窗 */}
      <AuthModal open={showAuthModal} onClose={() => setShowAuthModal(false)} />

      {/* 微信/支付宝账单导入弹窗 */}
      <BillImportModal open={showBillImport} onClose={() => setShowBillImport(false)} />
    </div>
  );
}

function SettingRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-3.5 flex items-center justify-between active:bg-gray-50 transition-colors text-left"
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center">
          {icon}
        </div>
        <div>
          <div className="text-sm font-medium text-gray-900">{title}</div>
          <div className="text-xs text-gray-400 mt-0.5">{subtitle}</div>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
    </button>
  );
}
