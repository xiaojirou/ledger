-- JR记账 V2.0 预算功能增量迁移脚本
-- 如果之前已经执行过 schema.sql，只需在 Supabase SQL Editor 运行本脚本即可

-- 1. transactions 表新增“不计入预算”标记列
alter table public.transactions
  add column if not exists exclude_from_budget boolean not null default false;

-- 2. 新增用户设置表（存储月度预算等个人配置）
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_budget_cents integer not null default 0 check (monthly_budget_cents >= 0),
  updated_at timestamptz not null default now()
);

-- 3. 授权与 RLS 策略
grant select, insert, update, delete on table public.user_settings to authenticated;

alter table public.user_settings enable row level security;

drop policy if exists "Users can manage own settings" on public.user_settings;
create policy "Users can manage own settings"
  on public.user_settings
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
