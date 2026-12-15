import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Bell,
  BellOff,
  Check,
  Film,
  Flag,
  Languages,
  Palette,
  Phone,
  Pin,
  PinOff,
  ShieldCheck,
  Timer,
  Trash2,
  User,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { PrivateImage, UserAvatar, VerifiedBadge } from './PrivateMedia';
import type { ChatConversationSummary, ChatMessageItem, VanishModeKey } from '../types/avsocial';

export interface ChatThemeOption {
  name: string;
  bubbleClass: string;
  swatchClass: string;
}

export const CHAT_THEMES: ChatThemeOption[] = [
  {
    name: 'Classic AvSocial',
    bubbleClass: 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white',
    swatchClass: 'from-[#7000FF] to-[#E1306C]',
  },
  {
    name: 'Cyber Glow',
    bubbleClass: 'bg-gradient-to-r from-[#6C5CE7] to-[#00CEC9] text-white',
    swatchClass: 'from-[#6C5CE7] to-[#00CEC9]',
  },
  {
    name: 'Sunset Peach',
    bubbleClass: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white',
    swatchClass: 'from-rose-500 to-amber-500',
  },
  {
    name: 'Emerald Mint',
    bubbleClass: 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white',
    swatchClass: 'from-emerald-600 to-teal-500',
  },
];

interface ChatDetailsPanelProps {
  conversation: ChatConversationSummary;
  messages: ChatMessageItem[];
  autoTranslateOutgoing: boolean;
  autoTranslateIncoming: boolean;
  chatThemeName: string;
  defaultReaction: string;
  vanishMode: VanishModeKey;
  isMuted: boolean;
  isPinned: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onToggleMute: () => void;
  onTogglePin: () => void;
  onToggleOutgoingTranslate: () => void;
  onToggleIncomingTranslate: () => void;
  onSelectTheme: (themeName: string) => void;
  onSelectDefaultReaction: (emoji: string) => void;
  onOpenVanishModal: () => void;
  onClearChat: () => void;
  onToggleBlock: () => void;
  onReportChat: (reason: string) => Promise<void>;
}

