"use client";

import React, { useState } from "react";
import { Cloud, Loader2, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { signIn, signUp } = useLedger();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("请输入邮箱和密码");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("密码至少需要 6 位");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const res = await signIn(email, password);
        if (res.error) {
          setErrorMsg(res.error);
        } else {
          setEmail("");
          setPassword("");
          onClose();
        }
      } else {
        const res = await signUp(email, password);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.needsEmailConfirm) {
          setInfoMsg("注册成功！请前往邮箱点击验证链接后再回来登录。");
          setMode("login");
        } else {
          setEmail("");
          setPassword("");
          onClose();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] bg-white rounded-t-2xl sm:rounded-2xl p-5 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-brand text-brand-text flex items-center justify-center">
              <Cloud className="w-4 h-4" />
            </div>
            <span className="font-bold text-gray-900">
              {mode === "login" ? "登录云端同步" : "注册云端账号"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 active:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 bg-gray-100 p-0.5 rounded-xl text-xs font-medium mb-4">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg transition-colors ${
              mode === "login" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
            }`}
          >
            账号登录
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg transition-colors ${
              mode === "register" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
            }`}
          >
            注册新账号
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">邮箱</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-gray-400 select-text"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">密码（至少 6 位）</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-gray-400 select-text"
            />
          </div>

          {errorMsg && (
            <div className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-brand text-brand-text font-semibold text-sm flex items-center justify-center gap-2 active:brightness-95 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "login" ? "登录并同步" : "创建账号"}
          </button>
        </form>
      </div>
    </div>
  );
}
