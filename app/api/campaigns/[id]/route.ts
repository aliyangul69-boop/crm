import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/campaigns/:id — campaign + its recipient queue
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { data: campaign, error } = await supabaseAdmin
    .from("campaigns")
    .select("*, templates(name, category, body)")
    .eq("id", params.id)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });

  const { data: recipients } = await supabaseAdmin
    .from("campaign_messages")
    .select("*, contacts(name, phone)")
    .eq("campaign_id", params.id)
    .order("created_at", { ascending: true });

  return NextResponse.json({ campaign, recipients: recipients || [] });
}

// PATCH /api/campaigns/:id — body: { status: 'paused' | 'running' | 'draft' }
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { status } = await req.json();
    if (!["paused", "running", "draft"].includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin
      .from("campaigns")
      .update({ status })
      .eq("id", params.id)
      .select()
      .single();
    if (error) throw error;
    return NextResponse.json({ success: true, campaign: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// DELETE /api/campaigns/:id — remove a draft campaign
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await supabaseAdmin.from("campaigns").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
