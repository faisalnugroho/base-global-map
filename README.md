# Base Global Map

Social map app — share a short message anywhere on the globe and discover what others post in real time.

Built with **Vite + React + TypeScript + Tailwind + Leaflet**, backed by **Lovable Cloud (Supabase)** for realtime data.

## Local development

```bash
npm install
npm run dev
```

App runs on http://localhost:8080.

## Environment variables

Copy `.env.example` to `.env` (already configured for the connected Lovable Cloud project):

```
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PROJECT_ID
```

These are **publishable** keys — safe to expose in the browser. Real security is enforced by Supabase Row-Level Security (already configured in `supabase/migrations/`).

## Deploy to Vercel

### Option A — One-click (recommended)

1. Push this repo to GitHub.
2. Go to <https://vercel.com/new>, import the repo.
3. Vercel auto-detects Vite. Leave defaults:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`
4. Add the three `VITE_SUPABASE_*` env vars from `.env.example` in **Project Settings → Environment Variables**.
5. Click **Deploy**.

`vercel.json` already includes the SPA rewrite so deep links and refresh work.

### Option B — CLI

```bash
npm i -g vercel
vercel
vercel --prod
```

## Tech stack

- React 18 + Vite 5 + TypeScript
- Tailwind CSS + shadcn/ui
- Leaflet (OpenStreetMap)
- Supabase (Postgres + Realtime) via Lovable Cloud

## Database

Schema lives in `supabase/migrations/`. The `posts` table is public-read with validated insert (RLS enforced).
