import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  copyTextReliable,
  recordShareEvent,
  type SharePayload,
} from '../lib/shareService';

interface ShareSheetModalProps {
  payload: SharePayload | null;
  onClose: () => void;
  onShared?: () => void;
}

export const ShareSheetModal: React.FC<ShareSheetModalProps> = ({
  payload,
  onClose,
  onShared,
}) => {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  if (!payload) return null;

  const triggerRecord = () => {
    void recordShareEvent(payload.kind, payload.remoteId);
    onShared?.();
  };

  const handleCopy = async () => {
    const ok = await copyTextReliable(payload.url);
    if (ok) {
      setCopied(true);
      triggerRecord();
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: payload.title,
        text: payload.shareText,
        url: payload.url,
      });
      triggerRecord();
      onClose();
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleShareToChat = () => {
    triggerRecord();
    onClose();
    if (!session) {
      navigate(`/auth?redirect=${encodeURIComponent(`/messages?shareText=${encodeURIComponent(payload.shareText)}`)}`);
      return;
    }
    navigate(`/messages?shareText=${encodeURIComponent(payload.shareText)}`);
  };

  const encodedText = encodeURIComponent(payload.shareText);
  const encodedUrl = encodeURIComponent(payload.url);

  const externalTargets = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedText}`,
      className: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    },
    {
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(payload.title)}`,
      className: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
    },
    {
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      className: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    },
    {
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodedText}`,
      className: 'bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 border-gray-200 dark:border-zinc-700',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-gray-900 dark:text-white">Share Link</h3>
              <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate max-w-[260px]">
                {payload.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {payload.subtitle && (
          <p className="text-xs text-gray-600 dark:text-zinc-300 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl p-3 line-clamp-2">
            {payload.subtitle}
          </p>
        )}

        {/* Copy Link Input */}
        <div className="flex items-center gap-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl p-1.5 pl-3">
          <input
            type="text"
            readOnly
            value={payload.url}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 bg-transparent text-xs text-gray-700 dark:text-zinc-200 focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-[#7000FF] hover:bg-[#5E00D9] text-white'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
        </div>

        {/* Direct In-App / System Share */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShareToChat}
            className="py-2.5 px-3 rounded-xl bg-purple-50 dark:bg-purple-500/15 border border-purple-200 dark:border-purple-500/30 text-purple-700 dark:text-purple-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Send in Chat
          </button>

          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-[#23252E] border border-gray-200 dark:border-[#2D303A] text-gray-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function'
              ? 'Device Share'
              : 'Copy & Share'}
          </button>
        </div>

        {/* External Platforms */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider">
            Share externally
          </div>
          <div className="grid grid-cols-2 gap-2">
            {externalTargets.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                onClick={triggerRecord}
                className={`py-2 px-3 rounded-xl border text-xs font-bold text-center hover:opacity-90 ${item.className}`}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
