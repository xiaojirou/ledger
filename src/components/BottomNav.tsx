"use client";

import React from "react";
import { BarChart3, Compass, ListOrdered, Plus, User } from "lucide-react";

export type MainTab = "details" | "charts" | "discover" | "settings";

interface BottomNavProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  onOpenAdd: () => void;
}

export function BottomNav({
  activeTab,
  onTabChange,
  onOpenAdd,
}: BottomNavProps) {
  return (
    <nav className="shrink-0 bg-white border-t border-gray-100 pb-safe z-20">
      <div className="h-14 grid grid-cols-5 items-center px-1 relative">
        <button
          type="button"
          onClick={() => onTabChange("details")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            activeTab === "details" ? "text-gray-900 font-semibold" : "text-gray-400"
          }`}
        >
          <ListOrdered className="w-5 h-5" strokeWidth={activeTab === "details" ? 2.4 : 1.8} />
          <span className="text-[11px]">明细</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("charts")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            activeTab === "charts" ? "text-gray-900 font-semibold" : "text-gray-400"
          }`}
        >
          <BarChart3 className="w-5 h-5" strokeWidth={activeTab === "charts" ? 2.4 : 1.8} />
          <span className="text-[11px]">图表</span>
        </button>

        {/* 居中对称“记一笔”按钮 */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="记一笔"
            className="-mt-6 w-14 h-14 rounded-full bg-brand text-brand-text shadow-lg shadow-black/10 ring-4 ring-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <Plus className="w-7 h-7" strokeWidth={2.6} />
          </button>
          <span className="text-[11px] text-gray-600 mt-0.5 font-medium">记账</span>
        </div>

        <button
          type="button"
          onClick={() => onTabChange("discover")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            activeTab === "discover" ? "text-gray-900 font-semibold" : "text-gray-400"
          }`}
        >
          <Compass className="w-5 h-5" strokeWidth={activeTab === "discover" ? 2.4 : 1.8} />
          <span className="text-[11px]">发现</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("settings")}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
            activeTab === "settings" ? "text-gray-900 font-semibold" : "text-gray-400"
          }`}
        >
          <User className="w-5 h-5" strokeWidth={activeTab === "settings" ? 2.4 : 1.8} />
          <span className="text-[11px]">我的</span>
        </button>
      </div>
    </nav>
  );
}
