'use client';

import { useEffect, useState } from 'react';
import { Ban, Flag, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, getToken } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Conversation {
  id: string;
  orderId: string | null;
  lastMessageAt: string;
  peer?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  };
  lastMessageBody?: string | null;
  unreadCount?: number;
}

interface Message {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export default function MessagesPage() {
  const { t } = useI18n();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [shieldWarning, setShieldWarning] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  const loadConversations = async () => {
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    const [meRes, convs] = await Promise.all([
      apiFetch<{ user?: { id: string } }>('/auth/me').catch(() => null),
      apiFetch<Conversation[]>('/messaging/conversations').catch(() => []),
    ]);
    if (meRes?.user?.id) setMyUserId(meRes.user.id);
    setConversations(convs);
    if (convs.length > 0 && !activeId) {
      setActiveId(convs[0].id);
    }
  };

  const loadMessages = async (convId: string) => {
    const msgs = await apiFetch<Message[]>(`/messaging/conversations/${convId}/messages`).catch(
      () => [],
    );
    setMessages(msgs);
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeId) return;
    loadMessages(activeId);
    const timer = setInterval(() => loadMessages(activeId), 5000);
    return () => clearInterval(timer);
  }, [activeId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !body.trim()) return;
    setShieldWarning(false);
    const res = await apiFetch<Message & { shieldTriggered?: boolean }>(
      `/messaging/conversations/${activeId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      },
    );
    if (res.shieldTriggered) setShieldWarning(true);
    setBody('');
    loadMessages(activeId);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-8 sm:px-6 lg:px-10">
        <h1 className="text-2xl font-extrabold tracking-tight mb-6 flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-[#059669]" />
          {t.navMessages}
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 min-h-[480px]">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <div className="text-xs font-bold uppercase text-[#64748B] px-2 pb-2 border-b border-[#E2E8F0]">
              {t.dashConversations} ({conversations.length})
            </div>
            {conversations.length === 0 ? (
              <p className="text-xs text-[#64748B] p-2">Henüz aktif konuşmanız yok.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveId(c.id)}
                  className={`w-full text-left rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                    activeId === c.id ? 'bg-[#0F172A] text-white' : 'hover:bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{c.peer?.displayName || `Konuşma #${c.id.slice(0, 8)}`}</span>
                    {Boolean(c.unreadCount && c.unreadCount > 0) && (
                      <span className="rounded-full bg-[#059669] px-2 py-0.5 text-[10px] font-bold text-white">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                  {c.lastMessageBody && (
                    <div className="truncate opacity-75 text-[11px] mt-0.5 font-normal">
                      {c.lastMessageBody}
                    </div>
                  )}
                  {c.orderId && <div className="opacity-60 text-[10px] mt-0.5">Sipariş Bağlantılı</div>}
                </button>
              ))
            )}
          </div>

          <div className="md:col-span-2 flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5">
            {(() => {
              const activeConv = conversations.find((c) => c.id === activeId);
              if (!activeConv) return null;
              return (
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-3">
                  <div>
                    <div className="font-bold text-sm text-[#0F172A]">
                      {activeConv.peer?.displayName || `Konuşma #${activeConv.id.slice(0, 8)}`}
                    </div>
                    {activeConv.peer?.username && (
                      <div className="text-[11px] text-[#64748B]">@{activeConv.peer.username}</div>
                    )}
                  </div>
                  {activeConv.peer?.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch('/messaging/block', {
                            method: 'POST',
                            body: JSON.stringify({ userId: activeConv.peer!.id }),
                          });
                          setActionMsg('Kullanıcı engellendi.');
                        } catch (err) {
                          setActionMsg(err instanceof Error ? err.message : 'Engellenemedi.');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Engelle
                    </button>
                  )}
                </div>
              );
            })()}
            {actionMsg && (
              <div className="mb-3 rounded-xl border border-[#059669]/30 bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#059669]">
                {actionMsg}
              </div>
            )}
            <div className="flex-1 space-y-3 overflow-y-auto max-h-96 pr-2">
              {messages.map((m) => {
                const isMine = myUserId && m.senderId === myUserId;
                return (
                  <div
                    key={m.id}
                    className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                        isMine
                          ? 'bg-[#059669] text-white'
                          : 'border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A]'
                      }`}
                    >
                      <p>{m.body}</p>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <span
                          className={`text-[10px] ${
                            isMine ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          {new Date(m.createdAt).toLocaleTimeString('tr-TR')}
                        </span>
                        {!isMine && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/messaging/messages/${m.id}/report`, {
                                method: 'POST',
                              }).catch(() => {});
                              setActionMsg('Mesaj moderasyon ekibine bildirildi.');
                            }}
                            title="Mesajı Şikayet Et"
                            className="inline-flex items-center gap-1 text-[10px] text-[#64748B] hover:text-red-600"
                          >
                            <Flag className="h-3 w-3" />
                            Şikayet
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {shieldWarning && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Güvenliğiniz için IBAN ve telefon numaraları otomatik olarak gizlendi. Platformda şu anda ödeme alınmıyor.
              </div>
            )}

            <form onSubmit={handleSend} className="mt-4 flex gap-2 border-t border-[#E2E8F0] pt-4">
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Mesajınızı yazın..."
                className="flex-1 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!activeId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#059669] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                {t.dashSend}
              </button>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
