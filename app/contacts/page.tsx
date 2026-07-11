"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2, Loader2, Tag as TagIcon, MessageCircle } from "lucide-react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import Modal from "@/components/Modal";
import type { Contact } from "@/lib/types";

export default function ContactsPage() {
  const { show } = useToast();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contacts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) show("error", error.message);
    setContacts((data as Contact[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleDelete(c: Contact) {
    if (!confirm(`Delete ${c.name || c.phone}? This also removes their chat history.`)) return;
    const { error } = await supabase.from("contacts").delete().eq("id", c.id);
    if (error) show("error", error.message);
    else {
      show("success", "Contact deleted");
      load();
    }
  }

  const allTags = Array.from(new Set(contacts.flatMap((c) => c.tags || [])));

  const filtered = contacts.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch = c.name?.toLowerCase().includes(q) || c.phone.includes(q);
    const matchesTag = !activeTag || (c.tags || []).includes(activeTag);
    return matchesSearch && matchesTag;
  });

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold text-ink-900">Contacts</h1>
          <p className="mt-1 text-[13px] text-ink-500">{contacts.length} total contacts</p>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-600"
        >
          <Plus size={15} /> Add Contact
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
          <Search size={15} className="text-ink-300" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone"
            className="w-full bg-transparent text-[13px] outline-none placeholder:text-ink-300"
          />
        </div>
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setActiveTag(null)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${
                !activeTag ? "bg-brand-500 text-white" : "bg-surface text-ink-500 border border-border"
              }`}
            >
              All
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                onClick={() => setActiveTag(t)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${
                  activeTag === t ? "bg-brand-500 text-white" : "bg-surface text-ink-500 border border-border"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl2 border border-border bg-surface shadow-card">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-ink-300">
            <Loader2 size={20} className="animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-[13px] text-ink-300">No contacts found</div>
        ) : (
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] uppercase tracking-wide text-ink-300">
                <th className="px-5 py-3 font-semibold">Name</th>
                <th className="px-5 py-3 font-semibold">Phone</th>
                <th className="px-5 py-3 font-semibold">Tags</th>
                <th className="px-5 py-3 font-semibold">Last Contacted</th>
                <th className="px-5 py-3 font-semibold"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-canvas">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-600">
                        {(c.name || c.phone).slice(0, 2).toUpperCase()}
                      </div>
                      <span className="font-medium text-ink-900">{c.name || "—"}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-ink-700">{c.phone}</td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(c.tags || []).map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-600"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-ink-500">
                    {c.last_contacted ? new Date(c.last_contacted).toLocaleDateString() : "Never"}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <ChatLink contactId={c.id} />
                      <button
                        onClick={() => {
                          setEditing(c);
                          setModalOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-canvas hover:text-ink-900"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(c)}
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-accent-rose"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ContactModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        contact={editing}
        onSaved={() => {
          setModalOpen(false);
          load();
        }}
      />
    </div>
  );
}

function ChatLink({ contactId }: { contactId: string }) {
  // Chats page selects by chat id, not contact id, so just deep-link to Chats
  // and let the user pick — keeps this component dependency-free.
  return (
    <Link
      href="/chats"
      className="rounded-lg p-1.5 text-ink-400 hover:bg-canvas hover:text-brand-500"
      title="Open in Chats"
    >
      <MessageCircle size={14} />
    </Link>
  );
}

function ContactModal({
  open,
  onClose,
  contact,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  contact: Contact | null;
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(contact?.name || "");
      setPhone(contact?.phone || "");
      setTags((contact?.tags || []).join(", "));
      setNotes(contact?.notes || "");
    }
  }, [open, contact]);

  async function handleSave() {
    if (!phone.trim()) {
      show("error", "Phone number is required");
      return;
    }
    setSaving(true);
    const tagList = tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = { name: name.trim() || null, phone: phone.trim(), tags: tagList, notes: notes.trim() || null };

    const { error } = contact
      ? await supabase.from("contacts").update(payload).eq("id", contact.id)
      : await supabase.from("contacts").insert(payload);

    setSaving(false);
    if (error) {
      show("error", error.message);
    } else {
      show("success", contact ? "Contact updated" : "Contact added");
      onSaved();
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={contact ? "Edit Contact" : "Add Contact"}>
      <div className="space-y-4">
        <Field label="Name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ahmed Khan"
            className="input"
          />
        </Field>
        <Field label="Phone (with country code)">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="923001234567"
            className="input"
          />
        </Field>
        <Field label="Tags (comma separated)">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-2">
            <TagIcon size={14} className="text-ink-300" />
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="lead, vip, karachi"
              className="w-full bg-transparent text-[13px] outline-none placeholder:text-ink-300"
            />
          </div>
        </Field>
        <Field label="Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Any context about this contact"
            className="input resize-none"
          />
        </Field>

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

      <style jsx>{`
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
    </Modal>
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
