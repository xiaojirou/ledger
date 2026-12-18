import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  centsToInputString,
  evaluateExpressionToCents,
  formatCents,
  formatDateChip,
  formatDateToYYYYMMDD,
  formatDayHeader,
  getOffsetDateStr,
  getTodayStr,
  getWeekStart,
  hasPendingOperator,
  parseYuanToCents,
} from "../src/lib/format";
import {
  decodeCsvBuffer,
  parseBillCsv,
  parseBillRows,
  parseCsvRows,
  parseExcelRows,
} from "../src/lib/billParser";
import { DEFAULT_CATEGORIES, getDefaultNoteForCategory } from "../src/lib/constants";
import {
  buildCsvContent,
  buildJsonBackup,
  LocalLedgerRepository,
} from "../src/lib/repository";
import { Category, Transaction } from "../src/types/ledger";

// ============================================================================
// Suite 1: 金额精确计算与计算器表达式测试（format.ts）
// ============================================================================
test("format.ts: parseYuanToCents handles positive, negative, decimals, and edge inputs", () => {
  assert.equal(parseYuanToCents("0"), 0);
  assert.equal(parseYuanToCents("10"), 1000);
  assert.equal(parseYuanToCents("+5"), 500);
  assert.equal(parseYuanToCents("+12.5"), 1250);
  assert.equal(parseYuanToCents("-3.25"), -325);
  assert.equal(parseYuanToCents("0.01"), 1);
  assert.equal(parseYuanToCents("0.1"), 10);
  assert.equal(parseYuanToCents("999999.99"), 99999999);
  assert.equal(parseYuanToCents(""), 0);
  assert.equal(parseYuanToCents("abc"), 0);
  assert.equal(parseYuanToCents("12.345"), 0); // 超出两位小数视为无效
});

test("format.ts: evaluateExpressionToCents supports addition, subtraction, chaining, and precision", () => {
  assert.equal(evaluateExpressionToCents("10+5"), 1500);
  assert.equal(evaluateExpressionToCents("12.5+8+3.25"), 2375);
  assert.equal(evaluateExpressionToCents("0.1+0.2"), 30); // 无浮点误差
  assert.equal(evaluateExpressionToCents("100+25.5-5.5"), 12000);
  assert.equal(evaluateExpressionToCents("20.5-3.25+1.75"), 1900);
  assert.equal(evaluateExpressionToCents("100+"), 10000); // 末尾悬空运算符
  assert.equal(evaluateExpressionToCents("50-"), 5000);
  assert.equal(evaluateExpressionToCents("5-10"), -500);
  assert.equal(evaluateExpressionToCents(""), 0);
});

test("format.ts: formatting helpers & operator detection", () => {
  assert.equal(formatCents(0), "0.00");
  assert.equal(formatCents(123456), "1,234.56");
  assert.equal(formatCents(123456, false), "1234.56");
  assert.equal(formatCents(-505), "-5.05");
  assert.equal(centsToInputString(0), "0");
  assert.equal(centsToInputString(-100), "0");
  assert.equal(centsToInputString(1500), "15");
  assert.equal(centsToInputString(1250), "12.5");
  assert.equal(centsToInputString(1205), "12.05");
  assert.equal(hasPendingOperator("10+5"), true);
  assert.equal(hasPendingOperator("10-5"), true);
  assert.equal(hasPendingOperator("10+"), true);
  assert.equal(hasPendingOperator("10"), false);
  assert.equal(hasPendingOperator("-10"), false);
});

test("format.ts: date helpers (today, yesterday, weekday, weekStart)", () => {
  const today = getTodayStr();
  const yesterday = getOffsetDateStr(-1);
  assert.equal(formatDateChip(today), "今天");
  assert.equal(formatDateChip(yesterday), "昨天");
  assert.equal(formatDateChip("2026-03-05"), "3/5");
  assert.ok(formatDayHeader(today).endsWith("今天"));
  assert.ok(formatDayHeader(yesterday).endsWith("昨天"));

  // 2026-12-16 is Wednesday -> Monday should be 2026-12-14
  const mon = getWeekStart(new Date(2026, 11, 16));
  assert.equal(formatDateToYYYYMMDD(mon), "2026-12-14");
  // 2026-12-20 is Sunday -> Monday should still be 2026-12-14
  const sunMon = getWeekStart(new Date(2026, 11, 20));
  assert.equal(formatDateToYYYYMMDD(sunMon), "2026-12-14");
});

