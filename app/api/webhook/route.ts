import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { downloadMedia, sendTemplateMessage } from "@/lib/whatsapp";

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN!;
const APP_SECRET = process.env.WHATSAPP_APP_SECRET!;

// ---- 1) Meta calls this once to verify your webhook URL ----
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

// ---- 2) Meta sends incoming messages + status updates here ----
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  // Verify request really came from Meta
  if (!verifySignature(req, rawBody)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const payload = JSON.parse(rawBody);

  try {
    const entry = payload.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    // ---- Incoming message from a contact ----
    if (value?.messages?.length) {
      for (const msg of value.messages) {
        await handleIncomingMessage(msg, value.contacts?.[0]);
      }
    }

    // ---- Message status updates (sent/delivered/read/failed) ----
    if (value?.statuses?.length) {
      for (const status of value.statuses) {
        await handleStatusUpdate(status);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Webhook processing error:", err);
    // Still return 200 so Meta doesn't retry-storm you
    return NextResponse.json({ success: false, error: err.message });
  }
}

function verifySignature(req: NextRequest, rawBody: string) {
  const signature = req.headers.get("x-hub-signature-256");
  if (!signature || !APP_SECRET) return !APP_SECRET; // allow if secret not set yet (dev)
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", APP_SECRET).update(rawBody).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

async function handleIncomingMessage(msg: any, contactInfo: any) {
  const phone = msg.from;
  const name = contactInfo?.profile?.name || phone;

  // Find or create contact
  let { data: contact } = await supabaseAdmin
    .from("contacts")
    .select("*")
    .eq("phone", phone)
    .single();

  const isNewContact = !contact;

  if (!contact) {
    const { data: newContact } = await supabaseAdmin
      .from("contacts")
      .insert({ phone, name })
      .select()
      .single();
    contact = newContact;
  }

  // Find or create chat
  let { data: chat } = await supabaseAdmin
    .from("chats")
    .select("*")
    .eq("contact_id", contact.id)
    .single();

  if (!chat) {
    const { data: newChat } = await supabaseAdmin
      .from("chats")
      .insert({ contact_id: contact.id })
      .select()
      .single();
    chat = newChat;
  }

  const type = msg.type; // text, image, video, audio, document, voice
  let content = null;
  let mediaUrl = null;

  if (type === "text") {
    content = msg.text?.body;
  } else if (["image", "video", "audio", "document"].includes(type)) {
    content = msg[type]?.caption || null;
    mediaUrl = await downloadAndStoreMedia(msg[type]?.id, type, msg[type]?.filename);
  }

  await supabaseAdmin.from("messages").insert({
    chat_id: chat.id,
    contact_id: contact.id,
    wa_message_id: msg.id,
    direction: "inbound",
    type,
    content,
    media_url: mediaUrl,
    status: "delivered",
  });

  await supabaseAdmin
    .from("contacts")
    .update({ last_contacted: new Date().toISOString() })
    .eq("id", contact.id);

  await supabaseAdmin.from("activity_log").insert({
    contact_id: contact.id,
    event_type: "replied",
  });

  if (isNewContact) {
    await triggerWelcomeAutomation(contact, chat.id);
  }
}

// Fires any active "welcome" automation rule the first time a contact messages us.
// Time-based triggers (follow_up, no_reply, birthday) need a scheduler (e.g. Supabase
// pg_cron or an external cron hitting a dedicated endpoint) since this webhook only
// runs when a message actually arrives — that's noted in the README.
async function triggerWelcomeAutomation(contact: any, chatId: string) {
  try {
    const { data: rule } = await supabaseAdmin
      .from("automation_rules")
      .select("*, templates(name, language)")
      .eq("trigger_type", "welcome")
      .eq("active", true)
      .limit(1)
      .single();

    if (!rule?.templates) return;

    const waResponse = await sendTemplateMessage(
      contact.phone,
      rule.templates.name,
      rule.templates.language || "en_US"
    );
    const waMessageId = waResponse?.messages?.[0]?.id;

    const { data: message } = await supabaseAdmin
      .from("messages")
      .insert({
        chat_id: chatId,
        contact_id: contact.id,
        wa_message_id: waMessageId,
        direction: "outbound",
        type: "template",
        content: `Template: ${rule.templates.name}`,
        template_name: rule.templates.name,
        status: "sent",
        sent_at: new Date().toISOString(),
      })
      .select()
      .single();

    await supabaseAdmin.from("activity_log").insert({
      contact_id: contact.id,
      message_id: message?.id,
      template_id: rule.template_id,
      event_type: "sent",
    });
  } catch (err) {
    // Don't let a broken automation rule break webhook processing
    console.error("Welcome automation failed:", err);
  }
}

// Meta's media URLs expire within minutes, so we download the bytes and
// re-host them permanently in the Supabase "media" storage bucket.
async function downloadAndStoreMedia(
  mediaId: string | undefined,
  type: string,
  filename?: string
): Promise<string | null> {
  if (!mediaId) return null;
  try {
    const { buffer, mimeType } = await downloadMedia(mediaId);
    const ext = mimeType.split("/")[1]?.split(";")[0] || "bin";
    const path = `inbound/${mediaId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("media")
      .upload(path, buffer, { contentType: mimeType, upsert: true });
    if (uploadError) throw uploadError;

    const { data: publicUrl } = supabaseAdmin.storage.from("media").getPublicUrl(path);

    await supabaseAdmin.from("media").insert({
      type,
      file_name: filename || path.split("/").pop(),
      url: publicUrl.publicUrl,
      size_bytes: buffer.byteLength,
    });

    return publicUrl.publicUrl;
  } catch (err) {
    console.error("Failed to download/store inbound media:", err);
    return null;
  }
}

async function handleStatusUpdate(status: any) {
  const waMessageId = status.id; // matches wa_message_id we stored on send
  const newStatus = status.status; // sent | delivered | read | failed

  const updateData: any = { status: newStatus };
  if (newStatus === "delivered") updateData.delivered_at = new Date().toISOString();
  if (newStatus === "read") updateData.read_at = new Date().toISOString();
  if (newStatus === "failed") {
    updateData.error_message = status.errors?.[0]?.title || "Failed to deliver";
  }

  const { data: message } = await supabaseAdmin
    .from("messages")
    .update(updateData)
    .eq("wa_message_id", waMessageId)
    .select()
    .single();

  if (message) {
    await supabaseAdmin.from("activity_log").insert({
      contact_id: message.contact_id,
      message_id: message.id,
      event_type: newStatus,
      error_message: updateData.error_message || null,
    });
  }
}
