# JR记账 — 零成本云端上线部署指南（Supabase + Vercel）

本指南带你用约 **10 分钟** 完成免费云端数据库配置、网站部署上线，并安装到 iPhone 主屏幕。

---

## 第一步：在 Supabase 创建免费云端数据库（约 4 分钟）

1. 打开 https://supabase.com ，点击 **Start your project**，使用你的 **GitHub 账号一键登录**。
2. 点击 **New project** 新建项目：
   - **Name**：填 `jr-ledger`（随意）。
   - **Database Password**：设置一个强密码（点 Generate 自动生成即可）。
   - **Region**：选择离国内较近的 **Southeast Asia (Singapore)** 或 **Northeast Asia (Tokyo)**。
   - 点击 **Create new project**，等待约 1～2 分钟初始化完成。
3. **执行建表 SQL 脚本**：
   - 在左侧菜单点击 **SQL Editor** → 点击 **New query**。
   - 复制本项目 `supabase/schema.sql` 文件里的全部内容，粘贴进去，点击右下角 **Run**。
   - 看到 `Success. No rows returned` 即表示表结构和安全权限（RLS）全部建好。
4. **（推荐）关闭邮箱验证，方便自己直接注册登录**：
   - 左侧菜单点击 **Authentication** → **Providers** → 展开 **Email**。
   - 将 **Confirm email** 开关关闭，点击 **Save**。
   - *(这样你注册完账号立刻就能登录使用，不用等验证邮件。)*
5. **复制两串密钥备用**：
   - 左侧菜单点击 **Project Settings**（左下角齿轮图标）→ **API**（或 **Data API / API Keys**）。
   - 复制并保存好这两个值：
     - **Project URL**（形如 `https://xxxxxx.supabase.co`）
     - **anon public key**（一段较长的字符串）

> **本地测试（可选）**：如果你想先在电脑本地测试云端登录，只需把 `.env.example` 复制一份改名为 `.env.local`，把上面两个值填进去，重启 `npm run dev` 即可。

---

## 第二步：把最新代码推送到 GitHub

在项目目录终端执行：
```bash
git add .
git commit -m "feat: add Supabase cloud sync and rename to JR记账"
git push
```

---

## 第三步：在 Cloudflare Pages 一键部署上线（推荐，免手机号验证，约 3 分钟）

1. 打开 https://dash.cloudflare.com ，用**邮箱注册并登录**（无需手机号、无需绑卡）。
2. 在左侧菜单点击 **Workers & Pages** → 点击 **Create（创建）** → 切换到 **Pages** 标签页 → 点击 **Connect to Git（连接到 Git）**。
3. 授权连接你的 GitHub 账号，选中 **`ledger`** 仓库，点击 **Begin setup**。
4. 构建设置填写如下：
   - **Production branch**：`main`
   - **Framework preset**：选 `Next.js (Static HTML Export)`（或者留 `None`，手动填下面两项）
   - **Build command**：`npm run build`
   - **Build output directory**：`out`
5. 展开 **Environment variables (advanced)**，添加两条环境变量：
   - `NEXT_PUBLIC_SUPABASE_URL` = 你的 Supabase Project URL（注意**不要带** `/rest/v1/`，形如 `https://xxxxxx.supabase.co`）
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = 你的 Supabase `Publishable key`（`sb_publishable_...`）
6. 点击 **Save and Deploy**，等待约 1 分钟部署完成，Cloudflare 会分配一个免费 HTTPS 网址（`https://ledger-xxx.pages.dev`）。以后每次 `git push` 都会自动重新部署！

> **国内直连提示**：如果发现手机不开代理直连 `.pages.dev` 较慢，花十几元买一个域名，在 Cloudflare Pages 项目的 **Custom domains** 里绑定即可。

---

### （备选）使用 Vercel 部署
如果你更偏好 Vercel：在 https://vercel.com 导入 `ledger` 仓库，填入同样的两个环境变量，点击 **Deploy** 即可。

---

## 第四步：在 iPhone 上安装到主屏幕并开启云端同步

1. 用 iPhone 自带的 **Safari 浏览器** 打开刚才生成的网址。
2. 点击底部中间的 **分享按钮** → 下滑选择 **“添加到主屏幕”** → 点击 **添加**。
3. 从桌面打开 **JR记账**，进入底部 **“我的”** 页面 → 点击 **“登录同步”** → 切到 **“注册新账号”**，输入你的邮箱和密码即可开启云端实时同步。
4. 之后无论在 iPhone 还是电脑浏览器登录同一个账号，账单和自定义分类都会实时同步。
