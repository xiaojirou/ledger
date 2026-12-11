/**
 * 金额与日期工具函数（金额统一以“分”计算，避免浮点误差）
 */

export function formatCents(cents: number, withThousands = true): string {
  const isNeg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  const yuanStr = withThousands ? yuan.toLocaleString("zh-CN") : String(yuan);
  const fenStr = String(fen).padStart(2, "0");
  return `${isNeg ? "-" : ""}${yuanStr}.${fenStr}`;
}

/**
 * 将金额字符串（如 "12.5"）转为整数分（1250）
 */
export function parseYuanToCents(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  const match = cleaned.match(/^([+-])?(\d+)(?:\.(\d{0,2}))?$/);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const intPart = parseInt(match[2], 10);
  const fracRaw = match[3] || "";
  const fracPart = parseInt(fracRaw.padEnd(2, "0"), 10);
  return sign * (intPart * 100 + fracPart);
}

/**
 * 判断算式是否包含待计算的运算符（+ 或 -）
 */
export function hasPendingOperator(expr: string): boolean {
  // 忽略开头的负号，检查中间是否存在 + 或 -
  return /[+-]/.test(expr.slice(1));
}

/**
 * 精确计算仅包含 + 和 - 的金额算式，返回结果（单位：分）
 */
export function evaluateExpressionToCents(expr: string): number {
  const sanitized = expr.replace(/\s+/g, "").replace(/[+-]+$/, "");
  if (!sanitized) return 0;

  // 按 +/- 拆分 token
  const tokens = sanitized.match(/[+-]?[^+-]+/g);
  if (!tokens) return 0;

  let totalCents = 0;
  for (const token of tokens) {
    totalCents += parseYuanToCents(token);
  }
  return totalCents;
}

/**
 * 格式化整数分为简洁输入字符串（用于计算器显示，如 1250 -> "12.5"，1200 -> "12"）
 */
export function centsToInputString(cents: number): string {
  if (cents <= 0) return "0";
  const yuan = Math.floor(cents / 100);
  const fen = cents % 100;
  if (fen === 0) return String(yuan);
  if (fen % 10 === 0) return `${yuan}.${fen / 10}`;
  return `${yuan}.${String(fen).padStart(2, "0")}`;
}

export function getTodayStr(): string {
  return formatDateToYYYYMMDD(new Date());
}

export function getOffsetDateStr(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatDateToYYYYMMDD(d);
}

export function formatDateToYYYYMMDD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseYYYYMMDD(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

export function formatDayHeader(dateStr: string): string {
  const d = parseYYYYMMDD(dateStr);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekday = WEEKDAYS[d.getDay()];
  const today = getTodayStr();
  const yesterday = getOffsetDateStr(-1);
  if (dateStr === today) {
    return `${month}月${day}日 今天`;
  }
  if (dateStr === yesterday) {
    return `${month}月${day}日 昨天`;
  }
  return `${month}月${day}日 ${weekday}`;
}

export function formatDateChip(dateStr: string): string {
  const today = getTodayStr();
  if (dateStr === today) return "今天";
  const yesterday = getOffsetDateStr(-1);
  if (dateStr === yesterday) return "昨天";
  const parts = dateStr.split("-");
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

/** 获取某日期所在周的周一日期（YYYY-MM-DD） */
export function getWeekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function generateId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
