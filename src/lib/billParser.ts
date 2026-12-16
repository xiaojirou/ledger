import { parseYuanToCents } from "@/lib/format";
import { Category, Transaction, TransactionType } from "@/types/ledger";

export type BillPlatform = "wechat" | "alipay" | "generic";

export interface ParsedBillItem {
  /** 预览列表唯一键 */
  tempId: string;
  /** 平台交易单号（可用于去重） */
  externalId?: string;
  platform: BillPlatform;
  occurred_on: string;
  type: TransactionType;
  amount_cents: number;
  note: string;
  /** 原始交易对方/商品/平台分类信息，便于提示 */
  rawCategory?: string;
  category_id: string;
  /** 是否疑似已存在于现有账单中 */
  isDuplicate: boolean;
  /** 状态提示标签（如“退款入账”、“全额退款”） */
  statusTag?: string;
  /** 默认是否勾选导入 */
  selected: boolean;
}

export interface BillParseResult {
  platform: BillPlatform;
  items: ParsedBillItem[];
  skippedNeutral: number;
  skippedRefundOrClosed: number;
  duplicateCount: number;
}

/**
 * 智能解码文件：优先 UTF-8，若包含非法字节则自动回退到 GB18030（完美兼容支付宝 GBK 账单）
 */
export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return utf8.replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("gb18030").decode(buffer).replace(/^\uFEFF/, "");
  }
}

/**
 * RFC4180 风格 CSV 解析器，正确处理双引号内的逗号与换行
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

/** 支出关键词 -> 目标分类名 */
const EXPENSE_RULES: Array<{ categoryName: string; keywords: string[] }> = [
  {
    categoryName: "餐饮",
    keywords: [
      "餐饮", "美食", "美团", "饿了么", "肯德基", "麦当劳", "星巴克", "瑞幸",
      "霸王茶姬", "喜茶", "蜜雪", "茶百道", "奈雪", "库迪", "古茗", "一点点",
      "海底捞", "烧烤", "火锅", "饭店", "餐厅", "食堂", "面馆", "小吃", "快餐",
      "咖啡", "奶茶", "面包", "蛋糕", "烘焙", "早餐", "午餐", "晚餐", "外卖",
      "沙县", "兰州拉面", "必胜客", "汉堡", "烤肉", "米线", "粥", "饮品", "食品",
    ],
  },
  {
    categoryName: "交通",
    keywords: [
      "交通", "出行", "地铁", "公交", "滴滴", "高德", "曹操", "t3", "打车",
      "网约车", "出租车", "12306", "铁路", "火车", "高铁", "航空", "机票",
      "加油", "中石油", "中石化", "充电桩", "停车", "高速", "etc", "哈啰",
      "青桔", "美团单车", "单车", "共享", "通卡", "羊城通", "一卡通", "乘车",
    ],
  },
  {
    categoryName: "住房",
    keywords: [
      "住房", "房租", "租金", "物业", "水费", "电费", "燃气", "煤气", "供暖",
      "水电", "贝壳", "自如", "链家", "房东", "公寓", "住宿", "酒店", "民宿",
    ],
  },
  {
    categoryName: "通讯",
    keywords: [
      "通讯", "通信", "移动", "联通", "电信", "话费", "流量", "宽带", "充值缴费",
      "手机充值", "中国广电",
    ],
  },
  {
    categoryName: "医疗",
    keywords: [
      "医疗", "医院", "药房", "药店", "诊所", "体检", "挂号", "医保", "大药房",
      "口腔", "牙科", "眼科", "门诊", "保健", "药品", "叮当快药", "阿里健康", "京东健康",
    ],
  },
  {
    categoryName: "学习",
    keywords: [
      "学习", "教育", "书店", "当当", "得到", "极客时间", "课程", "培训", "考试",
      "报名", "学费", "文具", "图书", "书籍", "知乎", "多邻国", "知识付费", "网课",
    ],
  },
  {
    categoryName: "娱乐",
    keywords: [
      "娱乐", "文娱", "电影", "猫眼", "淘票票", "大麦", "影城", "影院", "网易云",
      "qq音乐", "酷狗", "b站", "哔哩哔哩", "爱奇艺", "腾讯视频", "优酷", "芒果",
      "steam", "游戏", "腾讯充值", "网易游戏", "米哈游", "ktv", "剧本杀", "网吧",
      "演出", "门票", "旅游", "景点", "健身", "台球", "麻将", "会员",
    ],
  },
  {
    categoryName: "购物",
    keywords: [
      "购物", "日用", "百货", "服饰", "淘宝", "天猫", "京东", "拼多多", "抖音",
      "唯品会", "得物", "闲鱼", "小红书", "盒马", "山姆", "沃尔玛", "永辉",
      "大润发", "物美", "屈臣氏", "名创优品", "优衣库", "超市", "便利店", "全家",
      "罗森", "7-11", "711", "美宜佳", "商城", "旗舰店", "专卖店", "数码", "苹果",
      "apple", "小米", "华为", "快递", "顺丰", "菜鸟",
    ],
  },
];