export const ChatDetailsPanel: React.FC<ChatDetailsPanelProps> = ({
  conversation,
  messages,
  autoTranslateOutgoing,
  autoTranslateIncoming,
  chatThemeName,
  defaultReaction,
  vanishMode,
  isMuted,
  isPinned,
  isBlocked,
  onClose,
  onVoiceCall,
  onVideoCall,
  onToggleMute,
  onTogglePin,
  onToggleOutgoingTranslate,
  onToggleIncomingTranslate,
  onSelectTheme,
  onSelectDefaultReaction,
  onOpenVanishModal,
  onClearChat,
  onToggleBlock,
  onReportChat,
}) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const sharedMedia = messages.filter(
    (m) =>
      ['image', 'video', 'audio'].includes(m.mediaType) &&
      Boolean(m.storagePath || m.mediaUrl)
  );

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setSubmittingReport(true);
    try {
      await onReportChat(reportReason.trim());
      setReportOpen(false);
      setReportReason('');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F1014]">
      {/* Panel Top Bar */}
      <div className="px-4 py-3.5 border-b border-gray-200 dark:border-[#2D303A] flex items-center justify-between sticky top-0 bg-white dark:bg-[#0F1014] z-10">
        <span className="text-xs font-black uppercase tracking-wider text-gray-800 dark:text-zinc-200">
          Chat Details &amp; Options
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Back to Active Users"
          className="p-1.5 rounded-lg bg-gray-100 dark:bg-[#17181E] text-gray-600 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 1. Profile Header */}
        <div className="flex flex-col items-center text-center space-y-2 pb-3 border-b border-gray-200 dark:border-[#2D303A]">
          <div className="p-1 rounded-full bg-gradient-to-tr from-[#7000FF] via-[#E1306C] to-[#FFB800]">
            <div className="p-0.5 rounded-full bg-white dark:bg-[#0F1014]">
              <UserAvatar
                name={conversation.partnerName}
                avatarPath={conversation.partnerAvatar}
                size="lg"
              />
            </div>
          </div>

          <div>
            <div className="inline-flex items-center gap-1">
              <h3 className="text-sm font-black text-gray-900 dark:text-white">
                {conversation.partnerName}
              </h3>
              <VerifiedBadge
                verified={conversation.partnerVerified}
                badgeType={conversation.partnerBadgeType}
                className="w-4 h-4"
              />
            </div>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              @{conversation.partnerHandle}
            </p>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-5 gap-1.5 w-full pt-2">
            <button
              type="button"
              onClick={onVoiceCall}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-gray-50 dark:bg-[#17181E] hover:bg-gray-100 dark:hover:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-200"
            >
              <Phone className="w-4 h-4 text-emerald-500" />
              Audio
            </button>
            <button
              type="button"
              onClick={onVideoCall}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-gray-50 dark:bg-[#17181E] hover:bg-gray-100 dark:hover:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-200"
            >
              <Video className="w-4 h-4 text-purple-500" />
              Video
            </button>
            <Link
              to={`/@${conversation.partnerHandle}`}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-gray-50 dark:bg-[#17181E] hover:bg-gray-100 dark:hover:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-200"
            >
              <User className="w-4 h-4 text-blue-500" />
              Profile
            </Link>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-gray-50 dark:bg-[#17181E] hover:bg-gray-100 dark:hover:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-200"
            >
              {isMuted ? (
                <BellOff className="w-4 h-4 text-amber-500" />
              ) : (
                <Bell className="w-4 h-4 text-gray-600 dark:text-zinc-300" />
              )}
              {isMuted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={onTogglePin}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-gray-50 dark:bg-[#17181E] hover:bg-gray-100 dark:hover:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-200"
            >
              {isPinned ? (
                <PinOff className="w-4 h-4 text-pink-500" />
              ) : (
                <Pin className="w-4 h-4 text-gray-600 dark:text-zinc-300" />
              )}
              {isPinned ? 'Unpin' : 'Pin'}
            </button>
          </div>
        </div>

        {/* 2. AI Bidirectional Translation */}
        <div className="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-[#17181E] border border-purple-200 dark:border-[#2D303A] space-y-3">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-xs font-black text-gray-900 dark:text-white">
              AI Auto-Translate (This Chat)
            </span>
          </div>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-gray-800 dark:text-zinc-200">
                Outgoing → English
              </div>
              <div className="text-[10px] text-gray-500 dark:text-zinc-400">
                Convert Banglish/Bangla before sending
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoTranslateOutgoing}
              onChange={onToggleOutgoingTranslate}
              className="accent-[#7000FF] w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-purple-200/60 dark:border-[#2D303A]">
            <div>
              <div className="text-xs font-bold text-gray-800 dark:text-zinc-200">
                Incoming → Bangla
              </div>
              <div className="text-[10px] text-gray-500 dark:text-zinc-400">
                Auto-show Bangla translation on replies
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoTranslateIncoming}
              onChange={onToggleIncomingTranslate}
              className="accent-[#7000FF] w-4 h-4"
            />
          </label>
        </div>

        {/* 3. Theme & Quick Reaction */}
        <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-gray-900 dark:text-white inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-pink-500" /> Chat Theme
            </span>
            <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">
              {chatThemeName}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {CHAT_THEMES.map((t) => {
              const selected = chatThemeName === t.name;
              return (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => onSelectTheme(t.name)}
                  title={t.name}
                  className={`h-8 rounded-lg bg-gradient-to-r ${t.swatchClass} flex items-center justify-center ${
                    selected ? 'ring-2 ring-gray-900 dark:ring-white ring-offset-1' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  {selected && <Check className="w-4 h-4 text-white" />}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-[#2D303A]">
            <span className="text-xs font-bold text-gray-800 dark:text-zinc-200">
              Quick Emoji
            </span>
            <div className="flex items-center gap-1">
              {['❤️', '🔥', '😂', '👏'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => onSelectDefaultReaction(em)}
                  className={`w-7 h-7 rounded-full text-sm flex items-center justify-center ${
                    defaultReaction === em
                      ? 'bg-purple-100 dark:bg-purple-500/25 ring-1 ring-purple-500'
                      : 'hover:bg-gray-200 dark:hover:bg-white/10'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Privacy & Vanish Mode */}
        <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] space-y-2.5">
          <button
            type="button"
            onClick={onOpenVanishModal}
            className="w-full flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-500" />
              <div>
                <div className="text-xs font-bold text-gray-900 dark:text-white">
                  Vanish Mode
                </div>
                <div className="text-[10px] text-gray-500 dark:text-zinc-400">
                  Disappearing message timer
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-purple-600 dark:text-purple-400">
              {vanishMode.replace('_', ' ')}
            </span>
          </button>

          <div className="flex items-center gap-2 pt-2 border-t border-gray-200 dark:border-[#2D303A]">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <div className="text-[11px] text-gray-600 dark:text-zinc-400">
              Protected by AvSocial Private Media &amp; Vanish Sync
            </div>
          </div>
        </div>

        {/* 5. Shared Media */}
        <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-gray-900 dark:text-white">
              Shared Media ({sharedMedia.length})
            </span>
          </div>
          {sharedMedia.length === 0 ? (
            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
              No photos, videos, or voice notes shared yet.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {sharedMedia.slice(0, 8).map((m) => (
                <div
                  key={m.remoteId}
                  className="aspect-square rounded-lg overflow-hidden bg-gray-200 dark:bg-zinc-800 flex items-center justify-center"
                >
                  {m.mediaType === 'image' ? (
                    <PrivateImage
                      srcPath={m.storagePath || m.mediaUrl}
                      alt="Shared media"
                      className="w-full h-full object-cover"
                    />
                  ) : m.mediaType === 'video' ? (
                    <Film className="w-4 h-4 text-blue-500" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-pink-500" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Management & Safety */}
        <div className="p-2 rounded-2xl bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] divide-y divide-gray-200 dark:divide-[#2D303A]">
          <button
            type="button"
            onClick={onClearChat}
            className="w-full px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 rounded-t-xl text-left"
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            Clear Chat History
          </button>

          <button
            type="button"
            onClick={onToggleBlock}
            className="w-full px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-left"
          >
            <Ban className="w-4 h-4" />
            {isBlocked ? `Unblock @${conversation.partnerHandle}` : `Block @${conversation.partnerHandle}`}
          </button>

          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            className="w-full px-3 py-2.5 flex items-center gap-2.5 text-xs font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-b-xl text-left"
          >
            <Flag className="w-4 h-4" />
            Report Conversation
          </button>
        </div>

        {reportOpen && (
          <form onSubmit={(e) => void handleReportSubmit(e)} className="space-y-2 pt-1">
            <textarea
              rows={2}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingReport}
              className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
            >
              {submittingReport ? 'Submitting...' : 'Submit Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
