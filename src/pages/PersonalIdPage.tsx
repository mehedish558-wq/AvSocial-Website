import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Paperclip, RefreshCw, Search, Send, Shield } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  pnCreate,
  pnInbox,
  pnMe,
  pnMessages,
  pnOpenConversation,
  pnSearch,
  pnSendMessage,
  type PersonalIdConversation,
  type PersonalIdMessage,
  type PersonalIdProfile,
} from '../lib/identityService';
import { PrivateImage, UserAvatar } from '../components/PrivateMedia';

export const PersonalIdPage: React.FC = () => {
  const { session } = useAuth();
  const [me, setMe] = useState<PersonalIdProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [newUsername, setNewUsername] = useState('');
  const [creating, setCreating] = useState(false);

  const [inbox, setInbox] = useState<PersonalIdConversation[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<PersonalIdProfile[]>([]);

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activePeer, setActivePeer] = useState<string>('');
  const [messages, setMessages] = useState<PersonalIdMessage[]>([]);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadIdentity = useCallback(async () => {
    setLoading(true);
    try {
      const profile = await pnMe();
      setMe(profile);
      if (profile) {
        const list = await pnInbox();
        setInbox(list);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIdentity();
  }, [loadIdentity]);

  const loadMessages = useCallback(async (convId: string) => {
    const msgs = await pnMessages(convId);
    setMessages(msgs);
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    void loadMessages(activeConvId);
    const timer = window.setInterval(() => {
      void loadMessages(activeConvId);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeConvId, loadMessages]);

  const handleCreateId = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await pnCreate(newUsername);
      setMe(created);
      setNewUsername('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create Personal ID.');
    } finally {
      setCreating(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    const res = await pnSearch(searchQ);
    setSearchResults(res);
  };

  const handleOpenPeer = async (username: string) => {
    try {
      const convId = await pnOpenConversation(username);
      setActiveConvId(convId);
      setActivePeer(username);
      setSearchResults([]);
      const list = await pnInbox();
      setInbox(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open conversation.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || (!text.trim() && !file)) return;
    setSending(true);
    setError(null);
    try {
      await pnSendMessage({
        conversationId: activeConvId,
        text,
        file,
        accessToken: session?.access_token,
        userName: me?.username,
      });
      setText('');
      setFile(null);
      await loadMessages(activeConvId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-purple-600 dark:text-purple-400" /> Personal ID
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Privacy-isolated Personal ID namespace separate from your main AvSocial handle.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadIdentity()}
          className="p-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-300 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading Personal ID...
        </div>
      ) : !me ? (
        <form
          onSubmit={handleCreateId}
          className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-sm max-w-md"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
            <Shield className="w-4 h-4 text-purple-500" /> Create Your Personal ID
          </div>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Choose a unique 3–20 character Personal ID username (letters, digits, underscore).
          </p>
          <input
            type="text"
            required
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="e.g. secret_id_01"
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
          >
            {creating ? 'Creating...' : 'Create Personal ID'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Active ID Card */}
          <div className="bg-gradient-to-r from-[#7000FF] to-[#E1306C] rounded-2xl p-5 text-white flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-3">
              <UserAvatar name={me.username} avatarPath={me.avatar_url} size="md" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-purple-100 font-bold">
                  Active Personal ID
                </p>
                <p className="text-lg font-black">@{me.username}</p>
              </div>
            </div>
            <Shield className="w-7 h-7 text-white/80" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Search & Inbox */}
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm">
              <form onSubmit={handleSearch} className="flex gap-1.5">
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search Personal ID..."
                  className="flex-1 px-3 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="p-2 rounded-xl bg-purple-600 text-white"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              {searchResults.length > 0 && (
                <div className="space-y-1 border-b border-gray-200 dark:border-[#2D303A] pb-2">
                  {searchResults.map((u) => (
                    <button
                      key={u.username}
                      type="button"
                      onClick={() => void handleOpenPeer(u.username)}
                      className="w-full p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-left text-xs font-bold text-purple-600 dark:text-purple-300"
                    >
                      @{u.username}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                {inbox.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-zinc-400">No conversations yet.</p>
                ) : (
                  inbox.map((c) => (
                    <button
                      key={c.conversation_id}
                      type="button"
                      onClick={() => {
                        setActiveConvId(c.conversation_id);
                        setActivePeer(c.peer_username);
                      }}
                      className={`w-full p-2.5 rounded-xl text-left transition-colors ${
                        activeConvId === c.conversation_id
                          ? 'bg-purple-50 dark:bg-[#23252E]'
                          : 'hover:bg-gray-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <p className="text-xs font-bold text-gray-900 dark:text-white">
                        @{c.peer_username}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                        {c.last_message || 'Open chat'}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Thread */}
            <div className="md:col-span-2 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl flex flex-col h-[420px] shadow-sm overflow-hidden">
              {!activeConvId ? (
                <div className="flex-1 flex items-center justify-center text-xs text-gray-500 dark:text-zinc-400">
                  Select or search a Personal ID to message.
                </div>
              ) : (
                <>
                  <div className="px-4 py-3 border-b border-gray-200 dark:border-[#2D303A] text-sm font-bold text-gray-900 dark:text-white">
                    @{activePeer}
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-gray-50/70 dark:bg-[#0F1014]/50">
                    {messages.map((m) => {
                      const mine = m.sender_username.toLowerCase() === me.username.toLowerCase();
                      return (
                        <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs space-y-1 ${
                              mine
                                ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
                                : 'bg-white dark:bg-[#262626] border border-gray-200 dark:border-transparent text-gray-900 dark:text-white'
                            }`}
                          >
                            {m.media_url && m.media_type === 'image' && (
                              <PrivateImage
                                srcPath={m.media_url}
                                alt="Media"
                                className="max-h-48 rounded-lg object-cover"
                              />
                            )}
                            {m.message_text && <p>{m.message_text}</p>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={handleSend}
                    className="p-3 border-t border-gray-200 dark:border-[#2D303A] flex items-center gap-2"
                  >
                    <label className="cursor-pointer p-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-gray-600 dark:text-zinc-300">
                      <Paperclip className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Message via Personal ID..."
                      className="flex-1 px-3.5 py-2 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-xs text-gray-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!text.trim() && !file)}
                      className="p-2 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
