import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Hash,
  Info,
  KeyRound,
  Languages,
  MessageCircle,
  Mic,
  Paperclip,
  Phone,
  PhoneCall,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Square,
  Timer,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCall } from '../contexts/CallContext';
import { useRightRailPanel } from '../contexts/RightRailPanelContext';
import { reportContent } from '../lib/feedService';
import { blockUser, fetchBlockedUsers, unblockUser } from '../lib/profileService';

const PersonalIdWorkspace = lazy(() =>
  import('./PersonalIdPage').then((m) => ({ default: m.PersonalIdPage }))
);
const AdvanceNumberWorkspace = lazy(() =>
  import('./AdvanceNumberPage').then((m) => ({ default: m.AdvanceNumberPage }))
);
import {
  canonicalDmRoom,
  clearRoomMessages,
  deleteSingleChatMessage,
  fetchCallHistory,
  fetchInboxConversations,
  fetchRoomMessages,
  getRoomVanishMode,
  markRoomMessagesRead,
  normalizeHandle,
  purgeRoomVanishMessages,
  searchChatContacts,
  sendChatMessage,
  setRoomVanishMode,
  updateChatMessageReaction,
  updateMessageRequestsPreference,
  VANISH_MODES,
  type CallHistoryEntry,
} from '../lib/chatService';
import { translateChatText } from '../lib/chatTranslation';
import { supabase } from '../lib/supabase';
import {
  CHAT_THEMES,
  ChatDetailsPanel,
} from '../components/ChatDetailsPanel';
import {
  PrivateImage,
  PrivateVideo,
  usePrivateMediaUrl,
  UserAvatar,
  VerifiedBadge,
} from '../components/PrivateMedia';
import type {
  AppUser,
  ChatConversationSummary,
  ChatMessageItem,
  VanishModeKey,
} from '../types/avsocial';

const CHAT_REACTION_EMOJIS = ['❤️', '👍', '😆', '😮', '😢'];

const PrivateAudioBubble: React.FC<{ srcPath?: string | null }> = ({ srcPath }) => {
  const url = usePrivateMediaUrl(srcPath);
  if (!url) {
    return <span className="text-xs opacity-75">Loading audio...</span>;
  }
  return <audio src={url} controls className="max-w-[230px] h-9" />;
};

