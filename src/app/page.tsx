"use client";

import React, { useState } from "react";
import { BottomNav, MainTab } from "@/components/BottomNav";
import { ChartsView } from "@/components/ChartsView";
import { DiscoverView } from "@/components/DiscoverView";
import { LedgerDetailView } from "@/components/LedgerDetailView";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { SettingsView } from "@/components/SettingsView";
import { useLedger } from "@/context/LedgerContext";
import { Transaction } from "@/types/ledger";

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
          <div className="flex-1 flex items-center justify-center text-sm text-gray-400">
            加载中...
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