// ============================================================================
// Suite 2: 微信 .xlsx / 支付宝 .csv / 退款平账 / 智能分类 / 去重测试
// ============================================================================
test("billParser.ts: parses real WeChat .xlsx binary, keeps refunds, filters closed/neutral, deduplicates", async () => {
  const wechatAoA = [
    ["微信支付账单明细"],
    ["起始时间：[2026-12-01 00:00:00] 终止时间：[2026-12-16 23:59:59]"],
    ["----------------------微信支付账单明细列表--------------------"],
    [
      "交易时间",
      "交易类型",
      "交易对方",
      "商品",
      "收/支",
      "金额(元)",
      "支付方式",
      "当前状态",
      "交易单号",
      "商户单号",
      "备注",
    ],
    ["2026-12-11 12:30:00", "商户消费", "瑞幸咖啡", "生椰拿铁", "支出", "¥18.50", "零钱", "支付成功", "WX001", "M001", "/"],
    ["2026-12-11 13:00:00", "转账", "张三", "转账", "支出", "¥1000.00", "零钱", "对方已退还", "WX002", "M002", "/"],
    ["2026-12-11 13:05:00", "转账-退款", "张三", "转账退还", "收入", "¥1000.00", "零钱", "已全额退款", "WX003", "M003", "/"],
    ["2026-12-11 14:00:00", "商户消费-退款", "美团外卖", "部分退款", "/", "¥15.00", "零钱", "退款成功", "WX004", "M004", "/"],
    ["2026-12-11 15:00:00", "零钱提现", "招商银行", "/", "/", "¥500.00", "零钱", "已到账", "WX005", "M005", "/"],
    ["2026-12-11 16:00:00", "商户消费", "京东商城", "未付款", "支出", "¥299.00", "零钱", "交易关闭", "WX006", "M006", "/"],
    ["2026-12-11 17:00:00", "商户消费", "中国移动", "话费充值", "支出", "¥50.00", "零钱", "支付成功", "WX007", "M007", "/"],
    ["2026-12-11 18:00:00", "商户消费", "北京地铁亿通行", "乘车", "支出", "¥4.00", "零钱", "支付成功", "WX008", "M008", "/"],
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wechatAoA), "微信账单");
  const arrayBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

  const rows = await parseExcelRows(arrayBuf, XLSX);
  const existing: Transaction[] = [
    {
      id: "imp-wechat-WX001",
      category_id: "cat-exp-food",
      type: "expense",
      amount_cents: 1850,
      note: "瑞幸咖啡 · 生椰拿铁",
      occurred_on: "2026-12-11",
      created_at: "",
      updated_at: "",
    },
  ];

  const res = parseBillRows(rows, DEFAULT_CATEGORIES, existing);
  assert.equal(res.platform, "wechat");
  assert.equal(res.items.length, 6);
  assert.equal(res.skippedNeutral, 1);
  assert.equal(res.skippedRefundOrClosed, 1);
  assert.equal(res.duplicateCount, 1);

  const byId = new Map(res.items.map((it) => [it.externalId, it]));
  assert.equal(byId.get("imp-wechat-WX001")?.isDuplicate, true);
  assert.equal(byId.get("imp-wechat-WX001")?.selected, false);
  assert.equal(byId.get("imp-wechat-WX001")?.category_id, "cat-exp-food");
  // 退款成对保留校验
  assert.equal(byId.get("imp-wechat-WX002")?.type, "expense");
  assert.equal(byId.get("imp-wechat-WX002")?.amount_cents, 100000);
  assert.equal(byId.get("imp-wechat-WX003")?.type, "income");
  assert.equal(byId.get("imp-wechat-WX003")?.amount_cents, 100000);
  assert.equal(byId.get("imp-wechat-WX003")?.statusTag, "退款入账");
  assert.equal(byId.get("imp-wechat-WX004")?.type, "income");
  assert.equal(byId.get("imp-wechat-WX004")?.amount_cents, 1500);
  assert.equal(byId.get("imp-wechat-WX004")?.statusTag, "退款入账");
  // 智能分类校验
  assert.equal(byId.get("imp-wechat-WX007")?.category_id, "cat-exp-telecom");
  assert.equal(byId.get("imp-wechat-WX008")?.category_id, "cat-exp-transport");
});

