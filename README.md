# Fresh Harvest Grocery — POS & WhatsApp Digital Billing

Online grocery store POS and digital billing web app built with **Next.js (App Router)**, **Supabase (PostgreSQL + Storage)**, and **Vercel**.

- **Production App**: https://fresh-harvest-store.vercel.app
- **GitHub Repository**: https://github.com/venkatasaiaitha-dotcom/fresh-harvest-grocery-pos

## Features

- **Customer List First**: Opens directly onto the searchable **Customer List** (`CUST-0001`, `CUST-0002`, ...), plus a quick **New Customer** form. Clicking any customer immediately opens the full items list and checkout panel.
- **Grocery Catalog with Photos**: Add items, upload/compress photos (stored in Supabase Storage `item-photos`), edit prices inline or via modal, and view compact photo rows for maximum density.
- **One-Click Billing & WhatsApp Digital Bill**: Click any item row to add `+1`, then click **Checkout & Open WhatsApp Bill** to save the bill, view/print/download the PNG receipt, and redirect straight to that customer's WhatsApp (`wa.me/91...`) with the itemized bill pre-filled.
- **Daily Sales & Individual Customer Reports + Email**: Generates item-wise sales breakdown, per-customer purchase summary, Google Sheets-ready CSV downloads, and emails them daily at **9:30 PM IST** (`30 21 * * *`, `Asia/Kolkata`) via Gmail SMTP or Resend.
- **Database Backup & Atomic Restore**: Daily JSON snapshots uploaded to Supabase Storage `database-backups`, manual JSON export/download, and atomic PostgreSQL restore.

---

## GitHub → Supabase & Vercel Auto-Sync

> **Security**: Never commit API keys to Git. [`.gitignore`](.gitignore) ignores `.env*` (keeping only the empty placeholder template [`.env.example`](.env.example)). All secrets stay strictly in local `.env.local` (or `.env`) and Vercel / GitHub Secrets.

### 1. GitHub → Supabase Migrations
The migration files in [`supabase/migrations/`](supabase/migrations/) match the live Supabase project (`lfqaaufplvjfvdtwbdev`) migration history:
- `20261230125356_initial_schema.sql`
- `20261230125433_add_bill_items_item_id_index.sql`
- `20261230130408_fix_restore_safeupdate.sql`

To automatically push new `supabase/migrations/*.sql` changes on `git push` to `main`, connect either:

**Option A — Supabase Native GitHub Integration (Recommended)**
1. Open [Supabase Integrations](https://supabase.com/dashboard/project/lfqaaufplvjfvdtwbdev/settings/integrations) → **GitHub** → **Connect Repository**.
2. Select `venkatasaiaitha-dotcom/fresh-harvest-grocery-pos` (branch `main`).

**Option B — GitHub Actions Migration Workflow ([`.github/workflows/supabase-migrations.yml`](.github/workflows/supabase-migrations.yml))**
1. Go to GitHub **Settings → Secrets and variables → Actions** for `venkatasaiaitha-dotcom/fresh-harvest-grocery-pos`.
2. Add repository secrets:
   - `SUPABASE_ACCESS_TOKEN` (from Supabase Account → Access Tokens)
   - `SUPABASE_PROJECT_REF`: `lfqaaufplvjfvdtwbdev`
   - `SUPABASE_DB_PASSWORD` (your database password)

### 2. GitHub → Vercel Auto-Deploy
1. Grant Vercel's GitHub App access to `venkatasaiaitha-dotcom/fresh-harvest-grocery-pos` at https://github.com/settings/installations (select the Vercel installation).
2. Open [Vercel Project Git Settings](https://vercel.com/vision-x-f521/fresh-harvest-store/settings/git) → **Connect Git Repository** → select `venkatasaiaitha-dotcom/fresh-harvest-grocery-pos`.
3. Every `git push` to `main` will automatically build and deploy to https://fresh-harvest-store.vercel.app.

> **Note on Vercel Schedules (`vercel.json`)**: `vercel.json` schedules `src/app/api/schedules/daily-report/route.ts` daily at 9:30 PM IST (`Asia/Kolkata`).

---

## Local Development

```bash
cp .env.example .env.local
# Fill in your Supabase and Gmail SMTP credentials in .env.local (never commit .env.local or .env)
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
