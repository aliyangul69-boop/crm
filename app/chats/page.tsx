"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  Paperclip,
  Send,
  Check,
  CheckCheck,
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Loader2,
  FileText,
  Clock,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/Toast";
import type { Chat, Message } from "@/lib/types";

export default function ChatsPage() {
  const { show } = useToast();
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeChatRef = useRef<Chat | null>(null);
  activeChatRef.current = activeChat;

  const loadChats = useCallback(async () => {
    const { data, error } = await supabase
      .from("chats")
      .select("*, contacts(*)")
      .eq("archived", showArchived)
      .order("pinned", { ascending: false })
      .order("last_message_at", { ascending: false });
    if (error) {
      show("error", "Failed to load chats: " + error.message);
      return;
    }
    setChats((data as Chat[]) || []);
    setLoadingChats(false);
  }, [show, showArchived]);

  const loadMessages = useCallback(
    async (chatId: string) => {
      setLoadingMessages(true);
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true });
      if (error) {
        show("error", "Failed to load messages: " + error.message);
      } else {
        setMessages((data as Message[]) || []);
      }
      setLoadingMessages(false);
    },
    [show]
  );

  // Initial load + reload when archive filter changes
  useEffect(() => {
    setLoadingChats(true);
    loadChats();
  }, [loadChats]);

  // Realtime: new/updated messages -> refresh the open thread + chat list ordering
  useEffect(() => {
    const channel = supabase
      .channel("chats-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          const row = (payload.new || payload.old) as Message;
          if (activeChatRef.current && row.chat_id === activeChatRef.current.id) {
            loadMessages(activeChatRef.current.id);
          }
          loadChats();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chats" },
        () => loadChats()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadChats, loadMessages]);

  useEffect(() => {
    if (!activeChat) return;
    loadMessages(activeChat.id);
    // Mark read locally + in DB
    if (activeChat.unread_count > 0) {
      supabase.from("chats").update({ unread_count: 0 }).eq("id", activeChat.id).then(() => {});
    }
  }, [activeChat?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function sendText() {
    if (!draft.trim() || !activeChat || sending) return;
    setSending(true);
    const text = draft.trim();
    setDraft("");
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: activeChat.contact_id,
          chatId: activeChat.id,
          phone: activeChat.contacts?.phone,
          type: "text",
          text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      loadMessages(activeChat.id);
    } catch (err: any) {
      show("error", err.message || "Failed to send message");
      setDraft(text);
    } finally {
      setSending(false);
    }
  }

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeChat) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await fetch("/api/media/upload", { method: "POST", body: formData });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error);

      const type = uploadData.media.type as "image" | "video" | "audio" | "document";
      const sendRes = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: activeChat.contact_id,
          chatId: activeChat.id,
          phone: activeChat.contacts?.phone,
          type,
          mediaUrl: uploadData.media.url,
        }),
      });
      const sendData = await sendRes.json();
      if (!sendRes.ok) throw new Error(sendData.error);

      loadMessages(activeChat.id);
      show("success", "Media sent");
    } catch (err: any) {
      show("error", err.message || "Failed to send media");
    } finally {
      setUploading(false);
    }
  }

  async function togglePin(chat: Chat, e: React.MouseEvent) {
    e.stopPropagation();
    await supabase.from("chats").update({ pinned: !chat.pinned }).eq("id", chat.id);
    loadChats();
  }

  async function toggleArchive() {
    if (!activeChat) return;
    await supabase
      .from("chats")
      .update({ archived: !activeChat.archived })
      .eq("id", activeChat.id);
    setActiveChat(null);
    loadChats();
  }

  const filteredChats = chats.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.contacts?.name?.toLowerCase().includes(q) || c.contacts?.phone?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex h-full">
      {/* Chat list */}
      <div className="flex w-[320px] flex-col border-r border-border bg-surface">
        <div className="border-b border-border p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-[16px] font-bold text-ink-900">Chats</h1>
            <button
              onClick={() => setShowArchived((s) => !s)}
              className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium ${
                showArchived ? "bg-brand-50 text-brand-600" : "text-ink-500 hover:bg-canvas"
              }`}
            >
              {showArchived ? "Archived" : "Active"}
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-2">
            <Search size={15} className="text-ink-300" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats"
              className="w-full bg-transparent text-[13px] outline-none placeholder:text-ink-300"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-smooth-touch">
          {loadingChats ? (
            <div className="flex items-center justify-center py-10 text-ink-300">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : filteredChats.length === 0 ? (
            <div className="px-4 py-10 text-center text-[13px] text-ink-300">
              {showArchived ? "No archived chats" : "No chats yet — they'll appear here once a contact messages you."}
            </div>
          ) : (
            filteredChats.map((chat) => (
              <button
                key={chat.id}
                onClick={() => setActiveChat(chat)}
                className={`flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors ${
                  activeChat?.id === chat.id ? "bg-brand-50" : "hover:bg-canvas"
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-600">
                  {(chat.contacts?.name || chat.contacts?.phone || "?").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-[13.5px] font-semibold text-ink-900">
                      {chat.contacts?.name || chat.contacts?.phone}
                    </span>
                    <span className="shrink-0 text-[11px] text-ink-300">
                      {formatTime(chat.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between">
                    <span className="truncate text-[12.5px] text-ink-500">
                      {chat.last_message_preview || "No messages yet"}
                    </span>
                    {chat.unread_count > 0 && (
                      <span className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[10.5px] font-bold text-white">
                        {chat.unread_count}
                      </span>
                    )}
                  </div>
                </div>
                <div onClick={(e) => togglePin(chat, e)} className="shrink-0 text-ink-300 hover:text-ink-700">
                  {chat.pinned ? <Pin size={13} /> : <PinOff size={13} className="opacity-0 group-hover:opacity-100" />}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Active conversation */}
      {!activeChat ? (
        <div className="flex flex-1 items-center justify-center bg-canvas text-[13px] text-ink-300">
          Select a chat to start messaging
        </div>
      ) : (
        <div className="flex flex-1 flex-col bg-canvas">
          <div className="flex items-center justify-between border-b border-border bg-surface px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-[12px] font-semibold text-brand-600">
                {(activeChat.contacts?.name || activeChat.contacts?.phone || "?").slice(0, 2).toUpperCase()}
              </div>
              <div>
                <p className="text-[13.5px] font-semibold text-ink-900">
                  {activeChat.contacts?.name || "Unknown"}
                </p>
                <p className="text-[11.5px] text-ink-300">{activeChat.contacts?.phone}</p>
              </div>
            </div>
            <button
              onClick={toggleArchive}
              className="rounded-lg p-2 text-ink-500 hover:bg-canvas"
              title={activeChat.archived ? "Unarchive" : "Archive"}
            >
              {activeChat.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto scroll-smooth-touch px-6 py-5">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-10 text-ink-300">
                <Loader2 size={18} className="animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-ink-300">No messages yet</div>
            ) : (
              messages.map((m) => <MessageBubble key={m.id} message={m} />)
            )}
          </div>

          {/* Composer */}
          <div className="flex items-center gap-3 border-t border-border bg-surface px-5 py-3">
            <input ref={fileInputRef} type="file" className="hidden" onChange={handleFilePick} />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="text-ink-400 hover:text-ink-700 disabled:opacity-50"
              title="Attach media"
            >
              {uploading ? <Loader2 size={19} className="animate-spin" /> : <Paperclip size={19} />}
            </button>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendText()}
              placeholder="Type a message"
              className="flex-1 rounded-full border border-border bg-canvas px-4 py-2.5 text-[13.5px] outline-none placeholder:text-ink-300 focus:border-brand-400"
            />
            <button
              onClick={sendText}
              disabled={sending || !draft.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message: m }: { message: Message }) {
  const isOut = m.direction === "outbound";
  return (
    <div className={`flex ${isOut ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[65%] rounded-2xl px-4 py-2.5 text-[13.5px] shadow-panel ${
          isOut ? "rounded-br-sm bg-brand-500 text-white" : "rounded-bl-sm bg-surface text-ink-900"
        }`}
      >
        <MessageContent message={m} isOut={isOut} />
        <div
          className={`mt-1 flex items-center justify-end gap-1 text-[10.5px] ${
            isOut ? "text-brand-100" : "text-ink-300"
          }`}
        >
          {m.status === "failed" && <span className="text-rose-200">Failed · </span>}
          {formatTime(m.sent_at || m.created_at)}
          {isOut &&
            (m.status === "read" ? (
              <CheckCheck size={13} className="text-sky-300" />
            ) : m.status === "delivered" ? (
              <CheckCheck size={13} />
            ) : m.status === "failed" ? (
              <span className="text-rose-200">!</span>
            ) : (
              <Check size={13} />
            ))}
        </div>
      </div>
    </div>
  );
}

function MessageContent({ message: m, isOut }: { message: Message; isOut: boolean }) {
  if (m.type === "image" && m.media_url) {
    return (
      <div className="space-y-1.5">
        <img src={m.media_url} alt="attachment" className="max-w-full rounded-lg" />
        {m.content && <p>{m.content}</p>}
      </div>
    );
  }
  if (m.type === "video" && m.media_url) {
    return (
      <div className="space-y-1.5">
        <video src={m.media_url} controls className="max-w-full rounded-lg" />
        {m.content && <p>{m.content}</p>}
      </div>
    );
  }
  if (m.type === "audio" && m.media_url) {
    return <audio src={m.media_url} controls className="max-w-full" />;
  }
  if (m.type === "document" && m.media_url) {
    return (
      <a
        href={m.media_url}
        target="_blank"
        rel="noreferrer"
        className={`flex items-center gap-2 underline ${isOut ? "text-white" : "text-brand-600"}`}
      >
        <FileText size={16} /> {m.content || "Document"}
      </a>
    );
  }
  if (m.type === "template") {
    return (
      <p className="flex items-center gap-1.5">
        <Clock size={13} className="shrink-0 opacity-70" /> {m.content}
      </p>
    );
  }
  return <p className="whitespace-pre-wrap">{m.content}</p>;
}

function formatTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  if (isToday) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}
