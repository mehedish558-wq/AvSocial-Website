import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { canonicalDmRoom, sendChatMessage } from '../lib/chatService';
import {
  deleteStory,
  fetchStoryEngagement,
  formatRelativeTime,
  reactToStory,
  recordStoryView,
  type StoryReactionItem,
  type StoryViewerItem,
} from '../lib/feedService';
import { resolveMediaUrl } from '../lib/mediaUrl';
import type { ReelItem, StoryItem } from '../types/avsocial';
import { PrivateImage, PrivateVideo, UserAvatar } from './PrivateMedia';

interface StoriesBarProps {
  stories: StoryItem[];
  reels?: ReelItem[];
  onStoryDeleted: (storyId: string) => void;
}

const STORY_REACTIONS = ['❤️', '🔥', '😂', '😮', '👏'];

export const StoriesBar: React.FC<StoriesBarProps> = ({
  stories,
  reels = [],
  onStoryDeleted,
}) => {
  const { user, session, config } = useAuth();
  const navigate = useNavigate();

  const [viewerStories, setViewerStories] = useState<StoryItem[] | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const [viewers, setViewers] = useState<StoryViewerItem[]>([]);
  const [reactions, setReactions] = useState<StoryReactionItem[]>([]);
  const [showViewersModal, setShowViewersModal] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const groupedUsers = useMemo(() => {
    const map = new Map<string, StoryItem[]>();
    for (const s of stories) {
      const key = s.username.toLowerCase();
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return Array.from(map.values());
  }, [stories]);

  const currentStory = viewerStories?.[activeIndex] ?? null;

  useEffect(() => {
    if (!currentStory || !user?.handle) return;
    const myHandle = user.handle.toLowerCase();
    const storyOwner = currentStory.username.toLowerCase();
    if (storyOwner !== myHandle) {
      void recordStoryView({
        storyId: currentStory.remoteId,
        viewerUid: user.uid,
        viewerHandle: user.handle,
        viewerName: user.name || user.handle,
        viewerAvatarType: user.avatar_type || 'default',
        viewerAvatarPath: user.avatar_type || null,
      });
    }
    void fetchStoryEngagement(currentStory.remoteId)
      .then((res) => {
        setViewers(res.viewers);
        setReactions(res.reactions);
      })
      .catch(() => {
        setViewers([]);
        setReactions([]);
      });
  }, [currentStory?.remoteId, user?.uid, user?.handle, user?.name, user?.avatar_type]);

  useEffect(() => {
    if (!viewerStories || !currentStory || paused || showViewersModal) return;
    const isVideo =
      currentStory.mediaType === 'video' ||
      Boolean(currentStory.mimeType?.startsWith('video/'));
    if (isVideo) return;

    const timer = window.setTimeout(() => {
      if (activeIndex < viewerStories.length - 1) {
        setActiveIndex((i) => i + 1);
      } else {
        setViewerStories(null);
      }
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [viewerStories, currentStory, activeIndex, paused, showViewersModal]);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => setFeedbackToast(null), 2000);
  };

  const handleReact = async (emoji: string) => {
    if (!currentStory || !user?.uid || !user?.handle) return;
    try {
      await reactToStory({
        storyId: currentStory.remoteId,
        userId: user.uid,
        username: user.handle,
        userAvatarType: user.avatar_type || 'default',
        userAvatarPath: user.avatar_type || null,
        emoji,
      });
      showToast(`Sent ${emoji}`);
      const res = await fetchStoryEngagement(currentStory.remoteId);
      setReactions(res.reactions);
    } catch {
      showToast('Failed to send reaction');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStory || !user?.handle || !replyText.trim()) return;
    setSendingReply(true);
    setPaused(true);
    try {
      await sendChatMessage({
        roomId: canonicalDmRoom(user.handle, currentStory.username),
        senderName: user.name || user.handle,
        senderHandle: user.handle,
        receiverHandle: currentStory.username,
        senderAvatarPath: user.avatar_path || user.avatar_type || null,
        text: `Replied to your story${currentStory.caption ? ` ("${currentStory.caption.slice(0, 40)}")` : ''}: ${replyText.trim()}`,
      });
      setReplyText('');
      showToast(`Reply sent to @${currentStory.username}`);
    } catch {
      showToast('Could not send reply');
    } finally {
      setSendingReply(false);
    }
  };

  if (!config.app.enable_stories) {
    return null;
  }

  const handleOpenGroup = (group: StoryItem[]) => {
    setViewerStories(group);
    setActiveIndex(0);
    setPaused(false);
  };

  const handleDeleteCurrent = async () => {
    if (!currentStory?.remoteId) return;
    if (!window.confirm('Delete this story?')) return;
    await deleteStory(currentStory.remoteId, currentStory.storagePath, session?.access_token);
    onStoryDeleted(currentStory.remoteId);
    if (!viewerStories || viewerStories.length <= 1) {
      setViewerStories(null);
    } else {
      const remaining = viewerStories.filter((s) => s.remoteId !== currentStory.remoteId);
      setViewerStories(remaining);
      setActiveIndex((i) => Math.min(i, remaining.length - 1));
    }
  };

  const canDeleteCurrent = Boolean(
    currentStory &&
      user &&
      (currentStory.username.toLowerCase() === (user.handle || '').toLowerCase() ||
        currentStory.username.toLowerCase() === (user.name || '').toLowerCase() ||
        ['ADMIN', 'SUPER_ADMIN'].includes(String(user.role || '').toUpperCase()))
  );

  const visibleReels = reels.slice(0, 10);

  return (
    <>
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 shadow-sm">
        <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
          {/* Facebook-Style Create Story Portrait Card */}
          <button
            type="button"
            onClick={() => navigate('/create?tab=story')}
            className="w-[126px] sm:w-[140px] h-[220px] rounded-2xl overflow-hidden border border-gray-200 dark:border-[#2D303A] bg-white dark:bg-[#1E2028] flex flex-col shrink-0 group shadow-sm hover:border-[#7000FF] transition-all text-left"
          >
            <div className="flex-1 w-full bg-gradient-to-br from-[#7000FF]/20 to-[#E1306C]/20 relative overflow-hidden">
              <PrivateImage
                srcPath={user?.avatar_path || user?.avatar_type}
                alt={user?.name || 'Create story'}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                fallback={
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7000FF] to-[#E1306C] text-white text-3xl font-black">
                    {(user?.name?.[0] || 'A').toUpperCase()}
                  </div>
                }
              />
            </div>
            <div className="h-[62px] w-full bg-white dark:bg-[#1E2028] relative flex flex-col items-center justify-end pb-2.5 px-2">
              <span className="w-9 h-9 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] border-4 border-white dark:border-[#1E2028] flex items-center justify-center -mt-6 mb-1 shadow-md">
                <Plus className="w-4 h-4 text-white" />
              </span>
              <span className="text-[11px] font-extrabold text-gray-900 dark:text-white truncate">
                Create Story
              </span>
            </div>
          </button>

          {/* Facebook-Style Story Portrait Cards */}
          {groupedUsers.map((group) => {
            const first = group[0];
            const mediaRef = first.storagePath || first.imageRes;
            const hasMedia = Boolean(resolveMediaUrl(mediaRef));
            const isVideo =
              first.mediaType === 'video' || Boolean(first.mimeType?.startsWith('video/'));

            return (
              <button
                key={first.remoteId || first.username}
                type="button"
                onClick={() => handleOpenGroup(group)}
                className="w-[126px] sm:w-[140px] h-[220px] rounded-2xl overflow-hidden border border-gray-200 dark:border-[#2D303A] bg-black relative shrink-0 group shadow-sm text-left"
              >
                {hasMedia ? (
                  isVideo ? (
                    <PrivateVideo
                      srcPath={mediaRef}
                      autoPlayInView={false}
                      preload="metadata"
                      muted
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <PrivateImage
                      srcPath={mediaRef}
                      alt={first.caption || first.username}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )
                ) : (
                  <div className="w-full h-full p-3 bg-gradient-to-br from-[#7000FF] to-[#E1306C] flex items-center justify-center text-center">
                    <p className="text-xs font-bold text-white line-clamp-4">{first.caption}</p>
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35 pointer-events-none" />

                <div className="absolute top-2.5 left-2.5">
                  <UserAvatar
                    name={first.username}
                    avatarPath={first.userAvatarPath || first.userAvatarType}
                    size="sm"
                    storyRing
                  />
                </div>

                {group.length > 1 && (
                  <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold">
                    {group.length}
                  </span>
                )}

                <div className="absolute inset-x-2.5 bottom-2.5">
                  <p className="text-xs font-extrabold text-white truncate drop-shadow">
                    {first.username}
                  </p>
                  {first.caption && hasMedia && (
                    <p className="text-[10px] text-zinc-200 truncate">{first.caption}</p>
                  )}
                </div>
              </button>
            );
          })}

          {/* Always Show Up to 10 Reels Cards in Tray alongside Stories */}
          {visibleReels.map((reel) => {
            const posterRef = reel.thumbnailPath;
            const vidRef = reel.storagePath || reel.videoUrl || reel.imageRes;
            return (
              <button
                key={`tray_reel_${reel.remoteId || reel.id}`}
                type="button"
                onClick={() => navigate(`/reels/${reel.remoteId || reel.id}`)}
                className="w-[126px] sm:w-[140px] h-[220px] rounded-2xl overflow-hidden border border-gray-200 dark:border-[#2D303A] bg-black relative shrink-0 group shadow-sm text-left"
              >
                {posterRef && resolveMediaUrl(posterRef) ? (
                  <PrivateImage
                    srcPath={posterRef}
                    alt={reel.caption || 'Reel preview'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <PrivateVideo
                    srcPath={vidRef}
                    autoPlayInView={false}
                    preload="metadata"
                    muted
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/35 pointer-events-none" />

                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                  <UserAvatar
                    name={reel.author}
                    avatarPath={reel.userAvatarPath || reel.avatarType}
                    size="xs"
                  />
                  <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white text-[9px] font-extrabold inline-flex items-center gap-0.5 shadow">
                    <Film className="w-2.5 h-2.5" /> Reel
                  </span>
                </div>

                <div className="absolute inset-x-2.5 bottom-2.5 space-y-0.5">
                  <p className="text-xs font-extrabold text-white truncate drop-shadow">
                    @{reel.handle || reel.author}
                  </p>
                  <p className="text-[10px] text-zinc-200 truncate">
                    {reel.caption || reel.music || 'Watch Reel'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Story Viewer Modal */}
      {viewerStories && currentStory && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4">
          <div className="relative w-full max-w-md h-[85vh] bg-[#17181E] border border-[#2D303A] rounded-3xl overflow-hidden flex flex-col">
            {/* Progress Bars */}
            <div className="absolute top-3 inset-x-3 z-20 flex gap-1">
              {viewerStories.map((s, idx) => (
                <div key={s.remoteId || idx} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      idx <= activeIndex ? 'bg-white' : 'bg-transparent'
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* Viewer Header */}
            <div className="absolute top-6 inset-x-4 z-20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserAvatar
                  name={currentStory.username}
                  avatarPath={currentStory.userAvatarPath || currentStory.userAvatarType}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-bold text-white">{currentStory.username}</p>
                  <p className="text-[10px] text-zinc-300">
                    {formatRelativeTime(currentStory.timestamp)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="p-2 rounded-full bg-black/50 text-white hover:bg-black/70"
                >
                  {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                {canDeleteCurrent && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCurrent()}
                    className="p-2 rounded-full bg-black/50 text-red-400 hover:bg-black/70"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerStories(null)}
                  className="p-2 rounded-full bg-black/50 text-white hover:bg-black/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Media Content */}
            <div className="flex-1 bg-black flex items-center justify-center relative">
              {(() => {
                const mediaRef = currentStory.storagePath || currentStory.imageRes;
                const hasMedia = Boolean(resolveMediaUrl(mediaRef));
                const isVideo =
                  currentStory.mediaType === 'video' ||
                  Boolean(currentStory.mimeType?.startsWith('video/'));

                if (!hasMedia) {
                  return (
                    <div className="p-8 text-center bg-gradient-to-br from-[#7000FF] to-[#E1306C] w-full h-full flex items-center justify-center">
                      <p className="text-xl font-bold text-white leading-relaxed">
                        {currentStory.caption}
                      </p>
                    </div>
                  );
                }

                if (isVideo) {
                  return (
                    <PrivateVideo
                      srcPath={mediaRef}
                      autoPlay
                      className="w-full h-full object-contain"
                    />
                  );
                }

                return (
                  <PrivateImage
                    srcPath={mediaRef}
                    alt={currentStory.caption || 'Story'}
                    className="w-full h-full object-contain"
                  />
                );
              })()}

              {/* Prev / Next Controls */}
              {activeIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => i - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 text-white hover:bg-black/70"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {activeIndex < viewerStories.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => i + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/50 text-white hover:bg-black/70"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Story Caption */}
            {currentStory.caption && resolveMediaUrl(currentStory.storagePath || currentStory.imageRes) && (
              <div className="px-4 py-2 bg-black/80 text-center text-xs text-white">
                {currentStory.caption}
              </div>
            )}

            {/* Toast feedback */}
            {feedbackToast && (
              <div className="absolute bottom-20 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-white text-black text-xs font-bold shadow-lg z-30">
                {feedbackToast}
              </div>
            )}

            {/* Interactive Story Footer: Viewers (Owner) OR Reactions + DM Reply (Viewer) */}
            <div className="p-3 bg-black/90 border-t border-white/10 space-y-2">
              {canDeleteCurrent ? (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setPaused(true);
                      setShowViewersModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
                  >
                    <Eye className="w-3.5 h-3.5 text-purple-300" />
                    <span>{viewers.length} Viewers · {reactions.length} Reactions</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2">
                    {STORY_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleReact(emoji)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 hover:scale-110 transition-transform text-base flex items-center justify-center"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleSendReply} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onFocus={() => setPaused(true)}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply to @${currentStory.username}...`}
                      className="flex-1 px-3.5 py-2 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-purple-400"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="p-2 rounded-full bg-[#7000FF] text-white disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* Owner Viewers & Reactions Drawer */}
            {showViewersModal && (
              <div className="absolute inset-0 bg-black/95 z-40 flex flex-col p-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <h4 className="text-sm font-black text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-purple-400" />
                    Story Insights ({viewers.length} views · {reactions.length} reactions)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowViewersModal(false)}
                    className="p-1.5 rounded-full bg-white/10 text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto py-3 space-y-2">
                  {reactions.length > 0 && (
                    <div className="mb-3">
                      <p className="text-[11px] font-bold text-zinc-400 uppercase mb-1.5">
                        Reactions
                      </p>
                      <div className="space-y-1.5">
                        {reactions.map((r) => (
                          <div key={r.id} className="flex items-center justify-between text-xs text-white">
                            <span>@{r.username}</span>
                            <span className="text-base">{r.emoji}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="text-[11px] font-bold text-zinc-400 uppercase">Viewers</p>
                  {viewers.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">No viewers yet.</p>
                  ) : (
                    viewers.map((v) => (
                      <div key={v.id} className="flex items-center gap-2.5 py-1.5">
                        <UserAvatar
                          name={v.viewerName}
                          avatarPath={v.viewerAvatarPath || v.viewerAvatarType}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{v.viewerName}</p>
                          <p className="text-[10px] text-zinc-400 truncate">@{v.viewerHandle}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