/** 收入关键词 -> 目标分类名 */
const INCOME_RULES: Array<{ categoryName: string; keywords: string[] }> = [
  {
    categoryName: "工资",
    keywords: ["工资", "薪资", "发薪", "奖金", "年终奖", "绩效", "报销", "代发", "补贴"],
  },
  {
    categoryName: "理财",
    keywords: ["理财", "基金", "收益", "分红", "利息", "股息", "余额宝", "零钱通", "股票", "债券"],
  },
];

function matchCategoryId(
  type: TransactionType,
  textToMatch: string,
  categories: Category[]
): string {
  const candidates = categories.filter((c) => c.type === type && !c.hidden);
  const fallback =
    candidates.find((c) => c.name === "其他") ||
    candidates[candidates.length - 1] ||
    categories.find((c) => c.type === type);

  const lower = textToMatch.toLowerCase();

  // 1. 优先直接命中用户已有分类名（兼容自定义分类）
  for (const cat of candidates) {
    if (cat.name !== "其他" && lower.includes(cat.name.toLowerCase())) {
      return cat.id;
    }
  }

  // 2. 命中内置关键词规则
  const rules = type === "expense" ? EXPENSE_RULES : INCOME_RULES;
  for (const rule of rules) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const target = candidates.find((c) => c.name === rule.categoryName);
      if (target) return target.id;
    }
  }

  return fallback?.id || "";
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  // 标准 YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const ymd = trimmed.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  // 兼容 Excel 美式短日期 M/D/YY 或 M/D/YYYY
  const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (mdy) {
    const year = mdy[3].length === 2 ? `20${mdy[3]}` : mdy[3];
    return `${year}-${mdy[1].padStart(2, "0")}-${mdy[2].padStart(2, "0")}`;
  }
  return null;
}

function cleanAmountToCents(raw: string): number {
  const cleaned = raw.replace(/[¥￥,\s]/g, "");
  return Math.abs(parseYuanToCents(cleaned));
}

function buildFingerprint(
  occurred_on: string,
  type: TransactionType,
  amount_cents: number,
  note: string
): string {
  return `${occurred_on}|${type}|${amount_cents}|${note.trim().toLowerCase()}`;
}

function isIgnoredStatus(status: string): boolean {
  if (!status) return false;
  // 只过滤真正未发生资金流动的关闭/失败订单；所有退款记录均保留，确保收支冲平
  const ignoreKeywords = ["交易关闭", "已关闭", "已撤销", "失败"];
  return ignoreKeywords.some((kw) => status.includes(kw));
}