export const MessagesPage: React.FC = () => {
  const { user, session, config, refreshUser } = useAuth();
  const { startCall } = useCall();
  const { setPanelContent } = useRightRailPanel();
  const [searchParams, setSearchParams] = useSearchParams();

  const myHandle = normalizeHandle(user?.handle);
  const myName = user?.name || 'AvSocial User';

  const initialTabParam = searchParams.get('tab');
  const [channelMode, setChannelMode] = useState<'CHATS' | 'PERSONAL_ID' | 'ADVANCE_NUMBER'>(() =>
    initialTabParam === 'personal-id'
      ? 'PERSONAL_ID'
      : initialTabParam === 'advance-number'
        ? 'ADVANCE_NUMBER'
        : 'CHATS'
  );

  const [conversations, setConversations] = useState<ChatConversationSummary[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxFilter, setInboxFilter] = useState('');

  const [activeConv, setActiveConv] = useState<ChatConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [text, setText] = useState(() => searchParams.get('shareText') || '');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [autoTranslateOutgoing, setAutoTranslateOutgoing] = useState(false);
  const [autoTranslateIncoming, setAutoTranslateIncoming] = useState(false);
  const [localTranslations, setLocalTranslations] = useState<Record<string, string>>({});
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [vanishMode, setVanishMode] = useState<VanishModeKey>('OFF');
  const [vanishModalOpen, setVanishModalOpen] = useState(false);

  // 'i' Chat Details & Customization state
  const [chatInfoOpen, setChatInfoOpen] = useState(false);
  const [chatThemeName, setChatThemeName] = useState<string>(
    () => window.localStorage.getItem('avsocial_chat_theme') || 'Classic AvSocial'
  );
  const [defaultReaction, setDefaultReaction] = useState<string>(
    () => window.localStorage.getItem('avsocial_chat_quick_emoji') || '❤️'
  );
  const [mutedRooms, setMutedRooms] = useState<string[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem('avsocial_muted_rooms') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [pinnedRooms, setPinnedRooms] = useState<string[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem('avsocial_pinned_rooms') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [blockedHandles, setBlockedHandles] = useState<string[]>([]);

  // Reply Quote & Thread Search
  const [replyingTo, setReplyingTo] = useState<ChatMessageItem | null>(null);
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');

  // Call History & Global Message Settings
  const [callHistoryOpen, setCallHistoryOpen] = useState(false);
  const [callHistory, setCallHistory] = useState<CallHistoryEntry[]>([]);
  const [loadingCalls, setLoadingCalls] = useState(false);
  const [msgSettingsOpen, setMsgSettingsOpen] = useState(false);
  const [allowMsgRequests, setAllowMsgRequests] = useState<boolean>(
    user?.allow_message_requests ?? true
  );
  const [savingMsgPref, setSavingMsgPref] = useState(false);

  // Voice Note Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // New Chat Modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [contactQuery, setContactQuery] = useState('');
  const [contacts, setContacts] = useState<AppUser[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const activeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const loadInbox = useCallback(async () => {
    if (!myHandle) return;
    try {
      const list = await fetchInboxConversations(myHandle);
      setConversations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages.');
    } finally {
      setLoadingInbox(false);
    }
  }, [myHandle]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  // Open conversation from `?to=<handle>` query parameter
  useEffect(() => {
    const toHandle = normalizeHandle(searchParams.get('to'));
    if (!toHandle || !myHandle || toHandle === myHandle) return;

    const roomId = canonicalDmRoom(myHandle, toHandle);
    const existing = conversations.find((c) => c.roomId === roomId);
    if (existing) {
      setActiveConv(existing);
      return;
    }

    let active = true;
    const openTarget = async () => {
      const { data } = await supabase
        .from('app_users')
        .select('name, handle, avatar_type, avatar_path, verification_badge, is_verified, badge_type')
        .ilike('handle', toHandle)
        .maybeSingle();

      if (!active) return;
      const u = data as Record<string, unknown> | null;
      const draftConv: ChatConversationSummary = {
        roomId,
        partnerHandle: toHandle,
        partnerName: String(u?.name || toHandle),
        partnerAvatar: String(u?.avatar_path || u?.avatar_type || '') || null,
        partnerVerified: Boolean(u?.verification_badge || u?.is_verified),
        partnerBadgeType: String(u?.badge_type || 'BLUE'),
        lastMessageText: 'Start a conversation',
        lastMessageTime: 'Now',
        lastTimestamp: Date.now(),
        unreadCount: 0,
      };
      setActiveConv(draftConv);
      setConversations((prev) =>
        prev.some((c) => c.roomId === roomId) ? prev : [draftConv, ...prev]
      );
    };
    void openTarget();
    return () => {
      active = false;
    };
  }, [conversations, myHandle, searchParams]);

  const loadThread = useCallback(
    async (roomId: string) => {
      if (!roomId || !myHandle) return;
      setLoadingThread(true);
      try {
        await purgeRoomVanishMessages(roomId, false).catch(() => undefined);
        const [msgs, vMode] = await Promise.all([
          fetchRoomMessages(roomId, myHandle),
          getRoomVanishMode(roomId),
        ]);
        setMessages(msgs);
        setVanishMode(vMode);
        await markRoomMessagesRead(roomId, myHandle).catch(() => undefined);
        setConversations((prev) =>
          prev.map((c) => (c.roomId === roomId ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load conversation.');
      } finally {
        setLoadingThread(false);
      }
    },
    [myHandle]
  );

  useEffect(() => {
    if (!activeConv?.roomId) return;
    void loadThread(activeConv.roomId);
    setPartnerTyping(false);

    return () => {
      if (vanishMode === 'INSTANT' && activeConv.roomId) {
        void purgeRoomVanishMessages(activeConv.roomId, true).catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConv?.roomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Global inbox realtime listener
  useEffect(() => {
    if (!myHandle) return;
    const inboxChan = supabase
      .channel(`avsocial_web_inbox_${myHandle}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages' },
        () => {
          void loadInbox();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(inboxChan);
    };
  }, [loadInbox, myHandle]);

  // Active room realtime listener (Postgres changes + typing/vanish broadcast)
  useEffect(() => {
    const roomId = activeConv?.roomId;
    if (!roomId || !myHandle) return;

    const channel = supabase
      .channel(`primary:room:${roomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
        () => {
          void fetchRoomMessages(roomId, myHandle).then((msgs) => {
            setMessages(msgs);
            void markRoomMessagesRead(roomId, myHandle).catch(() => undefined);
          });
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const sender = normalizeHandle(String((payload as { handle?: string })?.handle ?? ''));
        if (sender && sender !== myHandle) {
          setPartnerTyping(true);
          if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = window.setTimeout(() => setPartnerTyping(false), 3000);
        }
      })
      .on('broadcast', { event: 'vanish_mode' }, () => {
        void getRoomVanishMode(roomId).then(setVanishMode);
        void loadThread(roomId);
      })
      .on('broadcast', { event: 'delete' }, () => {
        void loadThread(roomId);
      })
      .subscribe();

    activeChannelRef.current = channel;

    return () => {
      activeChannelRef.current = null;
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      void supabase.removeChannel(channel);
    };
  }, [activeConv?.roomId, loadThread, myHandle]);

  // New chat contact search
  useEffect(() => {
    if (!newChatOpen || !myHandle) return;
    let active = true;
    setLoadingContacts(true);
    void searchChatContacts(contactQuery, myHandle)
      .then((list) => {
        if (active) setContacts(list);
      })
      .finally(() => {
        if (active) setLoadingContacts(false);
      });
    return () => {
      active = false;
    };
  }, [contactQuery, myHandle, newChatOpen]);

  if (!config.app.enable_chat) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
        <MessageCircle className="w-8 h-8 text-blue-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Messages Paused</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Direct messaging is currently paused by the administrator.
        </p>
      </div>
    );
  }

  if (user?.is_chat_banned) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-red-200 dark:border-red-500/30 rounded-2xl p-8 text-center space-y-2 shadow-sm">
        <ShieldAlert className="w-8 h-8 text-red-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Messaging Restricted</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Chat privileges are currently restricted on your account.
        </p>
      </div>
    );
  }

  const handleTyping = (val: string) => {
    setText(val);
    if (activeChannelRef.current && myHandle) {
      void activeChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { handle: myHandle },
      });
    }
  };

  const stopRecordingInternal = (shouldSend: boolean) => {
    const rec = mediaRecorderRef.current;
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (!rec) {
      setIsRecording(false);
      setRecordingSec(0);
      return;
    }
    const finalDur = Math.max(1, recordingSec);
    rec.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
      audioChunksRef.current = [];
      mediaRecorderRef.current = null;
      setIsRecording(false);
      setRecordingSec(0);

      if (!shouldSend || !activeConv || !myHandle || blob.size === 0) return;
      setSending(true);
      setError(null);
      try {
        const audioFile = new File([blob], `voice_${Date.now()}.webm`, {
          type: blob.type || 'audio/webm',
        });
        const sent = await sendChatMessage({
          roomId: activeConv.roomId,
          senderName: myName,
          senderHandle: myHandle,
          receiverHandle: activeConv.partnerHandle,
          senderAvatarPath: user?.avatar_path || user?.avatar_type,
          text: '',
          file: audioFile,
          audioDurationSec: finalDur,
          accessToken: session?.access_token,
        });
        setMessages((prev) =>
          prev.some((m) => m.remoteId === sent.remoteId) ? prev : [...prev, sent]
        );
        void loadInbox();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send voice note.');
      } finally {
        setSending(false);
      }
    };
    rec.stop();
  };

  const handleStartRecording = async () => {
    if (!activeConv || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecordingSec(0);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setError('Microphone permission denied.');
    }
  };

  const handleOpenCallHistory = async () => {
    setCallHistoryOpen(true);
    if (!myHandle) return;
    setLoadingCalls(true);
    try {
      const list = await fetchCallHistory(myHandle);
      setCallHistory(list);
    } finally {
      setLoadingCalls(false);
    }
  };

  const handleToggleAllowRequests = async () => {
    if (!user?.uid) return;
    const next = !allowMsgRequests;
    setSavingMsgPref(true);
    try {
      await updateMessageRequestsPreference(user.uid, next);
      setAllowMsgRequests(next);
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save setting.');
    } finally {
      setSavingMsgPref(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !myHandle) return;
    if (!text.trim() && !file) return;
    setSending(true);
    setError(null);

    const formattedText = replyingTo
      ? `↩ Reply to @${replyingTo.senderHandle}: "${(replyingTo.messageText || '[Media]').slice(0, 60)}"\n\n${text.trim()}`
      : text;

    try {
      const sent = await sendChatMessage({
        roomId: activeConv.roomId,
        senderName: myName,
        senderHandle: myHandle,
        receiverHandle: activeConv.partnerHandle,
        senderAvatarPath: user?.avatar_path || user?.avatar_type,
        text: formattedText,
        autoTranslate: autoTranslateOutgoing,
        file,
        accessToken: session?.access_token,
      });

      setMessages((prev) =>
        prev.some((m) => m.remoteId === sent.remoteId) ? prev : [...prev, sent]
      );
      setText('');
      setFile(null);
      setReplyingTo(null);
      void loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg: ChatMessageItem) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      await deleteSingleChatMessage(msg.remoteId, msg.storagePath, session?.access_token);
      setMessages((prev) => prev.filter((m) => m.remoteId !== msg.remoteId));
      if (activeChannelRef.current) {
        void activeChannelRef.current.send({
          type: 'broadcast',
          event: 'delete',
          payload: { id: msg.remoteId },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleReactMessage = async (msg: ChatMessageItem, emoji: string) => {
    const nextReaction = msg.reactions === emoji ? '' : emoji;
    setMessages((prev) =>
      prev.map((m) => (m.remoteId === msg.remoteId ? { ...m, reactions: nextReaction } : m))
    );
    await updateChatMessageReaction(msg.remoteId, nextReaction).catch(() => undefined);
  };

  const handleToggleLocalTranslate = (msg: ChatMessageItem) => {
    setLocalTranslations((prev) => {
      if (prev[msg.remoteId]) {
        const copy = { ...prev };
        delete copy[msg.remoteId];
        return copy;
      }
      const res = translateChatText(msg.messageText, 'AUTO');
      return {
        ...prev,
        [msg.remoteId]: res.isTranslated
          ? res.translatedText
          : `No phrase translation needed (${res.sourceLanguage})`,
      };
    });
  };

  const handleSelectVanishMode = async (mode: VanishModeKey) => {
    if (!activeConv || !myHandle) return;
    setVanishModalOpen(false);
    try {
      const saved = await setRoomVanishMode(activeConv.roomId, mode, myHandle);
      setVanishMode(saved);
      if (activeChannelRef.current) {
        void activeChannelRef.current.send({
          type: 'broadcast',
          event: 'vanish_mode',
          payload: { room_id: activeConv.roomId, vanish_mode: saved },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update vanish mode.');
    }
  };

  // Load blocked users once for Chat Details toggle
  useEffect(() => {
    if (!myHandle) return;
    void fetchBlockedUsers(myHandle)
      .then((list) =>
        setBlockedHandles(list.map((b) => normalizeHandle(b.targetHandle)))
      )
      .catch(() => undefined);
  }, [myHandle]);

  // Clear Right Rail panel on unmount or tab switch
  useEffect(() => {
    return () => {
      setPanelContent(null);
    };
  }, [setPanelContent]);

  const handleToggleMuteRoom = useCallback((roomId: string) => {
    setMutedRooms((prev) => {
      const next = prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId];
      window.localStorage.setItem('avsocial_muted_rooms', JSON.stringify(next));
      return next;
    });
  }, []);

  const handleTogglePinRoom = useCallback((roomId: string) => {
    setPinnedRooms((prev) => {
      const next = prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId];
      window.localStorage.setItem('avsocial_pinned_rooms', JSON.stringify(next));
      return next;
    });
  }, []);

  const handleSelectTheme = useCallback((name: string) => {
    setChatThemeName(name);
    window.localStorage.setItem('avsocial_chat_theme', name);
  }, []);

  const handleSelectDefaultReaction = useCallback((emoji: string) => {
    setDefaultReaction(emoji);
    window.localStorage.setItem('avsocial_chat_quick_emoji', emoji);
  }, []);

  const handleClearActiveChat = useCallback(async () => {
    if (!activeConv) return;
    if (!window.confirm(`Clear all messages with @${activeConv.partnerHandle}?`)) return;
    try {
      await clearRoomMessages(activeConv.roomId);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear chat.');
    }
  }, [activeConv]);

  const handleToggleBlockPartner = useCallback(async () => {
    if (!activeConv || !user?.uid || !myHandle) return;
    const partner = normalizeHandle(activeConv.partnerHandle);
    const currentlyBlocked = blockedHandles.includes(partner);
    try {
      if (currentlyBlocked) {
        await unblockUser({ blockerHandle: myHandle, targetHandle: partner });
        setBlockedHandles((prev) => prev.filter((h) => h !== partner));
      } else {
        if (!window.confirm(`Block @${partner}?`)) return;
        await blockUser({
          blockerId: user.uid,
          blockerHandle: myHandle,
          blockedId: '',
          targetHandle: partner,
          targetName: activeConv.partnerName,
          targetAvatar: activeConv.partnerAvatar,
        });
        setBlockedHandles((prev) => (prev.includes(partner) ? prev : [...prev, partner]));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update block status.');
    }
  }, [activeConv, blockedHandles, myHandle, user?.uid]);

  const handleReportActiveChat = useCallback(
    async (reason: string) => {
      if (!activeConv || !myHandle) return;
      await reportContent({
        contentType: 'USER',
        contentId: activeConv.roomId,
        reporterHandle: myHandle,
        targetHandle: activeConv.partnerHandle,
        reason: `Chat report: ${reason}`,
      });
    },
    [activeConv, myHandle]
  );

  // Sync Right Rail panel with ChatDetailsPanel whenever 'i' is toggled open on desktop
  useEffect(() => {
    if (!chatInfoOpen || !activeConv || channelMode !== 'CHATS') {
      setPanelContent(null);
      return;
    }
    const partner = normalizeHandle(activeConv.partnerHandle);
    setPanelContent(
      <ChatDetailsPanel
        conversation={activeConv}
        messages={messages}
        autoTranslateOutgoing={autoTranslateOutgoing}
        autoTranslateIncoming={autoTranslateIncoming}
        chatThemeName={chatThemeName}
        defaultReaction={defaultReaction}
        vanishMode={vanishMode}
        isMuted={mutedRooms.includes(activeConv.roomId)}
        isPinned={pinnedRooms.includes(activeConv.roomId)}
        isBlocked={blockedHandles.includes(partner)}
        onClose={() => setChatInfoOpen(false)}
        onVoiceCall={() =>
          void startCall({
            receiverHandle: activeConv.partnerHandle,
            receiverName: activeConv.partnerName,
            receiverAvatar: activeConv.partnerAvatar,
            callType: 'VOICE',
          })
        }
        onVideoCall={() =>
          void startCall({
            receiverHandle: activeConv.partnerHandle,
            receiverName: activeConv.partnerName,
            receiverAvatar: activeConv.partnerAvatar,
            callType: 'VIDEO',
          })
        }
        onToggleMute={() => handleToggleMuteRoom(activeConv.roomId)}
        onTogglePin={() => handleTogglePinRoom(activeConv.roomId)}
        onToggleOutgoingTranslate={() => setAutoTranslateOutgoing((v) => !v)}
        onToggleIncomingTranslate={() => setAutoTranslateIncoming((v) => !v)}
        onSelectTheme={handleSelectTheme}
        onSelectDefaultReaction={handleSelectDefaultReaction}
        onOpenVanishModal={() => setVanishModalOpen(true)}
        onClearChat={() => void handleClearActiveChat()}
        onToggleBlock={() => void handleToggleBlockPartner()}
        onReportChat={handleReportActiveChat}
      />
    );
  }, [
    activeConv,
    autoTranslateIncoming,
    autoTranslateOutgoing,
    blockedHandles,
    channelMode,
    chatInfoOpen,
    chatThemeName,
    defaultReaction,
    handleClearActiveChat,
    handleReportActiveChat,
    handleSelectDefaultReaction,
    handleSelectTheme,
    handleToggleBlockPartner,
    handleToggleMuteRoom,
    handleTogglePinRoom,
    messages,
    mutedRooms,
    pinnedRooms,
    setPanelContent,
    startCall,
    vanishMode,
  ]);

  const handleStartChatWith = (contact: AppUser) => {
    const partner = normalizeHandle(contact.handle);
    if (!partner || !myHandle) return;
    setNewChatOpen(false);
    setSearchParams({ to: partner });
  };

  const filteredConversations = conversations
    .filter((c) => {
      const q = inboxFilter.trim().toLowerCase();
      if (!q) return true;
      return c.partnerName.toLowerCase().includes(q) || c.partnerHandle.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const ap = pinnedRooms.includes(a.roomId) ? 1 : 0;
      const bp = pinnedRooms.includes(b.roomId) ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return b.lastTimestamp - a.lastTimestamp;
    });

  const activeTheme =
    CHAT_THEMES.find((t) => t.name === chatThemeName) || CHAT_THEMES[0];

  return (
    <div className="space-y-4">
      {/* Messages Mode Switcher (Matches Android ChatScreen overlays: Primary Chats, Personal ID, Advance Number) */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-1.5 flex flex-wrap items-center gap-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setChannelMode('CHATS')}
          className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
            channelMode === 'CHATS'
              ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white shadow-sm'
              : 'text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-white/5'
          }`}
        >
          <MessageCircle className="w-4 h-4" /> Primary Chats
        </button>

        <button
          type="button"
          onClick={() => setChannelMode('PERSONAL_ID')}
          className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
            channelMode === 'PERSONAL_ID'
              ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white shadow-sm'
              : 'text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-white/5'
          }`}
        >
          <KeyRound className="w-4 h-4" /> Personal ID
        </button>

        <button
          type="button"
          onClick={() => setChannelMode('ADVANCE_NUMBER')}
          className={`flex-1 min-w-[130px] py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
            channelMode === 'ADVANCE_NUMBER'
              ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white shadow-sm'
              : 'text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-white/5'
          }`}
        >
          <Hash className="w-4 h-4" /> Advance Number
        </button>

        <button
          type="button"
          onClick={() => void handleOpenCallHistory()}
          title="Call History"
          className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-xs font-bold text-gray-700 dark:text-zinc-200 hover:text-purple-600 inline-flex items-center gap-1.5"
        >
          <PhoneCall className="w-4 h-4 text-emerald-500" />
          <span className="hidden sm:inline">Calls</span>
        </button>

        <button
          type="button"
          onClick={() => setMsgSettingsOpen(true)}
          title="Message Settings"
          className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-xs font-bold text-gray-700 dark:text-zinc-200 hover:text-purple-600 inline-flex items-center gap-1.5"
        >
          <Settings className="w-4 h-4" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>

      {channelMode === 'PERSONAL_ID' ? (
        <Suspense
          fallback={
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              Loading Personal ID...
            </div>
          }
        >
          <PersonalIdWorkspace />
        </Suspense>
      ) : channelMode === 'ADVANCE_NUMBER' ? (
        <Suspense
          fallback={
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              Loading Advance Number...
            </div>
          }
        >
          <AdvanceNumberWorkspace />
        </Suspense>
      ) : (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl overflow-hidden shadow-sm h-[calc(100vh-145px)] min-h-[650px] flex">
      {/* Left Conversation List (Slim: avatar + name + time/unread so Chat Box gets maximum width) */}
      <div
        className={`w-full md:w-56 xl:w-64 shrink-0 border-r border-gray-200 dark:border-[#2D303A] flex flex-col ${
          activeConv ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3 border-b border-gray-200 dark:border-[#2D303A] space-y-2.5">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-black text-gray-900 dark:text-white">Messages</h1>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="p-1.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white"
              title="New message"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 dark:text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={inboxFilter}
              onChange={(e) => setInboxFilter(e.target.value)}
              placeholder="Search..."
              className="w-full pl-8 pr-2.5 py-1.5 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-[#2D303A]/50">
          {loadingInbox ? (
            <p className="p-4 text-xs text-gray-500 dark:text-zinc-400">Loading inbox...</p>
          ) : filteredConversations.length === 0 ? (
            <div className="p-5 text-center space-y-2">
              <p className="text-xs text-gray-500 dark:text-zinc-400">No conversations yet.</p>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold"
              >
                Start a Chat
              </button>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const selected = activeConv?.roomId === conv.roomId;
              return (
                <button
                  key={conv.roomId}
                  type="button"
                  onClick={() => {
                    setActiveConv(conv);
                    setSearchParams({ to: conv.partnerHandle });
                  }}
                  className={`w-full px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors ${
                    selected
                      ? 'bg-purple-50 dark:bg-[#23252E]'
                      : 'hover:bg-gray-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="relative shrink-0">
                    <UserAvatar name={conv.partnerName} avatarPath={conv.partnerAvatar} size="sm" />
                    {conv.partnerOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#17181E]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-gray-900 dark:text-white truncate inline-flex items-center gap-1">
                        {conv.partnerName}
                        <VerifiedBadge
                          verified={conv.partnerVerified}
                          badgeType={conv.partnerBadgeType}
                          className="w-3 h-3"
                        />
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#7000FF] text-white text-[9px] font-bold shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-gray-400 dark:text-zinc-500 truncate mt-0.5">
                      {conv.partnerOnline ? 'Active now' : conv.lastMessageTime}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Thread */}
      <div className={`flex-1 flex flex-col min-w-0 ${activeConv ? 'flex' : 'hidden md:flex'}`}>
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-purple-100 dark:bg-purple-500/15 flex items-center justify-center">
              <MessageCircle className="w-7 h-7 text-purple-600 dark:text-purple-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Select a conversation
            </h2>
            <p className="text-xs text-gray-500 dark:text-zinc-400 max-w-xs">
              Real-time messaging synced with your Android app, including private R2 media, Vanish
              Mode &amp; Banglish/Bangla translation.
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="px-4 py-3 border-b border-gray-200 dark:border-[#2D303A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveConv(null);
                    setSearchParams({});
                  }}
                  className="md:hidden p-1.5 rounded-lg text-gray-500 dark:text-zinc-400"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <Link to={`/@${activeConv.partnerHandle}`} className="shrink-0">
                  <UserAvatar
                    name={activeConv.partnerName}
                    avatarPath={activeConv.partnerAvatar}
                    size="sm"
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    to={`/@${activeConv.partnerHandle}`}
                    className="text-sm font-bold text-gray-900 dark:text-white hover:underline inline-flex items-center gap-1 truncate"
                  >
                    {activeConv.partnerName}
                    <VerifiedBadge
                      verified={activeConv.partnerVerified}
                      badgeType={activeConv.partnerBadgeType}
                      className="w-3.5 h-3.5"
                    />
                  </Link>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                    {partnerTyping
                      ? 'Typing...'
                      : activeConv.partnerOnline
                        ? 'Active now'
                        : activeConv.partnerLastSeenLabel || `@${activeConv.partnerHandle}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    void startCall({
                      receiverHandle: activeConv.partnerHandle,
                      receiverName: activeConv.partnerName,
                      receiverAvatar: activeConv.partnerAvatar,
                      callType: 'VOICE',
                    })
                  }
                  title="Voice call"
                  className="p-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400"
                >
                  <Phone className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void startCall({
                      receiverHandle: activeConv.partnerHandle,
                      receiverName: activeConv.partnerName,
                      receiverAvatar: activeConv.partnerAvatar,
                      callType: 'VIDEO',
                    })
                  }
                  title="Video call"
                  className="p-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400"
                >
                  <Video className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAutoTranslateOutgoing((v) => !v)}
                  title="Auto-translate outgoing Banglish/Bangla to English"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1 ${
                    autoTranslateOutgoing
                      ? 'bg-purple-100 dark:bg-purple-500/20 border-purple-400 text-purple-700 dark:text-purple-200'
                      : 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
                  }`}
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {autoTranslateOutgoing ? 'Auto-EN ON' : 'Translate'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setVanishModalOpen(true)}
                  title="Vanish Mode"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1 ${
                    vanishMode !== 'OFF'
                      ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 text-amber-800 dark:text-amber-300'
                      : 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {vanishMode === 'OFF' ? 'Vanish' : vanishMode.replace('_', ' ')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setThreadSearchOpen((v) => !v)}
                  title="Search in conversation"
                  className={`p-2 rounded-xl border transition-colors ${
                    threadSearchOpen
                      ? 'bg-purple-100 dark:bg-purple-500/20 border-purple-400 text-purple-700 dark:text-purple-200'
                      : 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-200'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                {/* 'i' Info Button -> Opens ChatDetailsPanel over Right Active Users rail */}
                <button
                  type="button"
                  onClick={() => setChatInfoOpen((v) => !v)}
                  title="Chat Details & Settings (i)"
                  className={`p-2 rounded-xl border transition-colors ${
                    chatInfoOpen
                      ? 'bg-[#7000FF] text-white border-transparent'
                      : 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400'
                  }`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {threadSearchOpen && (
              <div className="px-4 py-2 border-b border-gray-200 dark:border-[#2D303A] bg-gray-50 dark:bg-[#13141A] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  value={threadSearchQuery}
                  onChange={(e) => setThreadSearchQuery(e.target.value)}
                  placeholder="Search messages in this chat..."
                  className="flex-1 bg-transparent text-xs text-gray-900 dark:text-white focus:outline-none"
                />
                {threadSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setThreadSearchQuery('')}
                    className="text-[11px] font-bold text-gray-500 hover:text-gray-900 dark:hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="mx-4 mt-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 bg-gray-50/70 dark:bg-[#0F1014]/50">
              {loadingThread ? (
                <p className="text-center text-xs text-gray-500 dark:text-zinc-400 py-6">
                  Loading messages...
                </p>
              ) : messages.length === 0 ? (
                <p className="text-center text-xs text-gray-500 dark:text-zinc-400 py-6">
                  Say hello to @{activeConv.partnerHandle}!
                </p>
              ) : (
                messages
                  .filter((msg) =>
                    !threadSearchQuery.trim()
                      ? true
                      : msg.messageText
                          .toLowerCase()
                          .includes(threadSearchQuery.trim().toLowerCase())
                  )
                  .map((msg) => {
                  const mediaRef = msg.storagePath || msg.mediaUrl;
                  const autoIncomingBangla =
                    autoTranslateIncoming && !msg.isFromMe && msg.messageText
                      ? translateChatText(msg.messageText, 'TO_BANGLA')
                      : null;
                  const localTr =
                    localTranslations[msg.remoteId] ||
                    (autoIncomingBangla?.isTranslated ? autoIncomingBangla.translatedText : '');
                  return (
                    <div
                      key={msg.remoteId}
                      className={`flex flex-col ${msg.isFromMe ? 'items-end' : 'items-start'} group`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-3 space-y-1.5 shadow-sm ${
                          msg.isFromMe
                            ? `${activeTheme.bubbleClass} rounded-br-sm`
                            : 'bg-white dark:bg-[#262626] border border-gray-200 dark:border-transparent text-gray-900 dark:text-zinc-100 rounded-bl-sm'
                        }`}
                      >
                        {mediaRef && msg.mediaType === 'image' && (
                          <PrivateImage
                            srcPath={mediaRef}
                            alt="Attachment"
                            className="max-w-full max-h-96 rounded-xl object-cover"
                          />
                        )}
                        {mediaRef && msg.mediaType === 'video' && (
                          <PrivateVideo
                            srcPath={mediaRef}
                            autoPlayInView={false}
                            className="max-w-full max-h-96 rounded-xl"
                          />
                        )}
                        {mediaRef && msg.mediaType === 'audio' && (
                          <PrivateAudioBubble srcPath={mediaRef} />
                        )}

                        {msg.messageText && (
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.messageText}
                          </p>
                        )}

                        {msg.isTranslated && msg.originalText && (
                          <p
                            className={`text-[11px] italic border-t pt-1 ${
                              msg.isFromMe
                                ? 'border-white/25 text-white/80'
                                : 'border-gray-200 dark:border-white/10 text-gray-500 dark:text-zinc-400'
                            }`}
                          >
                            Original: {msg.originalText}
                          </p>
                        )}

                        {localTr && (
                          <p
                            className={`text-[11px] border-t pt-1 ${
                              msg.isFromMe
                                ? 'border-white/25 text-white/90'
                                : 'border-gray-200 dark:border-white/10 text-purple-700 dark:text-purple-300'
                            }`}
                          >
                            Translated: {localTr}
                          </p>
                        )}

                        <div
                          className={`flex items-center justify-end gap-1.5 text-[10px] ${
                            msg.isFromMe
                              ? 'text-white/75'
                              : 'text-gray-400 dark:text-zinc-400'
                          }`}
                        >
                          {msg.reactions && <span className="text-xs">{msg.reactions}</span>}
                          <span>{msg.time}</span>
                          {msg.isFromMe &&
                            (msg.isRead ? (
                              <CheckCheck className="w-3 h-3" />
                            ) : (
                              <Check className="w-3 h-3" />
                            ))}
                        </div>
                      </div>

                      {/* Hover Message Actions */}
                      <div className="flex items-center gap-1.5 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {CHAT_REACTION_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => void handleReactMessage(msg, em)}
                            className="text-xs hover:scale-125 transition-transform px-0.5"
                          >
                            {em}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setReplyingTo(msg)}
                          className="text-[10px] font-bold text-gray-600 dark:text-zinc-300 px-1.5 hover:underline inline-flex items-center gap-0.5"
                          title="Reply"
                        >
                          <Reply className="w-3 h-3" /> Reply
                        </button>
                        {msg.messageText && (
                          <button
                            type="button"
                            onClick={() => handleToggleLocalTranslate(msg)}
                            className="text-[10px] font-bold text-purple-600 dark:text-purple-400 px-1.5 hover:underline"
                          >
                            {localTr ? 'Hide' : 'Translate'}
                          </button>
                        )}
                        {msg.isFromMe && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(msg)}
                            className="text-red-500 hover:text-red-400 p-0.5"
                            title="Delete message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply Quote Banner */}
            {replyingTo && (
              <div className="px-4 py-2 bg-purple-50 dark:bg-[#1C1D26] border-t border-purple-200 dark:border-[#2D303A] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-purple-700 dark:text-purple-300">
                    Replying to @{replyingTo.senderHandle}:{' '}
                  </span>
                  <span className="text-gray-600 dark:text-zinc-300 truncate">
                    {replyingTo.messageText || `[${replyingTo.mediaType}]`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-gray-500 hover:text-gray-800 dark:hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Attachment Preview */}
            {file && (
              <div className="px-4 py-2 bg-gray-100 dark:bg-[#13141A] border-t border-gray-200 dark:border-[#2D303A] flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-gray-800 dark:text-zinc-200">
                  Attached: {file.name}
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="text-red-500 font-bold"
                >
                  Remove
                </button>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-3 border-t border-gray-200 dark:border-[#2D303A] flex items-center gap-2"
            >
              <label
                className="cursor-pointer p-2.5 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-gray-600 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
                title="Attach photo, video, or audio"
              >
                <Paperclip className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>

              {isRecording ? (
                <div className="flex-1 flex items-center justify-between px-4 py-2 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/30">
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-300 inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    Recording voice note {Math.floor(recordingSec / 60)}:
                    {String(recordingSec % 60).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stopRecordingInternal(false)}
                      className="p-1.5 rounded-full bg-gray-200 dark:bg-zinc-800 text-gray-700 dark:text-zinc-200"
                      title="Cancel voice note"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stopRecordingInternal(true)}
                      className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3" /> Send Voice
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    title="Record Voice Note"
                    className="p-2.5 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-gray-600 dark:text-zinc-300 hover:text-rose-500"
                  >
                    <Mic className="w-4 h-4" />
                  </button>

                  <input
                    type="text"
                    value={text}
                    onChange={(e) => handleTyping(e.target.value)}
                    placeholder={
                      autoTranslateOutgoing
                        ? 'Type Banglish/Bangla (auto-translated to English)...'
                        : 'Type a message...'
                    }
                    className="flex-1 px-4 py-2.5 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                  />

                  <button
                    type="submit"
                    disabled={sending || (!text.trim() && !file)}
                    className="p-2.5 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </>
              )}
            </form>
          </>
        )}
      </div>

      {/* New Chat Modal */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">New Conversation</h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={contactQuery}
              onChange={(e) => setContactQuery(e.target.value)}
              placeholder="Search user by name or @handle..."
              className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {loadingContacts ? (
                <p className="text-xs text-gray-500 dark:text-zinc-400">Searching...</p>
              ) : contacts.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-zinc-400">No users found.</p>
              ) : (
                contacts.map((c) => (
                  <button
                    key={c.uid}
                    type="button"
                    onClick={() => handleStartChatWith(c)}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-left"
                  >
                    <UserAvatar
                      name={c.name}
                      avatarPath={c.avatar_path || c.avatar_type}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                          {c.name}
                        </span>
                        <VerifiedBadge
                          verified={Boolean(c.verification_badge || c.is_verified)}
                          badgeType={c.badge_type}
                          className="w-3.5 h-3.5"
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                        @{c.handle}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Vanish Mode Modal */}
      {vanishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Vanish Mode</h3>
              <button
                type="button"
                onClick={() => setVanishModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {VANISH_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => void handleSelectVanishMode(m.key)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    vanishMode === m.key
                      ? 'bg-purple-50 dark:bg-purple-500/15 border-purple-500 text-purple-900 dark:text-white'
                      : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-800 dark:text-zinc-200'
                  }`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[11px] text-gray-500 dark:text-zinc-400">
                    {m.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Fallback Drawer for 'i' Chat Details (on lg+, it renders in RightDiscoveryRail) */}
      {chatInfoOpen && activeConv && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex justify-end lg:hidden"
          onClick={() => setChatInfoOpen(false)}
        >
          <div
            className="w-80 max-w-full h-full bg-white dark:bg-[#0F1014] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ChatDetailsPanel
              conversation={activeConv}
              messages={messages}
              autoTranslateOutgoing={autoTranslateOutgoing}
              autoTranslateIncoming={autoTranslateIncoming}
              chatThemeName={chatThemeName}
              defaultReaction={defaultReaction}
              vanishMode={vanishMode}
              isMuted={mutedRooms.includes(activeConv.roomId)}
              isPinned={pinnedRooms.includes(activeConv.roomId)}
              isBlocked={blockedHandles.includes(normalizeHandle(activeConv.partnerHandle))}
              onClose={() => setChatInfoOpen(false)}
              onVoiceCall={() =>
                void startCall({
                  receiverHandle: activeConv.partnerHandle,
                  receiverName: activeConv.partnerName,
                  receiverAvatar: activeConv.partnerAvatar,
                  callType: 'VOICE',
                })
              }
              onVideoCall={() =>
                void startCall({
                  receiverHandle: activeConv.partnerHandle,
                  receiverName: activeConv.partnerName,
                  receiverAvatar: activeConv.partnerAvatar,
                  callType: 'VIDEO',
                })
              }
              onToggleMute={() => handleToggleMuteRoom(activeConv.roomId)}
              onTogglePin={() => handleTogglePinRoom(activeConv.roomId)}
              onToggleOutgoingTranslate={() => setAutoTranslateOutgoing((v) => !v)}
              onToggleIncomingTranslate={() => setAutoTranslateIncoming((v) => !v)}
              onSelectTheme={handleSelectTheme}
              onSelectDefaultReaction={handleSelectDefaultReaction}
              onOpenVanishModal={() => setVanishModalOpen(true)}
              onClearChat={() => void handleClearActiveChat()}
              onToggleBlock={() => void handleToggleBlockPartner()}
              onReportChat={handleReportActiveChat}
            />
          </div>
        </div>
      )}
        </div>
      )}

      {/* Call History Modal */}
      {callHistoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setCallHistoryOpen(false)}
        >
          <div
            className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-emerald-500" /> Recent Call History
              </h3>
              <button type="button" onClick={() => setCallHistoryOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-[#2D303A]">
              {loadingCalls ? (
                <p className="text-xs text-gray-500 py-4 text-center">Loading call log...</p>
              ) : callHistory.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">
                  No call history records yet.
                </p>
              ) : (
                callHistory.map((c) => {
                  const isOutgoing = normalizeHandle(c.callerHandle) === myHandle;
                  const peer = isOutgoing ? c.receiverHandle : c.callerHandle;
                  return (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900 dark:text-white">
                          @{peer} · {c.callType}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          {isOutgoing ? 'Outgoing' : 'Incoming'} · {c.status}
                          {c.durationSec > 0 ? ` · ${c.durationSec}s` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCallHistoryOpen(false);
                          void startCall({
                            receiverHandle: peer,
                            receiverName: peer,
                            callType: c.callType === 'VIDEO' ? 'VIDEO' : 'VOICE',
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 text-[11px] font-bold"
                      >
                        Call
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Message Settings Modal */}
      {msgSettingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setMsgSettingsOpen(false)}
        >
          <div
            className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-500" /> Message Settings
              </h3>
              <button type="button" onClick={() => setMsgSettingsOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-gray-900 dark:text-white">
                  Allow Message Requests
                </div>
                <div className="text-[11px] text-gray-500 dark:text-zinc-400">
                  Let people outside your followers start chats with you
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowMsgRequests}
                disabled={savingMsgPref}
                onChange={() => void handleToggleAllowRequests()}
                className="accent-[#7000FF] w-4 h-4"
              />
            </label>

            <div className="flex items-center justify-between pt-2">
              <Link
                to="/settings"
                onClick={() => setMsgSettingsOpen(false)}
                className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
              >
                Open Full Privacy &amp; Blocked List →
              </Link>
              <button
                type="button"
                onClick={() => setMsgSettingsOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
