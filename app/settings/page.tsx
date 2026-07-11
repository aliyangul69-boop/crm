"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Info } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import type { Settings } from "@/lib/types";

export default function SettingsPage() {
  const { show } = useToast();
  const [settings, setSettings] = useState<Partial<Settings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("settings")
      .select("*")
      .eq("id", 1)
      .single()
      .then(({ data }) => {
        setSettings(data || {});
        setLoading(false);
      });
  }, []);

  async function handleSave() {
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .upsert({ id: 1, ...settings, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) show("error", error.message);
    else show("success", "Settings saved");
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-ink-300">
        <Loader2 size={22} className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-8 py-8">
      <div className="mb-6">
        <h1 className="text-[22px] font-bold text-ink-900">Settings</h1>
        <p className="mt-1 text-[13px] text-ink-500">App preferences & reference info</p>
      </div>

      <div className="mb-5 flex gap-2.5 rounded-xl2 border border-brand-100 bg-brand-50 p-4 text-[12.5px] text-brand-600">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p>
          Your real WhatsApp credentials (access token, phone number ID, app secret) live in your{" "}
          <code className="rounded bg-white/60 px-1 py-0.5">.env.local</code> file, not here — they're
          used server-side only and never exposed to the browser. This page is for app-level
          preferences and a place to jot the values for your own reference.
        </p>
      </div>

      <div className="space-y-5 rounded-xl2 border border-border bg-surface p-6 shadow-card">
        <Field label="Theme">
          <select
            value={settings.theme || "light"}
            onChange={(e) => setSettings((s) => ({ ...s, theme: e.target.value }))}
            className="input"
          >
            <option value="light">Light</option>
            <option value="dark">Dark (not yet implemented)</option>
          </select>
        </Field>

        <Field label="Timezone">
          <input
            value={settings.timezone || "Asia/Karachi"}
            onChange={(e) => setSettings((s) => ({ ...s, timezone: e.target.value }))}
            className="input"
          />
        </Field>

        <hr className="border-border" />

        <p className="text-[12.5px] font-semibold text-ink-700">Reference (optional, for your own notes)</p>

        <Field label="Phone Number ID">
          <input
            value={settings.phone_number_id || ""}
            onChange={(e) => setSettings((s) => ({ ...s, phone_number_id: e.target.value }))}
            placeholder="Same value as WHATSAPP_PHONE_NUMBER_ID"
            className="input"
          />
        </Field>

        <Field label="WABA ID">
          <input
            value={settings.waba_id || ""}
            onChange={(e) => setSettings((s) => ({ ...s, waba_id: e.target.value }))}
            placeholder="Same value as WHATSAPP_BUSINESS_ACCOUNT_ID"
            className="input"
          />
        </Field>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save Settings
          </button>
        </div>
      </div>

      <style jsx global>{`
        .input {
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid #e7e9ec;
          background: #f7f8fa;
          padding: 0.5rem 0.75rem;
          font-size: 13px;
          outline: none;
        }
        .input:focus {
          border-color: #3b6fe0;
        }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">{label}</label>
      {children}
    </div>
  );
}