function buildCleanNote(counterparty: string, product: string, remark: string): string {
  const parts = [counterparty, product, remark]
    .map((s) => (s || "").trim())
    .filter((s) => s && s !== "/" && s !== "无" && s !== "-");

  const unique: string[] = [];
  for (const p of parts) {
    if (!unique.some((u) => u.includes(p) || p.includes(u))) {
      unique.push(p);
    } else if (unique.length > 0) {
      // 如果新片段更长且包含旧片段，替换之
      const idx = unique.findIndex((u) => p.includes(u) && p.length > u.length);
      if (idx >= 0) unique[idx] = p;
    }
  }

  return unique.join(" · ").slice(0, 50);
}

/**
 * 从 Excel (.xlsx/.xls) 二进制读取首个工作表并转为二维字符串数组（按需动态加载 xlsx，不占首屏体积）
 */
export async function parseExcelRows(
  buffer: ArrayBuffer,
  xlsxLib?: typeof import("xlsx")
): Promise<string[][]> {
  const XLSX = xlsxLib ?? (await import("xlsx"));
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  return rawRows.map((r) =>
    Array.isArray(r) ? r.map((cell) => String(cell ?? "").trim()) : []
  );
}

/**
 * 统一入口：自动兼容微信 (.xlsx/.xls/.csv) 与支付宝 (.csv) 账单文件
 */
export async function parseBillFile(
  file: File,
  categories: Category[],
  existingTransactions: Transaction[]
): Promise<BillParseResult> {
  const buffer = await file.arrayBuffer();
  const lowerName = file.name.toLowerCase();
  const isExcel = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls");

  const rows = isExcel
    ? await parseExcelRows(buffer)
    : parseCsvRows(decodeCsvBuffer(buffer));
  return parseBillRows(rows, categories, existingTransactions);
}

/**
 * 解析微信 / 支付宝 / 通用 CSV 账单（保留兼容）
 */
export function parseBillCsv(
  buffer: ArrayBuffer,
  categories: Category[],
  existingTransactions: Transaction[]
): BillParseResult {
  const text = decodeCsvBuffer(buffer);
  const rows = parseCsvRows(text);
  return parseBillRows(rows, categories, existingTransactions);
}

