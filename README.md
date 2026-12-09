# VYORA — Progress, in motion.

Full-stack multi-college CS & AI/ML student roadmap, YouTube-style resource tracker, SM-2 DSA spaced-repetition queue, Chrome auto-tracking extension, India Opportunity Radar, Accountability Pods, and ATS Resume Builder.

## Monorepo Structure

```text
vyora/
├── apps/
│   ├── web/                 # Next.js 15 (App Router, TypeScript, Tailwind, Supabase SSR)
│   └── extension/           # Chrome/Edge Manifest V3 auto-tracking extension
└── supabase/
    └── migrations/
        ├── 001_schema.sql   # 14 PostgreSQL tables + auto-profile auth trigger
        ├── 002_rls.sql      # Row-Level Security policies
        └── 003_seed.sql     # Verified resources, flagship roadmap & India opportunities
```

## 1. Set Up Supabase (Free Tier)

1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** in your Supabase Dashboard and run the three migration files in order:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_rls.sql`
   - `supabase/migrations/003_seed.sql`
3. Go to **Authentication → Providers** and enable **Google** and/or **GitHub** OAuth.
   - Add `http://localhost:3000/auth/callback` (and your Vercel domain `https://your-app.vercel.app/auth/callback`) under **URL Configuration → Redirect URLs**.

## 2. Run the Next.js Web App Locally

```bash
cd apps/web
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY
npm install
npm run dev
```

Open `http://localhost:3000`, sign in, and complete the 60-second adaptive onboarding.

## 3. Install the VYORA Chrome / Edge Extension

1. Open `chrome://extensions` (or `edge://extensions`) and toggle **Developer mode** on.
2. Click **Load unpacked** and select the `apps/extension/` folder.
3. Click the **VYORA** extension icon, paste your **App URL** (`http://localhost:3000` or your Vercel URL) and your **Extension API Key** from `/dashboard`, then click **Save Settings**.
4. Open any YouTube tutorial or documentation page (LearnCpp, MDN, NPTEL, FastAPI, React, Kaggle, Streamlit, Hugging Face)—watch % and reading depth sync automatically to your VYORA dashboard.

## 4. Deploy to Vercel

1. Push the repository to GitHub and import it in [vercel.com](https://vercel.com/).
2. Set **Root Directory** to `apps/web`.
3. Add the environment variables from `.env.example` in Vercel Project Settings and deploy.
4. Update `host_permissions` in `apps/extension/manifest.json` with your production Vercel URL.
