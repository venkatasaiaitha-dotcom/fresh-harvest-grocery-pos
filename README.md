# Fresh Harvest Grocery — POS & WhatsApp Digital Billing

Online grocery store POS and digital billing web app built with **Next.js (App Router)**, **Supabase (PostgreSQL + Storage)**, and **Vercel**.

## Features

- **Customer List First**: Opens directly onto the searchable **Customer List** (`CUST-0001`, `CUST-0002`, ...), plus a quick **New Customer** form. Clicking any customer immediately opens the full items list and checkout panel.
- **Grocery Catalog with Photos**: Add items, upload/compress photos (stored in Supabase Storage `item-photos`), edit prices inline or via modal, and view compact photo rows for maximum density.
- **One-Click Billing & WhatsApp Digital Bill**: Click any item row to add `+1`, then click **Checkout & Open WhatsApp Bill** to save the bill, view/print/download the PNG receipt, and redirect straight to that customer's WhatsApp (`wa.me/91...`) with the itemized bill pre-filled.
- **Daily Sales & Individual Customer Reports + Email**: Generates item-wise sales breakdown, per-customer purchase summary, Google Sheets-ready CSV downloads, and emails them daily at **9:30 PM IST** (`30 21 * * *`, `Asia/Kolkata`) via Gmail SMTP or Resend.
- **Database Backup & Atomic Restore**: Daily JSON snapshots uploaded to Supabase Storage `database-backups`, manual JSON export/download, and atomic PostgreSQL restore.

---

## Connecting from GitHub to Supabase & Vercel

### 1. Connect GitHub → Supabase
You can link Supabase directly from GitHub in either of two ways:

**Option A — Supabase Native GitHub Integration (Recommended)**
1. Create a project in [Supabase Dashboard](https://supabase.com/dashboard) (region: `ap-south-1` Mumbai recommended for India).
2. Run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) once in **SQL Editor**, or connect this GitHub repo under **Project Settings → Integrations → GitHub** so pushes to `supabase/migrations/` sync automatically.

**Option B — GitHub Actions Migration Workflow (`.github/workflows/supabase-migrations.yml`)**
1. In your GitHub repo go to **Settings → Secrets and variables → Actions**.
2. Add repository secrets:
   - `SUPABASE_ACCESS_TOKEN` (from Supabase Account → Access Tokens)
   - `SUPABASE_PROJECT_REF` (Project ID from Project Settings → General)
   - `SUPABASE_DB_PASSWORD` (your database password)
3. Every push to `main` touching `supabase/migrations/**` (or a manual **Run workflow**) pushes the schema directly from GitHub to Supabase.

### 2. Connect GitHub → Vercel
1. Open [Vercel Dashboard](https://vercel.com/new) → **Import Git Repository** and select this GitHub repository.
2. Add the environment variables from [`.env.example`](.env.example) in **Vercel Project → Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (Secret)
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=465`
   - `SMTP_USER` (your Gmail, e.g. `venkatasaiaitha@gmail.com`)
   - `SMTP_PASS` (16-character Google App Password)
   - `EMAIL_FROM` (same Gmail address)
3. Deploy! Every subsequent `git push` to `main` automatically deploys to Vercel.

> **Note on Vercel Schedules (`vercel.json`)**: `vercel.json` schedules `src/app/api/schedules/daily-report/route.ts` daily at 9:30 PM IST (`Asia/Kolkata`). Ensure **Vercel Schedules** is enabled on your Vercel team (Settings → Schedules).

---

## Local Development

```bash
cp .env.example .env.local
# Fill in your Supabase and Gmail SMTP credentials in .env.local
npm install
npm run dev
```

Run checks locally:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