test("billParser.ts: parses Alipay CSV with quoted commas, neutral filtering, and custom categories", () => {
  const alipayCsv = [
    "支付宝交易记录明细查询",
    "---------------------------------",
    "交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号,商家订单号,备注",
    '2026-12-10 09:15:00,交通出行,北京地铁亿通行,ytx@alipay,"地铁, 早高峰",支出,5.00,余额宝,交易成功,ALI001,M1,',
    "2026-12-10 10:00:00,投资理财,余额宝,yeb@alipay,余额宝收益发放,收入,12.34,余额宝,交易成功,ALI002,M2,",
    "2026-12-10 11:00:00,转账,自己,self@alipay,余额宝转入,不计收支,1000.00,银行卡,交易成功,ALI003,M3,",
    "2026-12-10 12:00:00,日用百货,宠物之家,pet@alipay,猫粮一袋,支出,88.00,花呗,交易成功,ALI004,M4,",
  ].join("\r\n");

  const customCats: Category[] = [
    ...DEFAULT_CATEGORIES,
    {
      id: "cat-exp-pet",
      name: "宠物",
      type: "expense",
      icon: "Cat",
      sort_order: 10,
      is_default: false,
      created_at: "",
    },
  ];

  const buf = new TextEncoder().encode(alipayCsv).buffer;
  const res = parseBillCsv(buf, customCats, []);
  assert.equal(res.platform, "alipay");
  assert.equal(res.items.length, 3);
  assert.equal(res.skippedNeutral, 1);

  assert.equal(res.items[0].category_id, "cat-exp-transport");
  assert.equal(res.items[0].amount_cents, 500);
  assert.ok(res.items[0].note.includes("地铁, 早高峰"));
  assert.equal(res.items[1].type, "income");
  assert.equal(res.items[1].category_id, "cat-inc-finance");
  assert.equal(res.items[2].category_id, "cat-exp-pet"); // 命中用户自定义分类
});

test("billParser.ts: decodeCsvBuffer falls back to gb18030 on non-UTF8 bytes", () => {
  // GBK bytes for "餐饮" (B2 CD D2 FB)
  const gbkBytes = new Uint8Array([0xb2, 0xcd, 0xd2, 0xfb]);
  const decoded = decodeCsvBuffer(gbkBytes.buffer);
  assert.equal(decoded, "餐饮");
});

test("billParser.ts: parseCsvRows handles escaped quotes and throws on invalid header", () => {
  const rows = parseCsvRows('a,"b, ""quoted""",c\n1,2,3');
  assert.deepEqual(rows, [
    ["a", 'b, "quoted"', "c"],
    ["1", "2", "3"],
  ]);

  assert.throws(
    () => parseBillRows([["foo", "bar"], ["1", "2"]], DEFAULT_CATEGORIES, []),
    /未识别到有效/
  );
});

