"use client";

import { useEffect, useRef, useState } from "react";
import { Upload, Loader2, Trash2, FileText, Music, Video as VideoIcon, Image as ImageIcon } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import type { MediaItem } from "@/lib/types";

const TYPE_ICON: Record<string, any> = {
  image: ImageIcon,
  video: VideoIcon,
  audio: Music,
  document: FileText,
};

export default function MediaPage() {
  const { show } = useToast();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("media")
      .select("*")
      .order("uploaded_at", { ascending: false });
    if (error) show("error", error.message);
    setItems((data as MediaItem[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function uploadFiles(files: FileList | File[]) {
    setUploading(true);
    let successCount = 0;
    for (const file of Array.from(files)) {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/media/upload", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        successCount++;
      } catch (err: any) {
        show("error", `${file.name}: ${err.message}`);
      }
    }
    setUploading(false);
    if (successCount) show("success", `Uploaded ${successCount} file(s)`);
    load();
  }

  async function handleDelete(item: MediaItem) {
    if (!confirm(`Delete ${item.file_name}?`)) return;
    const res = await fetch(`/api/media/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      show("success", "Deleted");
      load();
    } else {
      show("error", "Failed to delete");
    }
  }

  const filtered = filter === "all" ? items : items.filter((i) => i.type === filter);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Media Library</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            Files uploaded here, or received from contacts, are hosted permanently for sending
          </p>
        </div>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
        >
          {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
          Upload
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && uploadFiles(e.target.files)}
        />
      </div>

      <div className="mb-4 flex gap-1.5">
        {["all", "image", "video", "audio", "document"].map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium capitalize ${
              filter === t ? "bg-brand-500 text-white" : "border border-border bg-surface text-ink-500"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl2 border-2 border-dashed p-4 transition-colors ${
          dragOver ? "border-brand-400 bg-brand-50" : "border-border"
        }`}
      >
        {loading ? (
          <div className="flex items-center justify-center py-16 text-ink-300">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-[13px] text-ink-300">
            Drag & drop files here, or click Upload
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {filtered.map((item) => (
              <MediaCard key={item.id} item={item} onDelete={() => handleDelete(item)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MediaCard({ item, onDelete }: { item: MediaItem; onDelete: () => void }) {
  const Icon = TYPE_ICON[item.type] || FileText;
  return (
    <div className="group relative overflow-hidden rounded-xl2 border border-border bg-surface shadow-card">
      <div className="flex h-32 items-center justify-center bg-canvas">
        {item.type === "image" ? (
          <img src={item.url} alt={item.file_name || ""} className="h-full w-full object-cover" />
        ) : item.type === "video" ? (
          <video src={item.url} className="h-full w-full object-cover" />
        ) : (
          <Icon size={28} className="text-ink-300" />
        )}
      </div>
      <div className="p-2.5">
        <p className="truncate text-[11.5px] font-medium text-ink-900">{item.file_name}</p>
        <p className="text-[10.5px] text-ink-300">{formatSize(item.size_bytes)}</p>
      </div>
      <button
        onClick={onDelete}
        className="absolute right-1.5 top-1.5 rounded-lg bg-ink-900/60 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
