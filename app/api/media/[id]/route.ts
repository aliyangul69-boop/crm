import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { data: media, error: fetchError } = await supabaseAdmin
      .from("media")
      .select("url")
      .eq("id", params.id)
      .single();
    if (fetchError) throw fetchError;

    if (media?.url) {
      const path = media.url.split("/storage/v1/object/public/media/")[1];
      if (path) await supabaseAdmin.storage.from("media").remove([path]);
    }

    const { error } = await supabaseAdmin.from("media").delete().eq("id", params.id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
