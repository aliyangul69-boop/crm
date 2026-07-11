# WhatsApp CRM — Setup Guide

## 1. Install dependencies
```bash
npm install
```

## 2. Environment variables
Copy `.env.example` → `.env.local` and fill in:

| Variable | Where to get it |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Supabase → Settings → API |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase → Settings → API |
| SUPABASE_SERVICE_ROLE_KEY | Supabase → Settings → API (keep secret, server-only) |
| WHATSAPP_TOKEN | Meta → System User → generate **permanent** token |
| WHATSAPP_PHONE_NUMBER_ID | Meta → WhatsApp → API Setup |
| WHATSAPP_BUSINESS_ACCOUNT_ID | Meta → WhatsApp → API Setup (WABA ID) |
| WHATSAPP_APP_SECRET | Meta → App Settings → Basic |
| WHATSAPP_VERIFY_TOKEN | Any random string YOU choose, e.g. `myapp_verify_123` |

## 3. Database
Open Supabase → SQL Editor → paste `supabase/schema.sql` → Run.
This also creates a public **`media`** storage bucket (used for outgoing uploads and for
permanently re-hosting incoming media, since Meta's media links expire after a few minutes).

Also enable **Realtime** on `messages`, `chats`, `campaigns`, and `campaign_messages`
(Database → Replication) if the schema script's `alter publication` lines didn't already
take effect in your project.

## 4. Run locally
```bash
npm run dev
```
Visit http://localhost:3000

## 5. Webhook setup (Meta side)
1. Deploy the app (Vercel recommended) OR use `ngrok http 3000` for local testing.
2. Meta Developer Console → WhatsApp → Configuration → Webhook:
   - Callback URL: `https://yourdomain.com/api/webhook`
   - Verify Token: same value as `WHATSAPP_VERIFY_TOKEN`
3. Subscribe to fields: `messages`, `message_status` (or select "messages" webhook field group).

## 6. Sync templates
Go to the **Templates** page and click "Sync from Meta" to pull your approved templates into Supabase.
You need at least one approved template before you can run a bulk campaign or a welcome automation.

## 7. Sending a message
`POST /api/send` with:
```json
{
  "contactId": "uuid",
  "chatId": "uuid",
  "phone": "923001234567",
  "type": "text",
  "text": "Hello!"
}
```
(The Chats page composer already does this for you — this is just for reference/scripting.)

## What's built
- ✅ Supabase schema (contacts, chats, messages, templates, campaigns, campaign_messages,
  automation_rules, activity_log, media, settings) + a public `media` storage bucket
- ✅ Webhook receiver — incoming messages, delivery/read status, and permanent re-hosting
  of incoming media (images/video/audio/documents) into Supabase Storage
- ✅ Send message API (text / template / media)
- ✅ Template sync from Meta
- ✅ **Chats** — live Supabase data + Realtime subscriptions (no more dummy data), send
  text & media, pin/archive chats, unread counts, delivery/read ticks
- ✅ **Contacts** — search, tag filter, add/edit/delete, notes
- ✅ **Templates** — synced list with status filter and a live preview of header/body/footer/buttons
- ✅ **Bulk Messaging** — create a campaign (pick a template + recipients, optionally filtered
  by tag), then Start/Pause it. Recipients are sent one at a time with a random delay between
  `min_delay_seconds` and `max_delay_seconds` (looks human, not automated), and failed sends are
  retried up to 3 times with exponential backoff (30s → 60s → 120s) before being marked
  permanently failed. Live per-recipient progress view.
- ✅ **Media Library** — drag-and-drop upload, grid view by type, delete (removes from both
  Storage and the DB)
- ✅ **Automation** — CRUD UI for rules (welcome / follow-up / no-reply / birthday / custom).
  The **welcome** trigger is fully wired: the first time a brand-new contact messages you, the
  webhook automatically sends whichever template your active "welcome" rule points to.
- ✅ **Analytics** — 14-day send/receive volume chart, outbound status breakdown, most-used
  templates (Recharts)
- ✅ **Activity Log** — live timeline of sent/delivered/read/replied/failed events
- ✅ **Settings** — app preferences (theme placeholder, timezone) stored in Supabase
- ✅ Dashboard — all stat cards, campaign progress, and recent activity now come from live queries
- ✅ Sidebar navigation for all 10 modules

## How the bulk-send queue actually works
Serverless functions (Vercel etc.) can't sleep for minutes at a time, so instead of one long
function call, sending works as a loop of tiny steps:
1. **Start** (`POST /api/campaigns/:id/start`) builds a `campaign_messages` row per recipient
   and flips the campaign to `running`.
2. **Tick** (`POST /api/campaigns/:id/tick`) sends **one** recipient, updates its status, and
   returns how many milliseconds to wait before the next tick (a random value inside your
   min/max delay window, or a longer wait if a failed message is in retry backoff).
3. The **Bulk Messaging page**, while open, calls `tick` repeatedly on that schedule via
   `setTimeout` — this is what actually drives the send loop. Refreshing the page picks the
   loop back up automatically for any campaign still `running`.

This is enough for personal/small-scale use as long as the tab stays open while a campaign runs.
For sending that continues even with the browser closed, point a Supabase Edge Function + `pg_cron`
job (or any external cron hitting your deployed URL) at `POST /api/campaigns/:id/tick` every few
seconds for each running campaign — the endpoint is idempotent and safe to call on a schedule.

## What's intentionally not built
- **Auth/login** — skipped per your instructions since this is single-user. If you ever want to
  share access, Supabase Auth + the `alter table ... enable row level security` line already
  commented in `schema.sql` is the natural next step.
- **Time-based automation execution** (follow-up after N hours, no-reply nudges, birthdays) —
  the rules can be created and toggled on the Automation page, but *triggering* them needs
  something to periodically check "has enough time passed / did they not reply / is it their
  birthday today", which means a scheduler (pg_cron, a cron-hit endpoint, etc.), same as the
  bulk-send loop above. The **welcome** trigger doesn't need this and is fully working, since it
  fires directly off the webhook.
- **Dark mode** — there's a placeholder in Settings but no actual theme switching yet.
