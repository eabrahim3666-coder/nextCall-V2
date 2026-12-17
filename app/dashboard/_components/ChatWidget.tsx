"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, MessageCircle, Send, X } from "lucide-react";
import { getPusherClient } from "@/lib/pusher-client";
import { playBeep } from "@/lib/beep";

type ChatMessage = {
    id: string;
    role: "user" | "owner" | "error";
    content: string;
    at: string;
    photo?: string;
};

const compressImage = (file: File, maxSize = 900, quality = 0.6): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.onerror = reject;
            img.src = String(reader.result);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

export default function ChatWidget({ businessId }: { businessId: string }) {
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState("");
    const [sending, setSending] = useState(false);
    const [unread, setUnread] = useState(0);
    const openRef = useRef(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        openRef.current = open;
    }, [open]);

    const notifyNewMessage = () => {
        try {
            if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
                new Notification("💬 New reply from support", { body: "You have a new message in Support Chat." });
            }
        } catch {
            /* notifications unavailable */
        }
        playBeep();
    };

    useEffect(() => {
        fetch("/api/chat/history")
            .then((r) => r.json())
            .then((data) => {
                if (Array.isArray(data.messages)) setMessages(data.messages);
                if (typeof data.unread_count === "number") setUnread(data.unread_count);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        const pusher = getPusherClient();
        if (!pusher) return;
        const channel = pusher.subscribe(`private-business-${businessId}`);
        const handler = (msg: ChatMessage) => {
            if (msg?.role === "owner") {
                setMessages((prev) => [...prev, msg]);
                if (!openRef.current) {
                    setUnread((u) => u + 1);
                    notifyNewMessage();
                }
            }
        };
        channel.bind("chat:new", handler);
        return () => {
            channel.unbind("chat:new", handler);
            pusher.unsubscribe(`private-business-${businessId}`);
        };
    }, [businessId]);

    useEffect(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [messages, open]);

    const toggleOpen = () => {
        const next = !open;
        setOpen(next);
        if (next) {
            setUnread(0);
            fetch("/api/chat/read", { method: "POST" }).catch(() => {});
        }
    };

    const appendError = (text: string) =>
        setMessages((prev) => [...prev, { id: `err_${Date.now()}`, role: "error", content: text, at: new Date().toISOString() }]);

    const send = async (contentOverride?: string, photoOverride?: string) => {
        if (sending) return;
        const content = (contentOverride ?? input).trim();
        if (!content && !photoOverride) return;
        setSending(true);
        if (!contentOverride) setInput("");
        try {
            const res = await fetch("/api/chat/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: content, photo: photoOverride }),
            });
            const data = await res.json();
            if (res.ok && data.message) {
                setMessages((prev) => [...prev, data.message]);
            } else {
                appendError(data.error || "Failed to send. Try again.");
            }
        } catch {
            appendError("Network error — message not sent.");
        } finally {
            setSending(false);
        }
    };

    const handleAttach = async (file?: File | null) => {
        if (!file || !file.type.startsWith("image/")) return;
        try {
            const photo = await compressImage(file);
            await send("", photo);
        } catch {
            appendError("Could not process that image.");
        }
        if (fileRef.current) fileRef.current.value = "";
    };

    return (
        <div className="fixed bottom-6 right-6 z-[9990] flex flex-col items-end gap-3">
            {open && (
                <div className="w-80 sm:w-96 h-[28rem] bg-[var(--nx-surface-2)] border border-[var(--nx-border-strong)] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--nx-border-strong)] bg-[var(--nx-surface)]">
                        <div className="flex items-center gap-2.5">
                            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#ff4b00]/10 border border-[#ff4b00]/20">
                                <MessageCircle className="h-4 w-4 text-[#ff4b00]" />
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-[var(--nx-text)]">Support Chat</p>
                                <p className="text-[10px] text-[var(--nx-text-muted)]">Our team replies here</p>
                            </div>
                        </div>
                        <button onClick={() => setOpen(false)} className="text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] transition-colors">
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                        {messages.length === 0 && (
                            <p className="text-center text-xs text-[var(--nx-text-faint)] mt-10">No messages yet. Ask us anything — we reply from the support team.</p>
                        )}
                        {messages.map((m) => (
                            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm leading-relaxed ${m.role === "user" ? "bg-indigo-600 text-white rounded-br-md" : m.role === "error" ? "bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-bl-md" : "bg-white/[0.06] border border-[var(--nx-border-strong)] text-neutral-200 rounded-bl-md"}`}>
                                    {m.photo && (
                                        <img src={m.photo} alt="photo" className="rounded-lg max-h-48 w-auto mb-1.5" />
                                    )}
                                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                                    <p className={`text-[10px] mt-1 ${m.role === "user" ? "text-indigo-200/70" : "text-[var(--nx-text-faint)]"}`}>{new Date(m.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="p-3 border-t border-[var(--nx-border-strong)] flex items-center gap-2">
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleAttach(e.target.files?.[0])}
                        />
                        <button
                            onClick={() => fileRef.current?.click()}
                            disabled={sending}
                            className="text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] disabled:opacity-30 transition-colors p-1.5"
                            title="Send a photo"
                        >
                            <ImagePlus className="h-5 w-5" />
                        </button>
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && send()}
                            placeholder="Type a message..."
                            className="flex-1 bg-[var(--nx-surface)] border border-[var(--nx-border-strong)] rounded-lg px-3 py-2 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-faint)] focus:outline-none focus:border-indigo-500/50"
                        />
                        <button
                            onClick={() => send()}
                            disabled={sending || (!input.trim())}
                            className="bg-indigo-600 hover:bg-[#ff4b00] disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-lg p-2.5 transition-colors"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}

            <button
                onClick={toggleOpen}
                className="relative flex items-center justify-center w-14 h-14 rounded-full bg-indigo-600 hover:bg-[#ff4b00] text-white shadow-xl shadow-indigo-600/20 transition-all"
                aria-label="Support chat"
            >
                <MessageCircle className="h-6 w-6" />
                {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 border-2 border-[#0a0a0a] text-[var(--nx-text)] text-[10px] font-bold flex items-center justify-center">
                        {unread > 9 ? "9+" : unread}
                    </span>
                )}
            </button>
        </div>
    );
}