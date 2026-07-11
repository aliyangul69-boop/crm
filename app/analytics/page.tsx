"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import { supabase } from "@/lib/supabase";
import StatCard from "@/components/StatCard";
import { Send, CheckCheck, Eye, XCircle } from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  sent: "#3B6FE0",
  delivered: "#0E9F6E",
  read: "#20449E",
  failed: "#E11D48",
  pending: "#D97706",
};

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [dailyVolume, setDailyVolume] = useState<{ date: string; sent: number; received: number }[]>([]);
  const [statusBreakdown, setStatusBreakdown] = useState<{ name: string; value: number }[]>([]);
  const [topTemplates, setTopTemplates] = useState<{ name: string; count: number }[]>([]);
  const [totals, setTotals] = useState({ sent: 0, delivered: 0, read: 0, failed: 0 });

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data: messages } = await supabase
        .from("messages")
        .select("direction, status, type, template_name, created_at")
        .order("created_at", { ascending: true });

      const rows = messages || [];

      // Daily volume for the last 14 days
      const byDay: Record<string, { sent: number; received: number }> = {};
      const now = new Date();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        byDay[d.toISOString().slice(0, 10)] = { sent: 0, received: 0 };
      }
      rows.forEach((m: any) => {
        const day = m.created_at.slice(0, 10);
        if (byDay[day]) {
          if (m.direction === "outbound") byDay[day].sent++;
          else byDay[day].received++;
        }
      });
      setDailyVolume(
        Object.entries(byDay).map(([date, v]) => ({
          date: new Date(date).toLocaleDateString([], { month: "short", day: "numeric" }),
          ...v,
        }))
      );

      // Status breakdown (outbound only)
      const statusCounts: Record<string, number> = {};
      rows
        .filter((m: any) => m.direction === "outbound")
        .forEach((m: any) => {
          statusCounts[m.status] = (statusCounts[m.status] || 0) + 1;
        });
      setStatusBreakdown(Object.entries(statusCounts).map(([name, value]) => ({ name, value })));

      setTotals({
        sent: rows.filter((m: any) => m.direction === "outbound").length,
        delivered: rows.filter((m: any) => ["delivered", "read"].includes(m.status)).length,
        read: rows.filter((m: any) => m.status === "read").length,
        failed: rows.filter((m: any) => m.status === "failed").length,
      });

      // Top templates used
      const templateCounts: Record<string, number> = {};
      rows
        .filter((m: any) => m.type === "template" && m.template_name)
        .forEach((m: any) => {
          templateCounts[m.template_name] = (templateCounts[m.template_name] || 0) + 1;
        });
      setTopTemplates(
        Object.entries(templateCounts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6)
      );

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
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="mb-6">
        <h1 className="text-[22px] font-bold text-ink-900">Analytics</h1>
        <p className="mt-1 text-[13px] text-ink-500">Message performance over time</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Sent" value={totals.sent} icon={Send} tone="brand" />
        <StatCard label="Delivered" value={totals.delivered} icon={CheckCheck} tone="mint" />
        <StatCard label="Read" value={totals.read} icon={Eye} tone="mint" />
        <StatCard label="Failed" value={totals.failed} icon={XCircle} tone="rose" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl2 border border-border bg-surface p-5 shadow-card lg:col-span-2">
          <h2 className="text-[14px] font-semibold text-ink-900">Message Volume (last 14 days)</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyVolume}>
                <defs>
                  <linearGradient id="sentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B6FE0" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3B6FE0" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="recvGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0E9F6E" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0E9F6E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EC" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#A2A7B0" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#A2A7B0" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="sent" stroke="#3B6FE0" fill="url(#sentGrad)" strokeWidth={2} name="Sent" />
                <Area type="monotone" dataKey="received" stroke="#0E9F6E" fill="url(#recvGrad)" strokeWidth={2} name="Received" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl2 border border-border bg-surface p-5 shadow-card">
          <h2 className="text-[14px] font-semibold text-ink-900">Outbound Status</h2>
          <div className="mt-4 h-48">
            {statusBreakdown.length === 0 ? (
              <p className="flex h-full items-center justify-center text-[12.5px] text-ink-300">No data yet</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusBreakdown} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2}>
                    {statusBreakdown.map((entry, i) => (
                      <Cell key={i} fill={STATUS_COLORS[entry.name] || "#A2A7B0"} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            {statusBreakdown.map((s) => (
              <div key={s.name} className="flex items-center gap-1.5 text-[11.5px] text-ink-500">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: STATUS_COLORS[s.name] || "#A2A7B0" }}
                />
                <span className="capitalize">{s.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl2 border border-border bg-surface p-5 shadow-card">
        <h2 className="text-[14px] font-semibold text-ink-900">Most Used Templates</h2>
        <div className="mt-4 h-56">
          {topTemplates.length === 0 ? (
            <p className="flex h-full items-center justify-center text-[12.5px] text-ink-300">
              No template sends yet
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topTemplates} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EC" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#A2A7B0" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11.5, fill: "#3C4049" }}
                  axisLine={false}
                  tickLine={false}
                  width={140}
                />
                <Tooltip />
                <Bar dataKey="count" fill="#3B6FE0" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
