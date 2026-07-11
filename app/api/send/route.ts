import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { sendTextMessage, sendTemplateMessage, sendMediaMessage } from "@/lib/whatsapp";

// POST /api/send
// body: { contactId, chatId, phone, type: 'text'|'template'|'image'|'video'|'document', text?, templateName?, languageCode?, mediaUrl? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { contactId, chatId, phone, type, text, templateName, languageCode, mediaUrl } = body;

    if (!phone || !type) {
      return NextResponse.json({ error: "phone and type are required" }, { status: 400 });
    }

    let waResponse;
    let content = text || null;

    if (type === "text") {
      waResponse = await sendTextMessage(phone, text);
    } else if (type === "template") {
      waResponse = await sendTemplateMessage(phone, templateName, languageCode || "en_US");
      content = `Template: ${templateName}`;
    } else if (["image", "video", "document", "audio"].includes(type)) {
      waResponse = await sendMediaMessage(phone, type, mediaUrl, text);
    } else {
      return NextResponse.json({ error: "Unsupported type" }, { status: 400 });
    }

    const waMessageId = waResponse?.messages?.[0]?.id;

    const { data: message, error } = await supabaseAdmin
      .from("messages")
      .insert({
        chat_id: chatId,
        contact_id: contactId,
        wa_message_id: waMessageId,
        direction: "outbound",
        type,
        content,
        media_url: mediaUrl || null,
        template_name: type === "template" ? templateName : null,
        status: "sent",
        sent_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;

    await supabaseAdmin.from("activity_log").insert({
      contact_id: contactId,
      message_id: message.id,
      event_type: "sent",
    });

    return NextResponse.json({ success: true, message });
  } catch (err: any) {
    console.error("Send error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
