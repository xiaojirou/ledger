"use client";

import { useEffect } from "react";

const CHUNK_RELOAD_KEY = "jr_ledger_chunk_reloaded_at";

function triggerSafeReloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
    // 10 秒内最多自动刷新一次，彻底防止异常死循环
    if (Date.now() - last < 10000) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    window.location.reload();
  } catch {
    window.location.reload();
  }
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 兜底：若部署新版本后旧页面请求已失效的懒加载 chunk 报 ChunkLoadError，自动平滑刷新获取新版
    const handleError = (event: ErrorEvent) => {
      const msg = String(event.message || event.error?.message || "");
      if (msg.includes("ChunkLoadError") || msg.includes("Loading chunk")) {
        triggerSafeReloadOnce();
      }
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      const msg = String(event.reason?.message || event.reason || "");
      if (msg.includes("ChunkLoadError") || msg.includes("Loading chunk")) {
        triggerSafeReloadOnce();
      }
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      const register = () => {
        navigator.serviceWorker.register("/sw.js").catch((err) => {
          console.warn("SW register failed:", err);
        });
      };

      if (document.readyState === "complete") {
        register();
      } else {
        window.addEventListener("load", register, { once: true });
      }
    }

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  return null;
}