export function parseBillRows(
  rows: string[][],
  categories: Category[],
  existingTransactions: Transaction[]
): BillParseResult {

  // 检测表头行与平台
  let headerIdx = -1;
  let platform: BillPlatform = "generic";

  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const joined = rows[i].join(",");
    if (joined.includes("交易时间") && joined.includes("收/支")) {
      headerIdx = i;
      if (joined.includes("交易单号") || joined.includes("支付方式")) {
        platform = "wechat";
      } else if (joined.includes("交易分类") || joined.includes("商品说明") || joined.includes("交易订单号")) {
        platform = "alipay";
      }
      break;
    }
    // 兼容本软件导出的 CSV 格式：日期,类型,分类,金额(元),备注
    if (joined.includes("日期") && joined.includes("金额(元)") && joined.includes("分类")) {
      headerIdx = i;
      platform = "generic";
      break;
    }
  }

  if (headerIdx < 0) {
    throw new Error("未识别到有效的微信或支付宝账单表头，请确认上传的是官方导出的 .xlsx 或 .csv 文件");
  }

  const header = rows[headerIdx].map((h) => h.replace(/^\uFEFF/, "").trim());
  const colIndex = (candidates: string[]): number => {
    for (const name of candidates) {
      const idx = header.findIndex((h) => h === name || h.includes(name));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idxTime = colIndex(["交易时间", "日期"]);
  const idxDir = colIndex(["收/支", "类型"]);
  const idxAmount = colIndex(["金额(元)", "金额"]);
  const idxCounterparty = colIndex(["交易对方"]);
  const idxProduct = colIndex(["商品说明", "商品"]);
  const idxRawCat = colIndex(["交易分类", "交易类型", "分类"]);
  const idxStatus = colIndex(["当前状态", "交易状态"]);
  const idxOrderId = colIndex(["交易单号", "交易订单号"]);
  const idxRemark = colIndex(["备注"]);

  // 构建已有账单指纹集合用于去重
  const existingFingerprints = new Set<string>(
    existingTransactions.map((tx) =>
      buildFingerprint(tx.occurred_on, tx.type, tx.amount_cents, tx.note)
    )
  );
  const existingIds = new Set<string>(existingTransactions.map((tx) => tx.id));

  const items: ParsedBillItem[] = [];
  const seenExternalIds = new Map<string, number>();
  let skippedNeutral = 0;
  let skippedRefundOrClosed = 0;
  let duplicateCount = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 3) continue;

    const rawTime = idxTime >= 0 ? row[idxTime] || "" : "";
    const occurredOn = normalizeDate(rawTime);
    if (!occurredOn) continue;

    const rawDir = idxDir >= 0 ? row[idxDir] || "" : "";
    const rawCat = idxRawCat >= 0 ? row[idxRawCat] || "" : "";
    const rawStatus = idxStatus >= 0 ? row[idxStatus] || "" : "";

    if (isIgnoredStatus(rawStatus)) {
      skippedRefundOrClosed++;
      continue;
    }

    let txType: TransactionType | null = null;
    let statusTag: string | undefined;

    if (rawDir.includes("支出")) {
      txType = "expense";
      if (rawStatus.includes("全额退款")) statusTag = "全额退款";
      else if (rawStatus.includes("退款")) statusTag = "含退款";
    } else if (rawDir.includes("收入")) {
      txType = "income";
      if (rawCat.includes("退款") || rawStatus.includes("退款")) {
        statusTag = "退款入账";
      }
    } else if (
      rawCat.includes("退款") ||
      rawStatus.includes("退款成功") ||
      rawStatus.includes("已退回")
    ) {
      // 微信/支付宝部分退款单在“收/支”列可能标为“/”或“不计收支”，自动识别为退款收入以冲平支出
      txType = "income";
      statusTag = "退款入账";
    } else {
      skippedNeutral++;
      continue;
    }

    const rawAmount = idxAmount >= 0 ? row[idxAmount] || "" : "";
    const amountCents = cleanAmountToCents(rawAmount);
    if (amountCents <= 0) continue;

    const counterparty = idxCounterparty >= 0 ? row[idxCounterparty] || "" : "";
    const product = idxProduct >= 0 ? row[idxProduct] || "" : "";
    const remark = idxRemark >= 0 ? row[idxRemark] || "" : "";
    const orderId = idxOrderId >= 0 ? (row[idxOrderId] || "").replace(/\t/g, "").trim() : "";

    const note = buildCleanNote(counterparty, product, remark);
    const matchText = `${rawCat} ${counterparty} ${product} ${remark}`;
    const categoryId = matchCategoryId(txType, matchText, categories);

    // 同一文件内若出现相同交易单号（如拆单/退款同单号），追加序号后缀避免互相覆盖与 React key 冲突
    let deterministicId: string | undefined;
    if (orderId) {
      const baseId = `imp-${platform}-${orderId}`;
      const seenCount = seenExternalIds.get(baseId) || 0;
      seenExternalIds.set(baseId, seenCount + 1);
      deterministicId = seenCount === 0 ? baseId : `${baseId}-${seenCount + 1}`;
    }

    const fp = buildFingerprint(occurredOn, txType, amountCents, note);
    const isDuplicate =
      (deterministicId ? existingIds.has(deterministicId) : false) ||
      existingFingerprints.has(fp);

    if (isDuplicate) duplicateCount++;

    items.push({
      tempId: `${deterministicId || "imp-row"}-${i}`,
      externalId: deterministicId,
      platform,
      occurred_on: occurredOn,
      type: txType,
      amount_cents: amountCents,
      note,
      rawCategory: rawCat || undefined,
      category_id: categoryId,
      isDuplicate,
      statusTag,
      selected: !isDuplicate,
    });
  }

  return {
    platform,
    items,
    skippedNeutral,
    skippedRefundOrClosed,
    duplicateCount,
  };
}
