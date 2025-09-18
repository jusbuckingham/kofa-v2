# Kofa

**AI-powered, Black-conscious news in 5 points.**

Kofa delivers crisp, AI-generated news summaries that center Black perspectives and community impact. Readers get **7 free stories daily** or can subscribe for **unlimited access**.

---

## Quickstart

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/jusbuckingham/kofa-v2.git
   cd kofa-v2
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Update `.env.local` with your keys (MongoDB, OpenAI, Stripe, SMTP, etc.).
3. **Run the app locally:**
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Features

- **Multi-source news ingestion:** Aggregates from NewsData, GNews, and curated RSS feeds (defaults: TheGrio, The Root, Capital B, LA Sentinel, Essence). Filters out junk before AI summarization into MongoDB.
- **Black-conscious summaries:** Five-point bullet summaries with context on history, policy, and lived impact.
- **Ranking system:** Boosts for major outlets, extra weight for trusted Black publishers (e.g., TheGrio, The Root, LA Sentinel). Configurable via env vars.
- **Metered paywall:** 7 free stories per day; unlimited with subscription.
- **Authentication:** Magic-link login via NextAuth.
- **Billing:** Stripe Checkout + Webhooks.
- **Favorites dashboard:** Save/manage stories in a personal dashboard.
- **Admin tools:** Manual fetch + cleanup endpoints at `/api/admin`.

---

## Technology Stack

- Next.js 15 with App Router + TypeScript  
- MongoDB Atlas  
- NextAuth v4 with Email provider  
- Stripe Checkout and Webhooks  
- OpenAI Node.js SDK  
- NewsData, GNews, RSS fallback ingestion  
- Tailwind CSS  
- Vercel hosting and cron jobs  

---

## Project Structure

```
app/            # Pages & API routes (NextAuth, news, favorites, Stripe, admin)
components/     # UI components (Header, StoryCard, banners, etc.)
lib/            # Utilities (Mongo client, summarizer, quota, news filters)
scripts/        # Local scripts (e.g., testSummarize.ts)
types.ts        # Shared TypeScript types
middleware.ts   # Route protection
tsconfig.json
```

---

## Cron Jobs & Manual Fetch

- Vercel Cron triggers `/api/news/fetch` daily at 06:00 UTC (configurable in vercel.json).
- Manual fetch:
  ```bash
  export CRON_SECRET=your_cron_secret
  curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/news/fetch
  ```

---

## Testing

```bash
# API endpoint
curl http://localhost:3000/api/test-summarize

# Local script
npx ts-node --esm scripts/testSummarize.ts
```

---

- Use &apos; in JSX/TSX to pass linting on Vercel builds.  
- Wrap app with `<SessionProvider>` + `<ReadQuotaProvider>` in `app/providers.tsx`.  
- Blank page? Confirm `app/layout.tsx` + `app/page.tsx` exist; clear `.next` cache.  
- Verify `tsconfig.json` aliases (`@/components`, `@/lib`, `@/types`).  
- Stripe webhooks: use Stripe CLI locally or set `STRIPE_WEBHOOK_SECRET`.

---

## Stripe Webhooks – Production Setup

This app expects Stripe webhooks at:

```
https://kofa.ai/api/stripe/webhooks
```

> Stripe will **disable** the endpoint if it returns anything other than HTTP **2xx** repeatedly. Use this checklist to configure and verify production.

### 1) Configure in Stripe Dashboard (LIVE mode)
Go to Developers → Webhooks. Select or create the endpoint https://kofa.ai/api/stripe/webhooks. Copy the Signing secret (starts with whsec_).

### 2) Configure environment vars in Vercel (Production)
In Vercel → Project → Settings → Environment Variables (Production), set:

```
STRIPE_SECRET_KEY = sk_live_...
STRIPE_WEBHOOK_SECRET = whsec_...
```

No quotes or trailing spaces. Redeploy after updating.

### 3) Events handled
The webhook route processes (acknowledges all, but specifically handles):
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `customer.subscription.created | updated | deleted | paused | resumed | trial_will_end`
- `invoice.payment_succeeded`
- `invoice.payment_failed`

### 4) Testing
- In Stripe Dashboard (LIVE), open the endpoint → **Send test event** (choose one of the supported types above) → confirm a **2xx** in the delivery log.
- Or trigger a real flow (e.g., complete a Checkout Session) and confirm the event shows **2xx** and is listed under **Events → Logs**.

### 5) Common errors
- **400 Invalid signature** → The `STRIPE_WEBHOOK_SECRET` in Vercel doesn’t match the endpoint’s signing secret in the Dashboard. Copy/paste the LIVE `whsec_...` again.
- **500 Server misconfigured** → Missing `STRIPE_SECRET_KEY` or `STRIPE_WEBHOOK_SECRET` at runtime.
- **DB connection errors** → The webhook now safely acknowledges with 200 to prevent Stripe retries; check your database credentials and connectivity separately.
- **Middleware interference** → `middleware.ts` already allows `/api/stripe/webhooks` (no auth required). If you change middleware, keep this path whitelisted.

### 6) Logs
The route logs key events without leaking secrets. Check Vercel → Deployments → Logs for lines like:

```
[webhook] received { type, id }
[webhook] upsert user { customerId, email, status, hasActiveSub }
```

### 7) Security
- **Never** log full secrets or raw request bodies in production.
- Keep `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` set only in server/runtime contexts.

---

## License

MIT © 2025 Jus Kwesi Buckingham