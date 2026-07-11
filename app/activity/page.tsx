"use client";

import { useEffect, useState } from "react";
import { Loader2, CheckCircle2, Eye, MessageCircleReply, XCircle, Send } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import type { ActivityLogEntry } from "@/lib/types";

const EVENT_STYLE: Record<string, { icon: any; tone: string; label: string }> = {
  sent: { icon: Send, tone: "text-brand-500 bg-brand-50", label: "Sent" },
  delivered: { icon: CheckCircle2, tone: "text-accent-mint bg-emerald-50", label: "Delivered" },
  read: { icon: Eye, tone: "text-accent-mint bg-emerald-50", label: "Read" },
  replied: { icon: MessageCircleReply, tone: "text-brand-500 bg-brand-50", label: "Replied" },
  failed: { icon: XCircle, tone: "text-accent-rose bg-rose-50", label: "Failed" },
};

export default function ActivityPage() {
  const { show } = useToast();
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("activity_log")
      .select("*, contacts(name, phone)")
      .order("occurred_at", { ascending: false })
      .limit(200);
    if (error) show("error", error.message);
    setEntries((data as ActivityLogEntry[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel("activity-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_log" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = filter === "all" ? entries : entries.filter((e) => e.event_type === filter);

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <div className="mb-6">
        <h1 className="text-[22px] font-bold text-ink-900">Activity Log</h1>
        <p className="mt-1 text-[13px] text-ink-500">Every send, delivery, read, reply, and failure</p>
      </div>

      <div className="mb-4 flex gap-1.5">
        {["all", "sent", "delivered", "read", "replied", "failed"].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium capitalize ${
              filter === f ? "bg-brand-500 text-white" : "border border-border bg-surface text-ink-500"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl2 border border-border bg-surface shadow-card">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-ink-300">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-[13px] text-ink-300">No activity yet</div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((e) => {
              const style = EVENT_STYLE[e.event_type];
              const Icon = style.icon;
              return (
                <div key={e.id} className="flex items-center gap-3 px-5 py-3">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.tone}`}>
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-ink-900">
                      <span className="font-medium">{style.label}</span>
                      {e.contacts && ` — ${e.contacts.name || e.contacts.phone}`}
                      {e.error_message && (
                        <span className="text-accent-rose"> ({e.error_message})</span>
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11.5px] text-ink-300">
                    {new Date(e.occurred_at).toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
