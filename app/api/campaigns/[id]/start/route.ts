import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

// POST /api/campaigns/:id/start
// Builds the per-recipient queue (idempotent — safe to call again after a pause)
// and flips the campaign to "running". Actual sending happens via repeated
// calls to /tick (see the Bulk Messaging page, which drives the loop).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from("campaigns")
      .select("*")
      .eq("id", params.id)
      .single();
    if (campaignError) throw campaignError;

    if (!["draft", "paused", "scheduled", "failed"].includes(campaign.status)) {
      return NextResponse.json(
        { error: `Campaign is already ${campaign.status}` },
        { status: 400 }
      );
    }

    // Only build the queue the first time (draft -> running)
    const { count: existingCount } = await supabaseAdmin
      .from("campaign_messages")
      .select("*", { count: "exact", head: true })
      .eq("campaign_id", campaign.id);

    if (!existingCount) {
      const { data: contacts, error: contactsError } = await supabaseAdmin
        .from("contacts")
        .select("id, phone")
        .in("id", campaign.contact_ids);
      if (contactsError) throw contactsError;

      const rows = contacts.map((c) => ({
        campaign_id: campaign.id,
        contact_id: c.id,
        phone: c.phone,
        status: "queued" as const,
        next_attempt_at: new Date().toISOString(),
      }));

      if (rows.length) {
        const { error: insertError } = await supabaseAdmin.from("campaign_messages").insert(rows);
        if (insertError) throw insertError;
      }
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("campaigns")
      .update({ status: "running" })
      .eq("id", campaign.id)
      .select()
      .single();
    if (updateError) throw updateError;

    return NextResponse.json({ success: true, campaign: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
