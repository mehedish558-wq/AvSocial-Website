import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Paperclip, Phone, Search, Send, ShieldCheck } from 'lucide-react';
import {
  anInbox,
  anMessages,
  anOpenConversation,
  anSearchNumber,
  anSendMessage,
  anSendOtp,
  anSignInOrCreateWithPassword,
  anVerifyOtp,
  getAdvanceNumberClient,
} from '../lib/identityService';
import { PrivateImage } from '../components/PrivateMedia';

export const AdvanceNumberPage: React.FC = () => {
  const [activePhone, setActivePhone] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'PASSWORD' | 'OTP'>('PASSWORD');
  const [isSignUp, setIsSignUp] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [inbox, setInbox] = useState<Array<Record<string, unknown>>>([]);
  const [searchPhone, setSearchPhone] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activePeerPhone, setActivePeerPhone] = useState('');
  const [messages, setMessages] = useState<Array<Record<string, unknown>>>([]);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    const {
      data: { session },
    } = await getAdvanceNumberClient().auth.getSession();
    if (session?.user) {
      const saved = localStorage.getItem('avsocial_an_phone') || session.user.email || 'Active Number';
      setActivePhone(saved);
      const list = await anInbox();
      setInbox(list);
    } else {
      setActivePhone(null);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const loadMsgs = useCallback(async (convId: string) => {
    const list = await anMessages(convId);
    setMessages(list);
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    void loadMsgs(activeConvId);
    const timer = window.setInterval(() => {
      void loadMsgs(activeConvId);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeConvId, loadMsgs]);

  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setError(null);
    try {
      const normalized = await anSignInOrCreateWithPassword(phoneInput, passwordInput, isSignUp);
      localStorage.setItem('avsocial_an_phone', normalized);
      await loadSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Advance Number sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOtpAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setError(null);
    try {
      if (!otpSent) {
        await anSendOtp(phoneInput);
        setOtpSent(true);
      } else {
        const normalized = await anVerifyOtp(phoneInput, otpInput);
        localStorage.setItem('avsocial_an_phone', normalized);
        await loadSession();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSearchAndOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const info = await anSearchNumber(searchPhone);
      if (info.found === false) {
        setError('This number is not registered on Advance Number yet.');
        return;
      }
      const convId = await anOpenConversation(searchPhone);
      setActiveConvId(convId);
      setActivePeerPhone(String(info.phone || searchPhone));
      const list = await anInbox();
      setInbox(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open number conversation.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || (!text.trim() && !file)) return;
    setSending(true);
    setError(null);
    try {
      await anSendMessage({ conversationId: activeConvId, text, file });
      setText('');
      setFile(null);
      await loadMsgs(activeConvId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleLogoutAn = async () => {
    await getAdvanceNumberClient().auth.signOut();
    localStorage.removeItem('avsocial_an_phone');
    setActivePhone(null);
    setActiveConvId(null);
    setInbox([]);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <Phone className="w-6 h-6 text-emerald-500" /> Advance Number
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Isolated phone-number messaging session (never touches your main AvSocial login).
          </p>
        </div>

        {activePhone && (
          <button
            type="button"
            onClick={() => void handleLogoutAn()}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Disconnect Number
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {!activePhone ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 max-w-md space-y-4 shadow-sm">
          <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-[#0F1014] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setAuthMode('PASSWORD');
                setOtpSent(false);
              }}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'PASSWORD'
                  ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white'
                  : 'text-gray-500 dark:text-zinc-400'
              }`}
            >
              Number + Password
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('OTP');
                setOtpSent(false);
              }}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'OTP'
                  ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white'
                  : 'text-gray-500 dark:text-zinc-400'
              }`}
            >
              SMS OTP
            </button>
          </div>

          {authMode === 'PASSWORD' ? (
            <form onSubmit={handlePasswordAuth} className="space-y-3">
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
              />
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Advance Number Password"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
              />
              <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={isSignUp}
                  onChange={(e) => setIsSignUp(e.target.checked)}
                />
                Create / register this number if new
              </label>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 text-xs font-bold text-white"
              >
                {authBusy ? 'Connecting...' : 'Connect Advance Number'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpAuth} className="space-y-3">
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
              />
              {otpSent && (
                <input
                  type="text"
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter SMS OTP Code"
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-emerald-500 rounded-xl text-sm text-gray-900 dark:text-white"
                />
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 text-xs font-bold text-white"
              >
                {authBusy ? 'Please wait...' : otpSent ? 'Verify OTP' : 'Send SMS OTP'}
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-500 rounded-2xl p-4 text-white flex items-center justify-between shadow-lg">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-100 font-bold">
                Connected Advance Number
              </p>
              <p className="text-lg font-black">{activePhone}</p>
            </div>
            <ShieldCheck className="w-7 h-7 text-white/85" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm">
              <form onSubmit={handleSearchAndOpen} className="flex gap-1.5">
                <input
                  type="tel"
                  value={searchPhone}
                  onChange={(e) => setSearchPhone(e.target.value)}
                  placeholder="Dial / Search +880..."
                  className="flex-1 px-3 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <button type="submit" className="p-2 rounded-xl bg-emerald-600 text-white">
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="space-y-1">
                {inbox.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-zinc-400">No number chats yet.</p>
                ) : (
                  inbox.map((c, idx) => {
                    const cid = String(c.conversation_id || c.id || idx);
                    const peer = String(c.peer_phone || c.phone || 'Contact');
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          setActiveConvId(cid);
                          setActivePeerPhone(peer);
                        }}
                        className={`w-full p-2.5 rounded-xl text-left ${
                          activeConvId === cid
                            ? 'bg-emerald-50 dark:bg-[#23252E]'
                            : 'hover:bg-gray-50 dark:hover:bg-white/5'
                        }`}
                      >
                        <p className="text-xs font-bold text-gray-900 dark:text-white">{peer}</p>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                          {String(c.last_message || 'Open thread')}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="md:col-span-2 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl flex flex-col h-[420px] shadow-sm overflow-hidden">
              {!activeConvId ? (
                <div className="flex-1 flex items-center justify-center text-xs text-gray-500 dark:text-zinc-400">
                  Enter a phone number or select a chat.
                </div>
              ) : (
                <>
                  <div className="px-4 py-3 border-b border-gray-200 dark:border-[#2D303A] text-sm font-bold text-gray-900 dark:text-white">
                    {activePeerPhone}
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-gray-50/70 dark:bg-[#0F1014]/50">
                    {messages.map((m, idx) => {
                      const mine = Boolean(m.is_from_me);
                      const mediaUrl = String(m.media_url || '');
                      return (
                        <div
                          key={String(m.id || idx)}
                          className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs space-y-1 ${
                              mine
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white dark:bg-[#262626] border border-gray-200 dark:border-transparent text-gray-900 dark:text-white'
                            }`}
                          >
                            {mediaUrl && (
                              <PrivateImage
                                srcPath={mediaUrl}
                                alt="Attachment"
                                className="max-h-48 rounded-lg object-cover"
                              />
                            )}
                            {Boolean(m.message_text) && <p>{String(m.message_text)}</p>}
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
                      placeholder="Message via Advance Number..."
                      className="flex-1 px-3.5 py-2 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-xs text-gray-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!text.trim() && !file)}
                      className="p-2 rounded-full bg-emerald-600 text-white disabled:opacity-40"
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
