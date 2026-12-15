"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { BottomNav, MainTab } from "@/components/BottomNav";
import { LedgerDetailView } from "@/components/LedgerDetailView";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { useLedger } from "@/context/LedgerContext";
import { Transaction } from "@/types/ledger";

function TabLoadingFallback() {
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
      <div className="bg-brand pt-safe h-14 shrink-0" />
      <div className="flex-1 flex items-center justify-center text-xs text-gray-400">
        页面加载中...
      </div>
    </div>
  );
}

// 懒加载次级 Tab，把 Recharts / 账单导入等重依赖彻底移出首屏主包
const ChartsView = dynamic(
  () => import("@/components/ChartsView").then((m) => m.ChartsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const DiscoverView = dynamic(
  () => import("@/components/DiscoverView").then((m) => m.DiscoverView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const SettingsView = dynamic(
  () => import("@/components/SettingsView").then((m) => m.SettingsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);

export default function HomePage() {
  const { ready, toast } = useLedger();

  const [activeTab, setActiveTab] = useState<MainTab>("details");
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [categoryModalTrigger, setCategoryModalTrigger] = useState(0);

  const handleOpenAdd = () => {
    setEditingTx(null);
    setAddSheetOpen(true);
  };

  const handleEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setAddSheetOpen(true);
  };

  const handleOpenCategoryManager = () => {
    setActiveTab("settings");
    setCategoryModalTrigger((c) => c + 1);
  };

  return (
    <div className="fixed inset-0 w-full flex justify-center bg-brand sm:bg-gray-200/80 sm:py-4">
      {/* 移动端主体容器：手机上全屏，电脑端居中呈现 430px iPhone 比例 */}
      <div className="w-full max-w-[430px] h-full bg-gray-50 flex flex-col relative overflow-hidden sm:rounded-[32px] sm:shadow-2xl sm:border sm:border-gray-300/70">
        {!ready ? (
          /* 与真实首页一致的启动骨架屏，彻底消除首屏白屏感 */
          <div className="flex-1 flex flex-col min-h-0 bg-gray-50">
            <header className="bg-brand text-brand-text pt-safe shrink-0 shadow-sm">
              <div className="px-4 pt-3 pb-4">
                <div className="h-5 w-20 rounded bg-black/10 mb-4" />
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4 h-10 rounded bg-black/10" />
                  <div className="col-span-4 h-10 rounded bg-black/10" />
                  <div className="col-span-4 h-10 rounded bg-black/10" />
                </div>
              </div>
            </header>
            <div className="flex-1 p-3 space-y-3">
              <div className="h-28 rounded-2xl bg-white shadow-sm border border-gray-100 animate-pulse" />
              <div className="h-24 rounded-2xl bg-white shadow-sm border border-gray-100 animate-pulse" />
            </div>
            <BottomNav
              activeTab="details"
              onTabChange={() => {}}
              onOpenAdd={() => {}}
            />
          </div>
        ) : (
          <>
            {activeTab === "details" && (
              <LedgerDetailView
                onEditTransaction={handleEditTx}
                onQuickAdd={handleOpenAdd}
              />
            )}
            {activeTab === "charts" && (
              <ChartsView onEditTransaction={handleEditTx} />
            )}
            {activeTab === "discover" && (
              <DiscoverView onEditTransaction={handleEditTx} />
            )}
            {activeTab === "settings" && (
              <SettingsView openCategoryModalTrigger={categoryModalTrigger} />
            )}

            <BottomNav
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onOpenAdd={handleOpenAdd}
            />
          </>
        )}

        {/* 记一笔 / 编辑抽屉 */}
        <QuickAddSheet
          open={addSheetOpen}
          editingTx={editingTx}
          onClose={() => {
            setAddSheetOpen(false);
            setEditingTx(null);
          }}
          onOpenCategoryManager={handleOpenCategoryManager}
        />

        {/* 顶部轻提示 Toast（避开灵动岛安全区） */}
        {toast && (
          <div className="fixed top-[calc(env(safe-area-inset-top,0px)+3.5rem)] left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-gray-900/90 text-white text-xs font-medium shadow-lg pointer-events-none">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
