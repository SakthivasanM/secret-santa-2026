# Secret Santa 2026 – Development Team Christmas Game Portal

A production-ready, full-stack **Secret Santa 2026** web portal built for a 20–30 member development team with **Next.js App Router (v16)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Supabase (Auth + PostgreSQL + RLS)**, and **Vercel Cron**.

## Key Features

- **Festive Christmas UI**: Custom Dark Navy (`#101827`), Christmas Red (`#B91C31`), and Gold (`#D6A84B`) design system with animated snowfall, SVG Christmas illustrations, IST countdowns, loading skeletons, and confetti reveal.
- **Role-Based Auth & Verification**: Supabase email/password registration with email verification, password reset, optional Google OAuth, and default `participant` role enforced at the database trigger layer.
- **Hashed Invitation Codes**: Cryptographically random `SANTA26-XXXX-XXXX` codes stored strictly as HMAC-SHA256 hashes, with usage limits, expiration dates, enable/disable controls, and rate limiting.
- **Admin Approval & Lock**: Admins review, approve, or reject participants, lock the participant list, and trigger the atomic PostgreSQL Secret Santa allocation.
- **Zero-Knowledge Privacy (RLS)**:
  - Participants only see their own assigned Secret Receiver (`santa_id = auth.uid()`).
  - Admins **cannot** browse Secret Santa pairings via any normal application query or RLS policy.
  - Anonymous messages strip `sender_id` at the PostgreSQL RPC boundary (`get_received_anonymous_messages`).
  - Before reveal, participants cannot see who their Santa is; after reveal, `get_my_santa_identity` unlocks only their own Santa.
- **5-Day Daily Challenges**: Auto-seeded Day 1–5 challenges with points, submission tracking, clues, and admin review/management.
- **Gift Status Tracker (₹300–₹500)**: Participants update `Preparing` → `Ready` → `Delivered`; admins view aggregate progress without seeing assignment mappings.
- **Automatic IST Reveal via Vercel Cron**: Protected `/api/cron/reveal` endpoint verifies `CRON_SECRET` and atomically reveals the event at the scheduled `Asia/Kolkata` date/time.

---

## Project Structure

```text
├── supabase/
│   └── migrations/
│       ├── 0001_initial_schema.sql          # Tables, constraints, indexes, triggers
│       ├── 0002_rls_and_security_functions.sql # RLS policies & SECURITY DEFINER RPCs
│       └── 0003_admin_bootstrap.sql         # Admin promotion & sample event SQL
├── src/
│   ├── proxy.ts                             # Next.js 16 session refresh & route guard
│   ├── app/
│   │   ├── page.tsx                         # Public Christmas landing page
│   │   ├── login/ register/ forgot-password/ auth/callback/
│   │   ├── (participant)/
│   │   │   ├── dashboard/ join-event/ my-secret-santa/
│   │   │   ├── challenges/ messages/ gifts/ reveal/ profile/
│   │   ├── admin/
│   │   │   ├── dashboard/ events/ participants/ invitations/
│   │   │   ├── allocation/ challenges/ gifts/ settings/
│   │   └── api/
│   │       ├── cron/reveal/route.ts         # Vercel Cron protected automatic reveal
│   │       └── health/route.ts
│   ├── components/
│   │   ├── ui/                              # shadcn/ui primitives
│   │   ├── christmas/                       # Snowfall, SVG illustrations, Countdown, Reveal
│   │   ├── layout/                          # PublicNavbar, DashboardShell, EmptyState, Skeletons
│   │   ├── auth/ participant/ admin/        # Domain UI & form components
│   └── lib/
│       ├── actions/                         # Next.js Server Actions (auth, admin, invitations, participant)
│       ├── supabase/                        # Browser, SSR Server, Service-role, and Proxy clients
│       ├── validations/                     # Zod schemas
│       ├── types/database.ts                # Strict TypeScript database models
│       ├── auth.ts crypto.ts rate-limit.ts santa-algorithm.ts utils.ts env.ts
├── tests/
│   └── security-and-allocation.test.ts      # Vitest security & derangement test suite
├── vercel.json                              # Vercel Cron schedule
└── .env.example
```

---

## Environment Variables

Copy `.env.example` to `.env.local` and populate all values:

| Variable | Scope | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Public | Your Supabase publishable / anon public key |
| `NEXT_PUBLIC_APP_URL` | Public | App base URL (`http://localhost:3000` locally or `https://your-app.vercel.app`) |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | Server-only | Supabase secret / service role key (used ONLY by `/api/cron/reveal`) |
| `INVITE_CODE_PEPPER` | Server-only | Random 32+ char secret for HMAC-SHA256 invitation hashing |
| `CRON_SECRET` | Server-only | Random 32+ char secret sent by Vercel Cron in `Authorization: Bearer ...` |
| `SMTP_USER` *(optional)* | Server-only | Gmail or SMTP username (e.g. `yourname@gmail.com`) for auto-sending participant invite emails |
| `SMTP_PASS` *(optional)* | Server-only | Gmail 16-char App Password or SMTP password |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` *(optional)* | Server-only | SMTP server overrides (default: `smtp.gmail.com`, `465`, `true`) |
| `EMAIL_FROM` *(optional)* | Server-only | Custom sender header (default: `Secret Santa 2026 <SMTP_USER>`) |

---

## Database Setup (Supabase)

1. Create a new project in [Supabase](https://supabase.com).
2. In **Authentication → URL Configuration**, set Site URL to your app URL and add redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-vercel-domain>/auth/callback`
3. Open **SQL Editor** in Supabase and run the migrations in exact order:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_rls_and_security_functions.sql`
4. Register your organizer account through `/register` and verify your email.
5. Promote your organizer account to `admin` using `supabase/migrations/0003_admin_bootstrap.sql` in the SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'organizer@yourcompany.com';
   ```
6. Sign in at `/login` — you will be routed to `/admin/dashboard` to create the Secret Santa 2026 event and generate your team's invitation codes.

---

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Run verification checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com).
3. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
4. Deploy!
5. **Vercel Cron Note**: `vercel.json` schedules `/api/cron/reveal` once daily at `"0 0 * * *"` (00:00 UTC / **05:30 AM IST**), which is compatible with the **Vercel Hobby** plan. Set your event's `reveal_at` to `05:30 AM IST` or earlier on the final day for automatic same-day reveal, or trigger reveal manually from `/admin/settings`.
