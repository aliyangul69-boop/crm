import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { sendTemplateMessage } from "@/lib/whatsapp";

// POST /api/campaigns/:id/tick
// Sends AT MOST ONE queued recipient, then returns how long the caller
// should wait before calling again. This is intentionally called
// repeatedly (from the Bulk Messaging page) rather than looping server-side,
// since serverless functions can't reliably sleep for minutes at a time.
//
// Retry policy: up to `max_attempts` (default 3) with exponential backoff
// (30s, 60s, 120s...) before a recipient is marked permanently_failed.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from("campaigns")
      .select("*, templates(name, language)")
      .eq("id", params.id)
      .single();
    if (campaignError) throw campaignError;

    if (campaign.status !== "running") {
      return NextResponse.json({ done: true, reason: campaign.status });
    }

    const nowIso = new Date().toISOString();

    // Any recipient due to be (re)sent right now?
    const { data: due, error: dueError } = await supabaseAdmin
      .from("campaign_messages")
      .select("*")
      .eq("campaign_id", campaign.id)
      .eq("status", "queued")
      .lte("next_attempt_at", nowIso)
      .order("created_at", { ascending: true })
      .limit(1);
    if (dueError) throw dueError;

    if (!due?.length) {
      // Nothing due right now — is there anything still pending at all
      // (e.g. waiting out a retry backoff), or are we fully done?
      const { data: pending } = await supabaseAdmin
        .from("campaign_messages")
        .select("next_attempt_at")
        .eq("campaign_id", campaign.id)
        .eq("status", "queued")
        .order("next_attempt_at", { ascending: true })
        .limit(1);

      if (pending?.length) {
        const waitMs = Math.max(
          1000,
          new Date(pending[0].next_attempt_at).getTime() - Date.now()
        );
        return NextResponse.json({ done: false, sent: false, waitMs });
      }

      // Nothing left at all -> campaign complete
      await supabaseAdmin.from("campaigns").update({ status: "completed" }).eq("id", campaign.id);
      return NextResponse.json({ done: true, reason: "completed" });
    }

    const recipient = due[0];

    try {
      const waResponse = await sendTemplateMessage(
        recipient.phone,
        campaign.templates.name,
        campaign.templates.language || "en_US"
      );
      const waMessageId = waResponse?.messages?.[0]?.id;

      // Find/create chat so it shows up in the Chats inbox like any other message
      let { data: chat } = await supabaseAdmin
        .from("chats")
        .select("id")
        .eq("contact_id", recipient.contact_id)
        .single();
      if (!chat) {
        const { data: newChat } = await supabaseAdmin
          .from("chats")
          .insert({ contact_id: recipient.contact_id })
          .select()
          .single();
        chat = newChat;
      }

      const { data: message } = await supabaseAdmin
        .from("messages")
        .insert({
          chat_id: chat!.id,
          contact_id: recipient.contact_id,
          wa_message_id: waMessageId,
          direction: "outbound",
          type: "template",
          content: `Template: ${campaign.templates.name}`,
          template_name: campaign.templates.name,
          status: "sent",
          sent_at: new Date().toISOString(),
        })
        .select()
        .single();

      await supabaseAdmin
        .from("campaign_messages")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          message_id: message?.id,
          attempts: recipient.attempts + 1,
        })
        .eq("id", recipient.id);

      await supabaseAdmin
        .from("campaigns")
        .update({ sent_count: campaign.sent_count + 1 })
        .eq("id", campaign.id);

      await supabaseAdmin.from("activity_log").insert({
        contact_id: recipient.contact_id,
        message_id: message?.id,
        template_id: campaign.template_id,
        event_type: "sent",
      });
    } catch (sendErr: any) {
      const attempts = recipient.attempts + 1;
      const maxAttempts = recipient.max_attempts || 3;
      const permanentlyFailed = attempts >= maxAttempts;
      const backoffSeconds = 30 * Math.pow(2, attempts - 1); // 30s, 60s, 120s...

      await supabaseAdmin
        .from("campaign_messages")
        .update({
          status: permanentlyFailed ? "permanently_failed" : "queued",
          attempts,
          last_error: sendErr.message?.slice(0, 500),
          next_attempt_at: permanentlyFailed
            ? recipient.next_attempt_at
            : new Date(Date.now() + backoffSeconds * 1000).toISOString(),
        })
        .eq("id", recipient.id);

      if (permanentlyFailed) {
        await supabaseAdmin
          .from("campaigns")
          .update({ failed_count: campaign.failed_count + 1 })
          .eq("id", campaign.id);

        await supabaseAdmin.from("activity_log").insert({
          contact_id: recipient.contact_id,
          template_id: campaign.template_id,
          event_type: "failed",
          error_message: sendErr.message?.slice(0, 500),
        });
      }
    }

    // Randomized human-like delay before the NEXT send
    const min = campaign.min_delay_seconds ?? 3;
    const max = campaign.max_delay_seconds ?? 8;
    const delaySeconds = min + Math.random() * Math.max(0, max - min);

    const { count: remaining } = await supabaseAdmin
      .from("campaign_messages")
      .select("*", { count: "exact", head: true })
      .eq("campaign_id", campaign.id)
      .eq("status", "queued");

    return NextResponse.json({
      done: false,
      sent: true,
      remaining: remaining || 0,
      delayMs: Math.round(delaySeconds * 1000),
    });
  } catch (err: any) {
    console.error("Campaign tick error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
