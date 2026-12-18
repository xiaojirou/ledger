import { Category, ThemeConfig, ThemeId } from "@/types/ledger";

const INITIAL_TIMESTAMP = "2026-01-01T00:00:00.000Z";

export const DEFAULT_CATEGORIES: Category[] = [
  // 支出分类（9个）
  {
    id: "cat-exp-food",
    name: "餐饮",
    type: "expense",
    icon: "Utensils",
    sort_order: 1,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-shopping",
    name: "购物",
    type: "expense",
    icon: "ShoppingBag",
    sort_order: 2,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-transport",
    name: "交通",
    type: "expense",
    icon: "Bus",
    sort_order: 3,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-entertainment",
    name: "娱乐",
    type: "expense",
    icon: "Gamepad2",
    sort_order: 4,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-housing",
    name: "住房",
    type: "expense",
    icon: "Building2",
    sort_order: 5,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-telecom",
    name: "通讯",
    type: "expense",
    icon: "Smartphone",
    sort_order: 6,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-medical",
    name: "医疗",
    type: "expense",
    icon: "HeartPulse",
    sort_order: 7,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-study",
    name: "学习",
    type: "expense",
    icon: "BookOpen",
    sort_order: 8,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-exp-other",
    name: "其他",
    type: "expense",
    icon: "MoreHorizontal",
    sort_order: 9,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },

  // 收入分类（3个）
  {
    id: "cat-inc-salary",
    name: "工资",
    type: "income",
    icon: "Briefcase",
    sort_order: 1,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-inc-finance",
    name: "理财",
    type: "income",
    icon: "TrendingUp",
    sort_order: 2,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
  {
    id: "cat-inc-other",
    name: "其他",
    type: "income",
    icon: "Wallet",
    sort_order: 3,
    is_default: true,
    created_at: INITIAL_TIMESTAMP,
  },
];

export const DEFAULT_CATEGORY_NOTES: Record<string, string> = {
  "cat-exp-transport": "地铁",
  "cat-exp-housing": "房租",
  交通: "地铁",
  住房: "房租",
};

export function getDefaultNoteForCategory(category?: {
  id: string;
  name: string;
}): string {
  if (!category) return "";
  return (
    DEFAULT_CATEGORY_NOTES[category.id] ||
    DEFAULT_CATEGORY_NOTES[category.name] ||
    ""
  );
}

export const AVAILABLE_ICONS = [
  "Utensils",
  "ShoppingBag",
  "Bus",
  "Gamepad2",
  "Building2",
  "Smartphone",
  "HeartPulse",
  "BookOpen",
  "MoreHorizontal",
  "Briefcase",
  "TrendingUp",
  "Wallet",
  "Coffee",
  "Home",
  "Car",
  "Plane",
  "Gift",
  "Laptop",
  "Music",
  "Dumbbell",
  "Cat",
  "Shirt",
  "Sparkles",
  "Coins",
] as const;

export const THEMES: Record<ThemeId, ThemeConfig> = {
  "shark-yellow": {
    id: "shark-yellow",
    name: "经典明黄",
    brand: "#FFDA44",
    brandText: "#1F2937",
    accentSoft: "#FFF7D1",
  },
  "mint-green": {
    id: "mint-green",
    name: "清新薄荷",
    brand: "#34D399",
    brandText: "#064E3B",
    accentSoft: "#D1FAE5",
  },
  "sky-blue": {
    id: "sky-blue",
    name: "天空蓝",
    brand: "#60A5FA",
    brandText: "#0F172A",
    accentSoft: "#DBEAFE",
  },
  "minimal-dark": {
    id: "minimal-dark",
    name: "极简黑",
    brand: "#1F2937",
    brandText: "#FFFFFF",
    accentSoft: "#F3F4F6",
  },
};