test("billParser.ts: handles duplicate order IDs within the same bill file without key collision", () => {
  const rows = [
    ["交易时间", "交易类型", "交易对方", "商品", "收/支", "金额(元)", "支付方式", "当前状态", "交易单号", "备注"],
    ["2026-12-12 10:00:00", "商户消费", "某商城", "拆单1", "支出", "¥50.00", "零钱", "支付成功", "SAME_ORDER_001", "/"],
    ["2026-12-12 10:00:01", "商户消费", "某商城", "拆单2", "支出", "¥30.00", "零钱", "支付成功", "SAME_ORDER_001", "/"],
  ];
  const res = parseBillRows(rows, DEFAULT_CATEGORIES, []);
  assert.equal(res.items.length, 2);
  assert.notEqual(res.items[0].tempId, res.items[1].tempId, "tempId must be unique for React keys");
  assert.notEqual(res.items[0].externalId, res.items[1].externalId, "externalId must not collide inside same batch");
  assert.equal(res.items[0].externalId, "imp-wechat-SAME_ORDER_001");
  assert.equal(res.items[1].externalId, "imp-wechat-SAME_ORDER_001-2");
});

test("constants.ts: returns default notes for 交通 (地铁) and 住房 (房租) only", () => {
  assert.equal(getDefaultNoteForCategory({ id: "cat-exp-transport", name: "交通" }), "地铁");
  assert.equal(getDefaultNoteForCategory({ id: "cat-exp-housing", name: "住房" }), "房租");
  assert.equal(getDefaultNoteForCategory({ id: "cat-exp-food", name: "餐饮" }), "");
  assert.equal(getDefaultNoteForCategory(undefined), "");
});

// ============================================================================
// Suite 3: 本地存储 5MB QuotaExceededError 容错 & CSV/JSON 导出测试
// ============================================================================
test("repository.ts: handles QuotaExceededError gracefully without crashing", () => {
  const store = new Map<string, string>();
  let failOnce = true;

  // 模拟浏览器 window.localStorage
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (failOnce && v.length > 50000) {
          failOnce = false;
          const err = new Error("QuotaExceededError");
          err.name = "QuotaExceededError";
          throw err;
        }
        store.set(k, v);
      },
      removeItem: (k: string) => store.delete(k),
    },
  };

  const repo = new LocalLedgerRepository();
  const largeTxs: Transaction[] = Array.from({ length: 650 }, (_, idx) => ({
    id: `tx-${idx}`,
    category_id: "cat-exp-food",
    type: "expense",
    amount_cents: 1000 + idx,
    note: `大批量测试备注_${idx}`,
    occurred_on: `2026-12-${String((idx % 28) + 1).padStart(2, "0")}`,
    created_at: "2026-12-16T00:00:00.000Z",
    updated_at: "2026-12-16T00:00:00.000Z",
  }));

  // 不应抛异常，且应自动降级缓存最近 500 条
  assert.doesNotThrow(() => repo.saveTransactions(largeTxs));
  const saved = repo.getTransactions();
  assert.equal(saved.length, 500);

  // 测试预算读写
  repo.saveMonthlyBudget(500000);
  assert.equal(repo.getMonthlyBudget(), 500000);
  repo.saveMonthlyBudget(-100);
  assert.equal(repo.getMonthlyBudget(), 0);
});

test("repository.ts: CSV export includes UTF-8 BOM & escapes quotes; JSON backup is valid", () => {
  const txs: Transaction[] = [
    {
      id: "t1",
      category_id: "cat-exp-food",
      type: "expense",
      amount_cents: 2550,
      note: '测试"引号"备注',
      occurred_on: "2026-12-16",
      created_at: "2026-12-16T00:00:00.000Z",
      updated_at: "2026-12-16T00:00:00.000Z",
    },
  ];
  const csv = buildCsvContent(txs, DEFAULT_CATEGORIES);
  assert.ok(csv.startsWith("\uFEFF"), "CSV should start with UTF-8 BOM");
  assert.ok(csv.includes('2026-12-16,支出,餐饮,25.50,"测试""引号""备注"'));

  const json = JSON.parse(buildJsonBackup(DEFAULT_CATEGORIES, txs));
  assert.equal(json.version, 1);
  assert.equal(json.categories.length, 12);
  assert.equal(json.transactions.length, 1);
});
