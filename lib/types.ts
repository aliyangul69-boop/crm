export type Contact = {
  id: string;
  name: string | null;
  phone: string;
  avatar_url: string | null;
  tags: string[];
  notes: string | null;
  last_contacted: string | null;
  created_at: string;
};

export type Chat = {
  id: string;
  contact_id: string;
  last_message_at: string;
  last_message_preview: string | null;
  unread_count: number;
  pinned: boolean;
  archived: boolean;
  created_at: string;
  contacts?: Contact;
};

export type MessageStatus = "pending" | "sent" | "delivered" | "read" | "failed";
export type MessageType = "text" | "image" | "video" | "audio" | "document" | "template" | "voice";

export type Message = {
  id: string;
  chat_id: string;
  contact_id: string;
  wa_message_id: string | null;
  direction: "inbound" | "outbound";
  type: MessageType;
  content: string | null;
  media_url: string | null;
  template_name: string | null;
  status: MessageStatus;
  error_message: string | null;
  reply_to: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
};

export type Template = {
  id: string;
  wa_template_id: string | null;
  name: string;
  category: string | null;
  language: string;
  status: "APPROVED" | "PENDING" | "REJECTED";
  body: string | null;
  header: string | null;
  footer: string | null;
  buttons: any;
  variables: any;
  synced_at: string;
};

export type CampaignStatus = "draft" | "scheduled" | "running" | "completed" | "failed" | "paused";

export type Campaign = {
  id: string;
  name: string;
  template_id: string;
  contact_ids: string[];
  status: CampaignStatus;
  scheduled_at: string | null;
  min_delay_seconds: number;
  max_delay_seconds: number;
  total_contacts: number;
  sent_count: number;
  failed_count: number;
  created_at: string;
  templates?: { name: string; category: string | null; body?: string | null };
};

export type CampaignMessage = {
  id: string;
  campaign_id: string;
  contact_id: string;
  phone: string;
  status: "queued" | "sent" | "permanently_failed";
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  last_error: string | null;
  message_id: string | null;
  sent_at: string | null;
  created_at: string;
  contacts?: { name: string | null; phone: string };
};

export type AutomationRule = {
  id: string;
  name: string;
  trigger_type: "welcome" | "follow_up" | "no_reply" | "birthday" | "custom";
  delay_hours: number;
  condition: any;
  template_id: string | null;
  active: boolean;
  created_at: string;
  templates?: { name: string };
};

export type ActivityLogEntry = {
  id: string;
  contact_id: string | null;
  message_id: string | null;
  template_id: string | null;
  event_type: "sent" | "delivered" | "read" | "replied" | "failed";
  error_message: string | null;
  occurred_at: string;
  contacts?: { name: string | null; phone: string };
};

export type MediaItem = {
  id: string;
  type: "image" | "video" | "audio" | "document";
  file_name: string | null;
  url: string;
  size_bytes: number | null;
  related_message_id: string | null;
  uploaded_at: string;
};

export type Settings = {
  id: number;
  whatsapp_token: string | null;
  phone_number_id: string | null;
  waba_id: string | null;
  webhook_verify_token: string | null;
  app_secret: string | null;
  theme: string;
  timezone: string;
  updated_at: string;
};
