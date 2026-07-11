import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

const TYPE_BY_MIME = (mime: string): "image" | "video" | "audio" | "document" => {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
};

// POST /api/media/upload — multipart/form-data with a "file" field
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const MAX_BYTES = 16 * 1024 * 1024; // 16MB — WhatsApp's own media ceiling for most types
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File exceeds 16MB limit" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = file.type || "application/octet-stream";
    const type = TYPE_BY_MIME(mimeType);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `uploads/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from("media")
      .upload(path, buffer, { contentType: mimeType, upsert: false });

    if (uploadError) throw uploadError;

    const { data: publicUrl } = supabaseAdmin.storage.from("media").getPublicUrl(path);

    const { data: mediaRow, error: dbError } = await supabaseAdmin
      .from("media")
      .insert({
        type,
        file_name: file.name,
        url: publicUrl.publicUrl,
        size_bytes: file.size,
      })
      .select()
      .single();

    if (dbError) throw dbError;

    return NextResponse.json({ success: true, media: mediaRow });
  } catch (err: any) {
    console.error("Media upload error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
