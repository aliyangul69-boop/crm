"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  MessageSquare,
  Send,
  CheckCheck,
  Eye,
  XCircle,
  Clock,
  MessageCircleReply,
  Loader2,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { supabase } from "@/lib/supabase";
import type { ActivityLogEntry, Campaign } from "@/lib/types";

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    contacts: 0,
    chats: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    pending: 0,
    replied: 0,
  });
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activity, setActivity] = useState<ActivityLogEntry[]>([]);

  useEffect(() => {
    async function load() {
      setLoading(true);

      const count = async (table: string, filters?: (q: any) => any) => {
        let q = supabase.from(table).select("*", { count: "exact", head: true });
        if (filters) q = filters(q);
        const { count } = await q;
        return count || 0;
      };

      const [
        contacts,
        chats,
        sent,
        delivered,
        read,
        failed,
        pending,
        replied,
        campaignData,
        activityData,
      ] = await Promise.all([
        count("contacts"),
        count("chats"),
        count("messages", (q) => q.eq("direction", "outbound")),
        count("messages", (q) => q.in("status", ["delivered", "read"])),
        count("messages", (q) => q.eq("status", "read")),
        count("messages", (q) => q.eq("status", "failed")),
        count("messages", (q) => q.eq("status", "pending")),
        count("messages", (q) => q.eq("direction", "inbound")),
        supabase
          .from("campaigns")
          .select("*, templates(name)")
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("activity_log")
          .select("*, contacts(name, phone)")
          .order("occurred_at", { ascending: false })
          .limit(6),
      ]);

      setStats({ contacts, chats, sent, delivered, read, failed, pending, replied });
      setCampaigns((campaignData.data as Campaign[]) || []);
      setActivity((activityData.data as ActivityLogEntry[]) || []);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-ink-300">
        <Loader2 size={22} className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-8 py-8">
      <div className="mb-7 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Dashboard</h1>
          <p className="mt-1 text-[13px] text-ink-500">Overview of your WhatsApp activity</p>
        </div>
        <Link
          href="/bulk"
          className="rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600"
        >
          + New Campaign
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Contacts" value={stats.contacts} icon={Users} tone="brand" />
        <StatCard label="Total Chats" value={stats.chats} icon={MessageSquare} tone="brand" />
        <StatCard label="Messages Sent" value={stats.sent} icon={Send} tone="brand" />
        <StatCard label="Delivered" value={stats.delivered} icon={CheckCheck} tone="mint" />
        <StatCard label="Read" value={stats.read} icon={Eye} tone="mint" />
        <StatCard label="Failed" value={stats.failed} icon={XCircle} tone="rose" />
        <StatCard label="Pending" value={stats.pending} icon={Clock} tone="amber" />
        <StatCard label="Replied" value={stats.replied} icon={MessageCircleReply} tone="brand" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl2 border border-border bg-surface p-5 shadow-card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-ink-900">Message Overview</h2>
            <Link href="/analytics" className="text-[12px] font-medium text-brand-500 hover:underline">
              View analytics →
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <MiniStat label="Sent" value={stats.sent} />
            <MiniStat label="Delivery rate" value={stats.sent ? `${Math.round((stats.delivered / stats.sent) * 100)}%` : "—"} />
            <MiniStat label="Read rate" value={stats.sent ? `${Math.round((stats.read / stats.sent) * 100)}%` : "—"} />
          </div>
        </div>

        <div className="rounded-xl2 border border-border bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-ink-900">Campaign Status</h2>
            <Link href="/bulk" className="text-[12px] font-medium text-brand-500 hover:underline">
              View all →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {campaigns.length === 0 ? (
              <p className="text-[12.5px] text-ink-300">No campaigns yet</p>
            ) : (
              campaigns.map((c) => {
                const pct = c.total_contacts
                  ? Math.round(((c.sent_count + c.failed_count) / c.total_contacts) * 100)
                  : 0;
                return (
                  <div key={c.id}>
                    <div className="flex justify-between text-[12.5px]">
                      <span className="font-medium text-ink-700">{c.name}</span>
                      <span className="capitalize text-ink-500">{c.status}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 rounded-xl2 border border-border bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-ink-900">Recent Activity</h2>
          <Link href="/activity" className="text-[12px] font-medium text-brand-500 hover:underline">
            View all →
          </Link>
        </div>
        <div className="mt-4 divide-y divide-border">
          {activity.length === 0 ? (
            <p className="py-3 text-[12.5px] text-ink-300">No activity yet</p>
          ) : (
            activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-3 text-[13px]">
                <span className="text-ink-700 capitalize">
                  {a.event_type} {a.contacts && `— ${a.contacts.name || a.contacts.phone}`}
                </span>
                <span className="text-ink-300">{new Date(a.occurred_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-canvas p-3 text-center">
      <p className="text-[18px] font-bold text-ink-900">{value}</p>
      <p className="mt-0.5 text-[11px] text-ink-500">{label}</p>
    </div>
  );
}
