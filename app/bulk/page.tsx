"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  Play,
  Pause,
  Loader2,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  ChevronRight,
  Upload,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import Modal from "@/components/Modal";
import type { Campaign, CampaignMessage, Contact, Template } from "@/lib/types";

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-canvas text-ink-500",
  scheduled: "bg-brand-50 text-brand-600",
  running: "bg-emerald-50 text-accent-mint",
  completed: "bg-brand-50 text-brand-600",
  paused: "bg-amber-50 text-accent-amber",
  failed: "bg-rose-50 text-accent-rose",
};

export default function BulkMessagingPage() {
  const { show } = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailCampaign, setDetailCampaign] = useState<Campaign | null>(null);

  // Tracks which campaign IDs currently have an active client-side send loop
  const runningLoops = useRef<Set<string>>(new Set());

  async function load() {
    const res = await fetch("/api/campaigns");
    const data = await res.json();
    if (res.ok) setCampaigns(data.campaigns || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel("campaigns-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "campaigns" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Drive the send loop for any campaign marked "running" (e.g. resumed
  // after a page refresh, or just started).
  useEffect(() => {
    for (const c of campaigns) {
      if (c.status === "running" && !runningLoops.current.has(c.id)) {
        runningLoops.current.add(c.id);
        driveLoop(c.id);
      }
    }
  }, [campaigns]); // eslint-disable-line react-hooks/exhaustive-deps

  const driveLoop = useCallback(async (campaignId: string) => {
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/tick`, { method: "POST" });
      const data = await res.json();

      if (data.done) {
        runningLoops.current.delete(campaignId);
        load();
        return;
      }

      const wait = data.waitMs || data.delayMs || 3000;
      setTimeout(() => driveLoop(campaignId), wait);
      if (data.sent) load();
    } catch (err) {
      // Network hiccup — back off and retry rather than killing the loop
      setTimeout(() => driveLoop(campaignId), 5000);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleStart(c: Campaign) {
    const res = await fetch(`/api/campaigns/${c.id}/start`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      show("error", data.error);
      return;
    }
    show("success", `Campaign "${c.name}" started`);
    load();
  }

  async function handlePause(c: Campaign) {
    await fetch(`/api/campaigns/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "paused" }),
    });
    show("info", `Campaign "${c.name}" paused`);
    load();
  }

  async function handleDelete(c: Campaign) {
    if (!confirm(`Delete campaign "${c.name}"?`)) return;
    const res = await fetch(`/api/campaigns/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      show("success", "Campaign deleted");
      load();
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Bulk Messaging</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            Send a template to many contacts with human-like delay & automatic retries
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600"
        >
          <Plus size={15} /> New Campaign
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-ink-300">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : campaigns.length === 0 ? (
        <div className="rounded-xl2 border border-dashed border-border bg-surface py-16 text-center text-[13px] text-ink-300">
          No campaigns yet — create one to send a template to multiple contacts at once.
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((c) => {
            const pct = c.total_contacts ? Math.round(((c.sent_count + c.failed_count) / c.total_contacts) * 100) : 0;
            return (
              <div
                key={c.id}
                className="rounded-xl2 border border-border bg-surface p-5 shadow-card"
              >
                <div className="flex items-center justify-between gap-4">
                  <button
                    onClick={() => setDetailCampaign(c)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[14px] font-semibold text-ink-900">{c.name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ${STATUS_STYLE[c.status]}`}>
                          {c.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-ink-500">
                        Template: {c.templates?.name || "—"} · {c.total_contacts} contacts · {c.min_delay_seconds}-{c.max_delay_seconds}s delay
                      </p>
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-ink-300" />
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    {["draft", "paused", "scheduled", "failed"].includes(c.status) && (
                      <button
                        onClick={() => handleStart(c)}
                        className="flex items-center gap-1 rounded-lg bg-brand-500 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-brand-600"
                      >
                        <Play size={13} /> {c.status === "paused" ? "Resume" : "Start"}
                      </button>
                    )}
                    {c.status === "running" && (
                      <button
                        onClick={() => handlePause(c)}
                        className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-[12px] font-semibold text-ink-700 hover:bg-canvas"
                      >
                        <Pause size={13} /> Pause
                      </button>
                    )}
                    {c.status !== "running" && (
                      <button
                        onClick={() => handleDelete(c)}
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-accent-rose"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center gap-4 text-[11.5px] text-ink-500">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 size={12} className="text-accent-mint" /> {c.sent_count} sent
                    </span>
                    <span className="flex items-center gap-1">
                      <XCircle size={12} className="text-accent-rose" /> {c.failed_count} failed
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={12} /> {Math.max(0, c.total_contacts - c.sent_count - c.failed_count)} remaining
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <NewCampaignModal open={modalOpen} onClose={() => setModalOpen(false)} onCreated={load} />
      <CampaignDetailModal
        campaign={detailCampaign}
        onClose={() => setDetailCampaign(null)}
      />
    </div>
  );
}

function NewCampaignModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { show } = useToast();
  const [name, setName] = useState("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [minDelay, setMinDelay] = useState(3);
  const [maxDelay, setMaxDelay] = useState(8);
  const [saving, setSaving] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setTemplateId("");
    setSelectedIds(new Set());
    setTagFilter(null);
    setMinDelay(3);
    setMaxDelay(8);

    supabase
      .from("templates")
      .select("*")
      .eq("status", "APPROVED")
      .then(({ data }) => setTemplates((data as Template[]) || []));
    loadContacts();
  }, [open]);

  function loadContacts() {
    return supabase
      .from("contacts")
      .select("*")
      .order("name")
      .then(({ data }) => setContacts((data as Contact[]) || []));
  }

  const allTags = Array.from(new Set(contacts.flatMap((c) => c.tags || [])));
  const visibleContacts = tagFilter ? contacts.filter((c) => (c.tags || []).includes(tagFilter)) : contacts;

  function toggle(id: string) {
    setSelectedIds((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedIds(new Set(visibleContacts.map((c) => c.id)));
  }

  // ---- CSV parsing ----
  function parseCsv(text: string): { phone: string; name?: string; tags: string[] }[] {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];

    const splitLine = (line: string) =>
      line.split(",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1"));

    const header = splitLine(lines[0]).map((h) => h.toLowerCase());
    let phoneIdx = header.indexOf("phone");
    let nameIdx = header.indexOf("name");
    let tagsIdx = header.indexOf("tags");
    let startRow = 1;

    if (phoneIdx === -1) {
      // No recognizable header — assume col 0 = phone, col 1 = name
      phoneIdx = 0;
      nameIdx = 1;
      tagsIdx = -1;
      startRow = 0;
    }

    const seen = new Set<string>();
    const rows: { phone: string; name?: string; tags: string[] }[] = [];

    for (let i = startRow; i < lines.length; i++) {
      const cells = splitLine(lines[i]);
      const rawPhone = cells[phoneIdx];
      if (!rawPhone) continue;
      const phone = rawPhone.replace(/[^\d+]/g, "");
      if (!phone || seen.has(phone)) continue;
      seen.add(phone);

      const name = nameIdx >= 0 ? cells[nameIdx] || undefined : undefined;
      const tags =
        tagsIdx >= 0 && cells[tagsIdx]
          ? cells[tagsIdx].split(/[|;]/).map((t) => t.trim()).filter(Boolean)
          : [];

      rows.push({ phone, name, tags });
    }
    return rows;
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvLoading(true);
    try {
      const text = await file.text();
      const rows = parseCsv(text);

      if (rows.length === 0) {
        show("error", "No valid rows found in CSV (need a 'phone' column)");
        return;
      }

      // Insert any brand-new contacts; existing ones (same phone) are left untouched
      const { error: upsertError } = await supabase.from("contacts").upsert(
        rows.map((r) => ({ phone: r.phone, name: r.name || null, tags: r.tags })),
        { onConflict: "phone", ignoreDuplicates: true }
      );
      if (upsertError) throw upsertError;

      // Fetch back every contact (new + pre-existing) matching the uploaded phones
      const phones = rows.map((r) => r.phone);
      const { data: matched, error: fetchError } = await supabase
        .from("contacts")
        .select("*")
        .in("phone", phones);
      if (fetchError) throw fetchError;

      await loadContacts();
      setSelectedIds((s) => {
        const next = new Set(s);
        (matched || []).forEach((c: Contact) => next.add(c.id));
        return next;
      });

      show("success", `${rows.length} number(s) from CSV added to recipients`);
    } catch (err: any) {
      show("error", err.message || "Failed to process CSV");
    } finally {
      setCsvLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleCreate() {
    if (!name.trim() || !templateId || selectedIds.size === 0) {
      show("error", "Name, template, and at least one contact are required");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        templateId,
        contactIds: Array.from(selectedIds),
        minDelaySeconds: minDelay,
        maxDelaySeconds: maxDelay,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      show("error", data.error);
      return;
    }
    show("success", "Campaign created — press Start when ready");
    onCreated();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="New Campaign" width="max-w-2xl">
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Campaign name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Eid Offer Blast"
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Template</label>
          {templates.length === 0 ? (
            <p className="text-[12.5px] text-ink-300">
              No approved templates yet — sync some from the Templates page first.
            </p>
          ) : (
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
            >
              <option value="">Select a template</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Min delay (seconds)</label>
            <input
              type="number"
              min={1}
              value={minDelay}
              onChange={(e) => setMinDelay(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Max delay (seconds)</label>
            <input
              type="number"
              min={1}
              value={maxDelay}
              onChange={(e) => setMaxDelay(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
            />
          </div>
        </div>
        <p className="-mt-2 text-[11.5px] text-ink-300">
          A random delay in this range is used between each send to avoid looking automated. Failed sends retry up to 3 times with increasing backoff.
        </p>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-[12.5px] font-medium text-ink-700">
              Recipients ({selectedIds.size} selected)
            </label>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={csvLoading}
                className="flex items-center gap-1 text-[11.5px] font-medium text-brand-500 hover:underline disabled:opacity-50"
              >
                {csvLoading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                Upload CSV
              </button>
              <button onClick={selectAllVisible} className="text-[11.5px] font-medium text-brand-500 hover:underline">
                Select all visible
              </button>
            </div>
          </div>
          <p className="mb-2 text-[11px] text-ink-300">
            CSV columns: <code>phone,name,tags</code> (name &amp; tags optional). Phone should include country code, e.g. 923001234567.
          </p>
          {allTags.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              <button
                onClick={() => setTagFilter(null)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  !tagFilter ? "bg-brand-500 text-white" : "border border-border text-ink-500"
                }`}
              >
                All
              </button>
              {allTags.map((t) => (
                <button
                  key={t}
                  onClick={() => setTagFilter(t)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    tagFilter === t ? "bg-brand-500 text-white" : "border border-border text-ink-500"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
            {visibleContacts.length === 0 ? (
              <p className="p-4 text-center text-[12.5px] text-ink-300">No contacts</p>
            ) : (
              visibleContacts.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2.5 border-b border-border px-3 py-2 last:border-0 hover:bg-canvas"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(c.id)}
                    onChange={() => toggle(c.id)}
                    className="h-3.5 w-3.5 accent-brand-500"
                  />
                  <span className="text-[13px] text-ink-900">{c.name || c.phone}</span>
                  <span className="text-[11.5px] text-ink-300">{c.phone}</span>
                </label>
              ))
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Create Campaign
          </button>
        </div>
      </div>
    </Modal>
  );
}

function CampaignDetailModal({ campaign, onClose }: { campaign: Campaign | null; onClose: () => void }) {
  const [recipients, setRecipients] = useState<CampaignMessage[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!campaign) return;
    setLoading(true);
    fetch(`/api/campaigns/${campaign.id}`)
      .then((r) => r.json())
      .then((d) => setRecipients(d.recipients || []))
      .finally(() => setLoading(false));

    const channel = supabase
      .channel(`campaign-${campaign.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "campaign_messages", filter: `campaign_id=eq.${campaign.id}` },
        () => {
          fetch(`/api/campaigns/${campaign.id}`)
            .then((r) => r.json())
            .then((d) => setRecipients(d.recipients || []));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [campaign?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!campaign) return null;

  const recStatusStyle: Record<string, string> = {
    queued: "bg-amber-50 text-accent-amber",
    sent: "bg-emerald-50 text-accent-mint",
    permanently_failed: "bg-rose-50 text-accent-rose",
  };

  return (
    <Modal open={!!campaign} onClose={onClose} title={campaign.name} width="max-w-xl">
      {loading ? (
        <div className="flex items-center justify-center py-10 text-ink-300">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : (
        <div className="max-h-[55vh] space-y-1.5 overflow-y-auto">
          {recipients.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-ink-900">
                  {r.contacts?.name || r.phone}
                </p>
                <p className="text-[11.5px] text-ink-300">
                  {r.phone}
                  {r.attempts > 0 && ` · attempt ${r.attempts}/${r.max_attempts}`}
                  {r.last_error && r.status !== "sent" && ` · ${r.last_error}`}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ${recStatusStyle[r.status]}`}>
                {r.status.replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
