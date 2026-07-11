"use client";

import { useEffect, useState } from "react";
import { Plus, Loader2, Zap, Trash2, Pencil } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import Modal from "@/components/Modal";
import type { AutomationRule, Template } from "@/lib/types";

const TRIGGER_LABEL: Record<string, string> = {
  welcome: "Welcome message (first contact)",
  follow_up: "Follow-up after delay",
  no_reply: "No reply follow-up",
  birthday: "Birthday greeting",
  custom: "Custom condition",
};

export default function AutomationPage() {
  const { show } = useToast();
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AutomationRule | null>(null);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("automation_rules")
      .select("*, templates(name)")
      .order("created_at", { ascending: false });
    if (error) show("error", error.message);
    setRules((data as AutomationRule[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleActive(rule: AutomationRule) {
    await supabase.from("automation_rules").update({ active: !rule.active }).eq("id", rule.id);
    load();
  }

  async function handleDelete(rule: AutomationRule) {
    if (!confirm(`Delete rule "${rule.name}"?`)) return;
    await supabase.from("automation_rules").delete().eq("id", rule.id);
    show("success", "Rule deleted");
    load();
  }

  return (
    <div className="mx-auto max-w-5xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Automation</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            Auto-send a template when a trigger condition is met
          </p>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600"
        >
          <Plus size={15} /> New Rule
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-ink-300">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : rules.length === 0 ? (
        <div className="rounded-xl2 border border-dashed border-border bg-surface py-16 text-center text-[13px] text-ink-300">
          No automation rules yet
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl2 border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-500">
                  <Zap size={16} />
                </div>
                <div>
                  <p className="text-[13.5px] font-semibold text-ink-900">{r.name}</p>
                  <p className="text-[12px] text-ink-500">
                    {TRIGGER_LABEL[r.trigger_type]}
                    {r.delay_hours > 0 && ` · ${r.delay_hours}h delay`}
                    {r.templates?.name && ` · sends "${r.templates.name}"`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleActive(r)}
                  className={`relative h-6 w-11 rounded-full transition-colors ${r.active ? "bg-brand-500" : "bg-border"}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      r.active ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
                <button
                  onClick={() => {
                    setEditing(r);
                    setModalOpen(true);
                  }}
                  className="rounded-lg p-1.5 text-ink-400 hover:bg-canvas hover:text-ink-900"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => handleDelete(r)}
                  className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-accent-rose"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <RuleModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        rule={editing}
        onSaved={() => {
          setModalOpen(false);
          load();
        }}
      />
    </div>
  );
}

function RuleModal({
  open,
  onClose,
  rule,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  rule: AutomationRule | null;
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState<AutomationRule["trigger_type"]>("welcome");
  const [delayHours, setDelayHours] = useState(0);
  const [templateId, setTemplateId] = useState("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(rule?.name || "");
    setTriggerType(rule?.trigger_type || "welcome");
    setDelayHours(rule?.delay_hours || 0);
    setTemplateId(rule?.template_id || "");
    supabase
      .from("templates")
      .select("*")
      .eq("status", "APPROVED")
      .then(({ data }) => setTemplates((data as Template[]) || []));
  }, [open, rule]);

  async function handleSave() {
    if (!name.trim() || !templateId) {
      show("error", "Name and template are required");
      return;
    }
    setSaving(true);
    const payload = {
      name: name.trim(),
      trigger_type: triggerType,
      delay_hours: delayHours,
      template_id: templateId,
    };
    const { error } = rule
      ? await supabase.from("automation_rules").update(payload).eq("id", rule.id)
      : await supabase.from("automation_rules").insert(payload);
    setSaving(false);
    if (error) {
      show("error", error.message);
    } else {
      show("success", rule ? "Rule updated" : "Rule created");
      onSaved();
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={rule ? "Edit Rule" : "New Automation Rule"}>
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Rule name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Welcome new contacts"
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Trigger</label>
          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
          >
            {Object.entries(TRIGGER_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Delay (hours)</label>
          <input
            type="number"
            min={0}
            value={delayHours}
            onChange={(e) => setDelayHours(Number(e.target.value))}
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-[13px] outline-none focus:border-brand-400"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Template to send</label>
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
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-[13px] font-medium text-ink-700 hover:bg-canvas"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
