# SocialHub

Manage your own Instagram, Facebook, WhatsApp and YouTube — no agency needed.

| Page | What it does |
|---|---|
| **Send wishes** `/messages` | Pick the social media, choose birthday / event / party / festival / thank-you messages (or write with AI), add people, send. `{name}` is filled in per person. |
| **Create post** `/publish` | Upload photo/video, caption, hashtags, choose accounts, publish now or schedule. WhatsApp posts are broadcast to numbers you list. |
| **Trending** `/trending` | YouTube most-popular chart + Google Trends (+ AI hashtag themes for Instagram/Facebook/WhatsApp). Pick one → AI writes caption, hashtags, script → "Use in a post". |
| **Insights** `/insights` | Synced views, reach, likes, comments, shares, revenue per post; platform breakdown; WhatsApp sent/delivered/read. |
| **Accounts** `/accounts` | Connect pages/channels (tokens encrypted in MongoDB). |

## Run
```bash
npm install
cp .env.example .env.local   # fill MONGODB_URI, TOKEN_ENCRYPTION_KEY, OPENAI_API_KEY …
npm run dev                  # http://localhost:3000
```

## Notes
- Instagram/WhatsApp media: the platform downloads it from `<your domain>/media/<file>`. On Vercel the domain is picked up automatically; it does not work from localhost.
- Scheduling: Facebook/YouTube hold the schedule natively. Instagram/WhatsApp are published by `GET /api/cron/publish-due` — call it every minute (header `Authorization: Bearer $CRON_SECRET`).
- WhatsApp delivery/read status: point the Meta webhook to `/api/whatsapp/webhook` with `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
- Platform limits: Instagram/Facebook DMs only reach people who messaged you in the last 24h; YouTube has no DMs (wishes are posted as comments); Instagram/Facebook APIs expose no revenue.
- Sign-in: no passwords. People enter their email on `/login` and get a 6-digit code (valid 10 minutes, one use). A new person creates a private workspace; the owner adds managers on `/team`. `ADMIN_EMAIL` signs in the same way and sees/manages every workspace on `/admin`. Set `AUTH_SECRET`, `EMAIL_USER`, `EMAIL_PASS` (the mailbox that sends the codes). In development without them, the code is printed in the server console.
- Cron jobs (`vercel.json`): `publish-due` every minute, `meta-sync`, `insights-sync`, `trends-snapshot` and `data-retention` daily. Retention is tunable with `RETENTION_CONTENT_DAYS` (default 40), `RETENTION_TREND_DAYS` (30), `RETENTION_LOG_DAYS` (90).
- Accounts: Meta apps (Facebook + Instagram auto-discovered), YouTube projects (one channel each, or upload an Excel), WhatsApp and Email (SMTP user/password) are all added on `/accounts` and stored encrypted in MongoDB.
- Code layout follows the original project: `lib/` (logic), `models/` (Mongoose), `app/api/*` (routes).
