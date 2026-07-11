import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/campaigns — list all campaigns with template info
export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("campaigns")
    .select("*, templates(name, category)")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ campaigns: data });
}

// POST /api/campaigns — create a new campaign (draft, not started)
// body: { name, templateId, contactIds, minDelaySeconds, maxDelaySeconds, scheduledAt? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, templateId, contactIds, minDelaySeconds, maxDelaySeconds, scheduledAt } = body;

    if (!name || !templateId || !contactIds?.length) {
      return NextResponse.json(
        { error: "name, templateId and at least one contact are required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("campaigns")
      .insert({
        name,
        template_id: templateId,
        contact_ids: contactIds,
        min_delay_seconds: minDelaySeconds ?? 3,
        max_delay_seconds: maxDelaySeconds ?? 8,
        total_contacts: contactIds.length,
        status: scheduledAt ? "scheduled" : "draft",
        scheduled_at: scheduledAt || null,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, campaign: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
