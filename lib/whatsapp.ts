// Thin wrapper around WhatsApp Cloud API
const WA_TOKEN = process.env.WHATSAPP_TOKEN!;
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID!;
const BASE_URL = `https://graph.facebook.com/v20.0/${PHONE_ID}`;

async function waFetch(path: string, body: any) {
  const res = await fetch(`${BASE_URL}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${WA_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || "WhatsApp API error");
  }
  return data;
}

export async function sendTextMessage(to: string, text: string) {
  return waFetch("messages", {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: text },
  });
}

export async function sendTemplateMessage(
  to: string,
  templateName: string,
  languageCode: string,
  components?: any[]
) {
  return waFetch("messages", {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      components: components || [],
    },
  });
}

export async function sendMediaMessage(
  to: string,
  type: "image" | "video" | "audio" | "document",
  link: string,
  caption?: string
) {
  return waFetch("messages", {
    messaging_product: "whatsapp",
    to,
    type,
    [type]: { link, ...(caption ? { caption } : {}) },
  });
}

export async function markAsRead(waMessageId: string) {
  return waFetch("messages", {
    messaging_product: "whatsapp",
    status: "read",
    message_id: waMessageId,
  });
}

// Fetch approved templates from Meta
export async function fetchTemplates(wabaId: string) {
  const res = await fetch(
    `https://graph.facebook.com/v20.0/${wabaId}/message_templates?limit=200`,
    { headers: { Authorization: `Bearer ${WA_TOKEN}` } }
  );
  return res.json();
}

// Resolve a WhatsApp media id -> temporary CDN URL, then download the bytes.
// Meta's media URLs expire after a few minutes, so callers should immediately
// re-upload the bytes somewhere permanent (e.g. Supabase Storage).
export async function downloadMedia(mediaId: string): Promise<{
  buffer: Buffer;
  mimeType: string;
}> {
  const metaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${WA_TOKEN}` },
  });
  const meta = await metaRes.json();
  if (!meta.url) throw new Error(meta?.error?.message || "Could not resolve media URL");

  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${WA_TOKEN}` },
  });
  const arrayBuffer = await fileRes.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType: meta.mime_type || fileRes.headers.get("content-type") || "application/octet-stream",
  };
}
