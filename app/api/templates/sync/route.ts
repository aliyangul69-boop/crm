import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { fetchTemplates } from "@/lib/whatsapp";

// POST /api/templates/sync — pulls latest templates from Meta into Supabase
export async function POST() {
  try {
    const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID!;
    const data = await fetchTemplates(wabaId);

    if (data.error) throw new Error(data.error.message);

    for (const t of data.data || []) {
      const bodyComponent = t.components?.find((c: any) => c.type === "BODY");
      const headerComponent = t.components?.find((c: any) => c.type === "HEADER");
      const footerComponent = t.components?.find((c: any) => c.type === "FOOTER");
      const buttonsComponent = t.components?.find((c: any) => c.type === "BUTTONS");

      await supabaseAdmin.from("templates").upsert(
        {
          wa_template_id: t.id,
          name: t.name,
          category: t.category,
          language: t.language,
          status: t.status,
          body: bodyComponent?.text || null,
          header: headerComponent?.text || null,
          footer: footerComponent?.text || null,
          buttons: buttonsComponent?.buttons || null,
          synced_at: new Date().toISOString(),
        },
        { onConflict: "wa_template_id" }
      );
    }

    return NextResponse.json({ success: true, count: data.data?.length || 0 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
