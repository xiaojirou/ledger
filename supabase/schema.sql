-- JR记账 V1.1 Supabase 数据库建表与 RLS 安全策略脚本
-- 使用方法：在 Supabase 控制台 -> SQL Editor -> New query 中粘贴全部内容并点击 Run

-- 1. 分类表
create table if not exists public.categories (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  icon text not null,
  sort_order integer not null default 0,
  is_default boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 2. 账单明细表（金额以整数“分”存储，避免浮点误差）
create table if not exists public.transactions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null,
  type text not null check (type in ('expense', 'income')),
  amount_cents integer not null check (amount_cents > 0),
  note text not null default '',
  occurred_on date not null,
  exclude_from_budget boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 索引：加速按用户和日期查询
create index if not exists idx_transactions_user_date
  on public.transactions (user_id, occurred_on desc);

create index if not exists idx_categories_user_order
  on public.categories (user_id, type, sort_order asc);

-- 2.5 用户设置表（月度预算等）
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_budget_cents integer not null default 0 check (monthly_budget_cents >= 0),
  updated_at timestamptz not null default now()
);

-- 3. 授予 authenticated 登录角色对表的读写权限（防止 PostgreSQL 42501 权限不足）
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;
grant select, insert, update, delete on table public.transactions to authenticated;
grant select, insert, update, delete on table public.user_settings to authenticated;

-- 4. 开启行级安全策略（RLS），确保每个用户只能读写自己的数据
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.user_settings enable row level security;

-- categories 策略
drop policy if exists "Users can manage own categories" on public.categories;
create policy "Users can manage own categories"
  on public.categories
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- transactions 策略
drop policy if exists "Users can manage own transactions" on public.transactions;
create policy "Users can manage own transactions"
  on public.transactions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- user_settings 策略
drop policy if exists "Users can manage own settings" on public.user_settings;
create policy "Users can manage own settings"
  on public.user_settings
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
