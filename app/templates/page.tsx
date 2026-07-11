"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Loader2, FileText, CheckCircle2, Clock, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import type { Template } from "@/lib/types";

const STATUS_STYLE: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-accent-mint",
  PENDING: "bg-amber-50 text-accent-amber",
  REJECTED: "bg-rose-50 text-accent-rose",
};
const STATUS_ICON: Record<string, any> = { APPROVED: CheckCircle2, PENDING: Clock, REJECTED: XCircle };

export default function TemplatesPage() {
  const { show } = useToast();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<string>("ALL");

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("templates")
      .select("*")
      .order("synced_at", { ascending: false });
    if (error) show("error", error.message);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await fetch("/api/templates/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      show("success", `Synced ${data.count} template(s) from Meta`);
      load();
    } catch (err: any) {
      show("error", err.message || "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  const filtered = filter === "ALL" ? templates : templates.filter((t) => t.status === filter);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Templates</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            Message templates approved by Meta for outbound & bulk sending
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
        >
          {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          Sync from Meta
        </button>
      </div>

      <div className="mb-4 flex gap-1.5">
        {["ALL", "APPROVED", "PENDING", "REJECTED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${
              filter === s ? "bg-brand-500 text-white" : "border border-border bg-surface text-ink-500"
            }`}
          >
            {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-ink-300">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl2 border border-dashed border-border bg-surface py-16 text-center text-[13px] text-ink-300">
          {templates.length === 0
            ? "No templates yet — click \"Sync from Meta\" to pull your approved templates."
            : "No templates match this filter"}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => {
            const StatusIcon = STATUS_ICON[t.status] || FileText;
            return (
              <div
                key={t.id}
                className="rounded-xl2 border border-border bg-surface p-5 shadow-card transition-shadow hover:shadow-cardHover"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[14px] font-semibold text-ink-900">{t.name}</p>
                    <p className="mt-0.5 text-[11.5px] text-ink-300">
                      {t.category || "—"} · {t.language}
                    </p>
                  </div>
                  <span
                    className={`flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold ${STATUS_STYLE[t.status]}`}
                  >
                    <StatusIcon size={11} /> {t.status}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 rounded-lg bg-canvas p-3 text-[12.5px] text-ink-700">
                  {t.header && <p className="font-semibold">{t.header}</p>}
                  <p className="line-clamp-4 whitespace-pre-wrap">{t.body || "No body content"}</p>
                  {t.footer && <p className="text-ink-300">{t.footer}</p>}
                </div>

                {Array.isArray(t.buttons) && t.buttons.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t.buttons.map((b: any, i: number) => (
                      <span
                        key={i}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-ink-500"
                      >
                        {b.text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
