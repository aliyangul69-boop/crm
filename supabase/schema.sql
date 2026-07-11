-- ============================================
-- WhatsApp CRM — Supabase Schema
-- Run this in Supabase SQL Editor
-- ============================================

create extension if not exists "uuid-ossp";

-- CONTACTS
create table contacts (
  id uuid primary key default uuid_generate_v4(),
  name text,
  phone text unique not null,
  avatar_url text,
  tags text[] default '{}',
  notes text,
  last_contacted timestamptz,
  created_at timestamptz default now()
);

-- CHATS
create table chats (
  id uuid primary key default uuid_generate_v4(),
  contact_id uuid references contacts(id) on delete cascade,
  last_message_at timestamptz default now(),
  last_message_preview text,
  unread_count int default 0,
  pinned boolean default false,
  archived boolean default false,
  created_at timestamptz default now()
);

-- MESSAGES
create table messages (
  id uuid primary key default uuid_generate_v4(),
  chat_id uuid references chats(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  wa_message_id text,               -- id returned by WhatsApp Cloud API
  direction text check (direction in ('inbound','outbound')) not null,
  type text check (type in ('text','image','video','audio','document','template','voice')) default 'text',
  content text,                     -- text body / caption
  media_url text,
  template_name text,
  status text check (status in ('pending','sent','delivered','read','failed')) default 'pending',
  error_message text,
  reply_to uuid references messages(id),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz default now()
);

create index idx_messages_chat on messages(chat_id, created_at);
create index idx_messages_wa_id on messages(wa_message_id);

-- TEMPLATES (synced from WhatsApp Cloud API)
create table templates (
  id uuid primary key default uuid_generate_v4(),
  wa_template_id text unique,
  name text not null,
  category text,
  language text default 'en_US',
  status text check (status in ('APPROVED','PENDING','REJECTED')) default 'PENDING',
  body text,
  header text,
  footer text,
  buttons jsonb,
  variables jsonb,
  synced_at timestamptz default now()
);

-- CAMPAIGNS (bulk messaging)
create table campaigns (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  template_id uuid references templates(id),
  contact_ids uuid[] default '{}',
  status text check (status in ('draft','scheduled','running','completed','failed','paused')) default 'draft',
  scheduled_at timestamptz,
  min_delay_seconds int default 3,
  max_delay_seconds int default 8,
  total_contacts int default 0,
  sent_count int default 0,
  failed_count int default 0,
  created_at timestamptz default now()
);

-- AUTOMATION RULES
create table automation_rules (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  trigger_type text check (trigger_type in ('welcome','follow_up','no_reply','birthday','custom')) not null,
  delay_hours int default 0,
  condition jsonb,
  template_id uuid references templates(id),
  active boolean default true,
  created_at timestamptz default now()
);

-- ACTIVITY LOG
create table activity_log (
  id uuid primary key default uuid_generate_v4(),
  contact_id uuid references contacts(id),
  message_id uuid references messages(id),
  template_id uuid references templates(id),
  event_type text check (event_type in ('sent','delivered','read','replied','failed')) not null,
  error_message text,
  occurred_at timestamptz default now()
);

-- MEDIA LIBRARY
create table media (
  id uuid primary key default uuid_generate_v4(),
  type text check (type in ('image','video','audio','document')) not null,
  file_name text,
  url text not null,
  size_bytes bigint,
  related_message_id uuid references messages(id),
  uploaded_at timestamptz default now()
);

-- CAMPAIGN MESSAGES (per-recipient bulk-send queue, with delay + retry)
create table campaign_messages (
  id uuid primary key default uuid_generate_v4(),
  campaign_id uuid references campaigns(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  phone text not null,
  status text check (status in ('queued','sent','permanently_failed')) default 'queued',
  attempts int default 0,
  max_attempts int default 3,
  next_attempt_at timestamptz default now(),
  last_error text,
  message_id uuid references messages(id),
  sent_at timestamptz,
  created_at timestamptz default now()
);

create index idx_campaign_messages_lookup on campaign_messages(campaign_id, status, next_attempt_at);

-- STORAGE BUCKET for media (images/video/audio/documents sent & received)
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

-- SETTINGS (single row app config)
create table settings (
  id int primary key default 1,
  whatsapp_token text,
  phone_number_id text,
  waba_id text,
  webhook_verify_token text,
  app_secret text,
  theme text default 'light',
  timezone text default 'Asia/Karachi',
  updated_at timestamptz default now()
);

-- Trigger: auto-update chats.last_message_at + preview on new message
create or replace function update_chat_on_message()
returns trigger as $$
begin
  update chats
  set last_message_at = new.created_at,
      last_message_preview = left(coalesce(new.content, new.type), 80),
      unread_count = case when new.direction = 'inbound' then unread_count + 1 else unread_count end
  where id = new.chat_id;
  return new;
end;
$$ language plpgsql;

create trigger trg_update_chat
after insert on messages
for each row execute function update_chat_on_message();

-- Enable Realtime for chat/messages/campaign tables
alter publication supabase_realtime add table messages;
alter publication supabase_realtime add table chats;
alter publication supabase_realtime add table campaigns;
alter publication supabase_realtime add table campaign_messages;

-- Row Level Security (enable when adding multi-user auth later)
-- alter table contacts enable row level security;
