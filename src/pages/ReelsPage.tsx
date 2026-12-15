import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Film,
  Flag,
  Lock,
  Maximize2,
  MessageCircle,
  Minimize2,
  Music,
  Plus,
  Repeat2,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  deletePost,
  reportContent,
  togglePostReaction,
  togglePostRepost,
  togglePostSave,
  type AuthorBadgeInfo,
} from '../lib/feedService';
import {
  addReelComment,
  deleteReel,
  fetchReelComments,
  fetchReelsFeed,
  fetchSingleReel,
  POST_REACTIONS,
  toggleReelReaction,
  toggleReelRepost,
  toggleReelSave,
} from '../lib/reelsService';
import { createReelSharePayload, type SharePayload } from '../lib/shareService';
import {
  prefetchPrivateMedia,
  usePrivateMediaUrl,
  UserAvatar,
  VerifiedBadge,
} from '../components/PrivateMedia';
import { ShareSheetModal } from '../components/ShareSheetModal';
import type { CommentItem, PostReactionCode, ReelItem } from '../types/avsocial';

const REEL_EFFECT_FILTERS: Record<string, string> = {
  Cinematic: 'contrast(1.12) saturate(0.9)',
  'Warm Sunset': 'sepia(0.28) saturate(1.28)',
  'Vivid Glow': 'saturate(1.4) brightness(1.06)',
  Noir: 'grayscale(1) contrast(1.2)',
  Retro: 'sepia(0.45) contrast(0.95)',
};

const ReelVideoStage: React.FC<{
  reel: ReelItem;
  isActive: boolean;
  muted: boolean;
  onForceMute: () => void;
  onDoubleTapLike: () => void;
}> = ({ reel, isActive, muted, onForceMute, onDoubleTapLike }) => {
  const mediaRef = reel.storagePath || reel.videoUrl || reel.imageRes;
  const videoUrl = usePrivateMediaUrl(mediaRef);
  const posterUrl = usePrivateMediaUrl(reel.thumbnailPath);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [heartBurst, setHeartBurst] = useState(false);

  const effectiveMuted = muted || reel.isAudioMuted;

  const attemptPlay = useCallback(() => {
    const el = videoElRef.current;
    if (!el || !videoUrl || !isActive) return;
    el.muted = effectiveMuted;
    el.playsInline = true;
    el.play()
      .then(() => {
        setPaused(false);
        setBuffering(false);
      })
      .catch(() => {
        if (!el.muted) {
          el.muted = true;
          onForceMute();
          el.play()
            .then(() => {
              setPaused(false);
              setBuffering(false);
            })
            .catch(() => undefined);
        }
      });
  }, [effectiveMuted, isActive, onForceMute, videoUrl]);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.muted = effectiveMuted;
    if (isActive && videoUrl) {
      attemptPlay();
    } else {
      el.pause();
      el.currentTime = 0;
    }
  }, [attemptPlay, effectiveMuted, isActive, videoUrl]);

  const handleTapToggle = () => {
    const el = videoElRef.current;
    if (!el) return;
    if (el.paused) {
      el.muted = effectiveMuted;
      el.play().catch(() => undefined);
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  };

  const handleDoubleClick = () => {
    setHeartBurst(true);
    onDoubleTapLike();
    window.setTimeout(() => setHeartBurst(false), 750);
  };

  return (
    <div
      onClick={handleTapToggle}
      onDoubleClick={handleDoubleClick}
      className="w-full h-full relative cursor-pointer bg-black select-none flex items-center justify-center"
    >
      {videoUrl ? (
        <video
          ref={videoElRef}
          src={videoUrl}
          poster={posterUrl || undefined}
          autoPlay={isActive}
          loop
          playsInline
          preload="auto"
          muted={effectiveMuted}
          onLoadStart={() => setBuffering(true)}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => {
            setBuffering(false);
            attemptPlay();
          }}
          onPlaying={() => setBuffering(false)}
          onLoadedData={() => {
            setBuffering(false);
            attemptPlay();
          }}
          style={{
            filter: reel.effectName ? REEL_EFFECT_FILTERS[reel.effectName] || 'none' : 'none',
          }}
          className="w-full h-full object-contain"
        />
      ) : null}

      {(!videoUrl || buffering) && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-full border-2 border-white/25 border-t-white animate-spin" />
        </div>
      )}

      {paused && !buffering && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-14 h-14 rounded-full bg-black/55 text-white flex items-center justify-center text-sm font-bold">
            Paused
          </div>
        </div>
      )}

      {heartBurst && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-7xl animate-ping drop-shadow-2xl">❤️</span>
        </div>
      )}
    </div>
  );
};

const HiddenReelPreloader: React.FC<{ reel: ReelItem }> = ({ reel }) => {
  const mediaRef = reel.storagePath || reel.videoUrl || reel.imageRes;
  const videoUrl = usePrivateMediaUrl(mediaRef);
  if (!videoUrl) return null;
  return <video src={videoUrl} preload="auto" muted playsInline className="hidden" />;
};

export const ReelsPage: React.FC = () => {
  const { id: singleReelId } = useParams<{ id: string }>();
  const { user, session, activePage, config } = useAuth();
  const navigate = useNavigate();

  const [reels, setReels] = useState<ReelItem[]>([]);
  const [badgesByHandle, setBadgesByHandle] = useState<Record<string, AuthorBadgeInfo>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const [muted, setMuted] = useState(true);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const lastWheelAtRef = useRef(0);

  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingAvatarPath = activePage ? activePage.avatar_url : user?.avatar_type;

  const loadReels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (singleReelId) {
        const res = await fetchSingleReel(singleReelId, user?.uid, user?.handle);
        setReels(res.reel ? [res.reel] : []);
        setBadgesByHandle(res.badgesByHandle);
      } else {
        const res = await fetchReelsFeed({
          currentUid: user?.uid,
          currentHandle: user?.handle,
          limit: 25,
          offset: 0,
        });
        setReels(res.reels);
        setBadgesByHandle(res.badgesByHandle);
      }
      setActiveIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reels.');
    } finally {
      setLoading(false);
    }
  }, [singleReelId, user?.handle, user?.uid]);

  useEffect(() => {
    void loadReels();
  }, [loadReels]);

  const currentReel = reels[activeIdx] ?? null;
  const nextReel = reels[activeIdx + 1] ?? null;

  // Prefetch next 2 reels for instant playback when scrolling
  useEffect(() => {
    for (const offset of [0, 1, 2]) {
      const target = reels[activeIdx + offset];
      if (!target) continue;
      prefetchPrivateMedia(target.storagePath || target.videoUrl || target.imageRes);
      if (target.thumbnailPath) prefetchPrivateMedia(target.thumbnailPath);
    }
  }, [activeIdx, reels]);

  // Refresh comments whenever switching reel while comments drawer is open
  useEffect(() => {
    if (!commentsOpen || !currentReel) return;
    setLoadingComments(true);
    void fetchReelComments(currentReel.remoteId)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoadingComments(false));
  }, [commentsOpen, currentReel?.remoteId]);

  const goPrev = useCallback(() => {
    setShowReactionPicker(false);
    setActiveIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setShowReactionPicker(false);
    setActiveIdx((i) => Math.min(reels.length - 1, i + 1));
  }, [reels.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, isFullScreen]);

  const handleStageWheel = (e: React.WheelEvent) => {
    if (reels.length <= 1) return;
    const now = Date.now();
    if (now - lastWheelAtRef.current < 420) return;
    if (Math.abs(e.deltaY) < 18) return;
    lastWheelAtRef.current = now;
    if (e.deltaY > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  if (!config.app.enable_reels) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
        <Film className="w-8 h-8 text-pink-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Reels Paused</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Reels are currently paused by the administrator in AvSocial Admin.
        </p>
      </div>
    );
  }

  const updateCurrentReel = (updater: (r: ReelItem) => ReelItem) => {
    if (!currentReel) return;
    setReels((prev) => prev.map((r, idx) => (idx === activeIdx ? updater(r) : r)));
  };

  const handleReact = async (code?: PostReactionCode) => {
    if (!currentReel || !user?.uid) return;
    setShowReactionPicker(false);
    const snapshot = currentReel;
    const nextLiked = code ? true : !currentReel.isLiked;
    const nextReaction: PostReactionCode | null = code ?? (nextLiked ? 'LIKE' : null);
    const delta = nextLiked && !currentReel.isLiked ? 1 : !nextLiked && currentReel.isLiked ? -1 : 0;

    updateCurrentReel((r) => ({
      ...r,
      isLiked: nextLiked,
      userReaction: nextReaction,
      likesCount: Math.max(0, r.likesCount + delta),
    }));

    try {
      if (snapshot.isVideoPostFallback) {
        await togglePostReaction(snapshot.id, user.uid, nextLiked, nextReaction);
      } else {
        await toggleReelReaction(snapshot.id, user.uid, nextLiked, nextReaction);
      }
    } catch {
      updateCurrentReel(() => snapshot);
    }
  };

  const handleSave = async () => {
    if (!currentReel || !user?.uid) return;
    const snapshot = currentReel;
    const nextSaved = !currentReel.isSaved;
    updateCurrentReel((r) => ({ ...r, isSaved: nextSaved }));
    try {
      if (snapshot.isVideoPostFallback) {
        await togglePostSave(snapshot.id, user.uid, nextSaved);
      } else {
        await toggleReelSave(snapshot.id, user.uid, nextSaved);
      }
    } catch {
      updateCurrentReel(() => snapshot);
    }
  };

  const handleRepost = async () => {
    if (!currentReel || !user?.uid) return;
    const snapshot = currentReel;
    const nextReposted = !currentReel.isReposted;
    updateCurrentReel((r) => ({ ...r, isReposted: nextReposted }));
    try {
      if (snapshot.isVideoPostFallback) {
        await togglePostRepost(snapshot.id, user.uid, nextReposted);
      } else {
        await toggleReelRepost(snapshot.id, user.uid, nextReposted);
      }
    } catch {
      updateCurrentReel(() => snapshot);
    }
  };

  const handleToggleComments = async () => {
    if (!currentReel) return;
    if (commentsOpen) {
      setCommentsOpen(false);
      return;
    }
    setCommentsOpen(true);
    setLoadingComments(true);
    try {
      const list = await fetchReelComments(currentReel.remoteId);
      setComments(list);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentReel || !user?.uid || !commentText.trim() || currentReel.commentsLocked) return;
    setPostingComment(true);
    try {
      const created = await addReelComment({
        reelId: currentReel.remoteId,
        userId: user.uid,
        username: actingName,
        userAvatarType: 'default',
        userAvatarPath: actingAvatarPath,
        text: commentText,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      updateCurrentReel((r) => ({ ...r, commentsCount: r.commentsCount + 1 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleShare = () => {
    if (!currentReel) return;
    setSharePayload(
      createReelSharePayload({
        remoteId: currentReel.remoteId,
        caption: currentReel.caption,
        authorName: currentReel.author || currentReel.handle,
        isVideoPostFallback: currentReel.isVideoPostFallback,
      })
    );
  };

  const handleDelete = async () => {
    if (!currentReel) return;
    if (!window.confirm('Delete this Reel permanently?')) return;
    try {
      if (currentReel.isVideoPostFallback) {
        await deletePost(currentReel.remoteId, currentReel.storagePath, session?.access_token);
      } else {
        await deleteReel(currentReel.remoteId, currentReel.storagePath, session?.access_token);
      }
      setReels((prev) => prev.filter((_, idx) => idx !== activeIdx));
      setActiveIdx((i) => Math.max(0, i - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete reel.');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentReel || !user?.handle || !reportReason.trim()) return;
    await reportContent({
      contentType: currentReel.isVideoPostFallback ? 'POST' : 'REEL',
      contentId: currentReel.remoteId,
      reporterHandle: user.handle,
      targetHandle: currentReel.handle,
      reason: reportReason,
    });
    setReportOpen(false);
    setReportReason('');
  };

  const badgeInfo = currentReel
    ? badgesByHandle[currentReel.handle.toLowerCase()]
    : undefined;
  const activeReaction = currentReel
    ? POST_REACTIONS.find((r) => r.code === currentReel.userReaction)
    : undefined;
  const canDelete = Boolean(
    currentReel &&
      user &&
      (currentReel.handle.toLowerCase() === (user.handle || '').toLowerCase() ||
        ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(String(user.role || '').toUpperCase()))
  );

  // Shared Right-Side Comment Panel (renders beside player in BOTH normal and fullscreen modes)
  const renderRightCommentPanel = () => {
    if (!commentsOpen || !currentReel) return null;
    return (
      <div
        onWheel={(e) => e.stopPropagation()}
        className={`bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl flex flex-col shadow-2xl shrink-0 ${
          isFullScreen
            ? 'w-[340px] sm:w-[380px] h-[88vh]'
            : 'w-full lg:w-[350px] h-[520px] lg:h-[82vh] lg:min-h-[580px]'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-gray-200 dark:border-[#2D303A] flex items-center justify-between">
          <h3 className="text-sm font-black text-gray-900 dark:text-white">
            Comments ({currentReel.commentsCount})
          </h3>
          <button
            type="button"
            onClick={() => setCommentsOpen(false)}
            className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loadingComments ? (
            <p className="text-xs text-gray-500 dark:text-zinc-400 text-center py-8">
              Loading comments...
            </p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-zinc-400 text-center py-8">
              No comments yet. Start the conversation!
            </p>
          ) : (
            comments.map((c) => (
              <div key={c.remoteId || c.id} className="flex items-start gap-2.5">
                <UserAvatar
                  name={c.username}
                  avatarPath={c.userAvatarPath || c.userAvatarType}
                  size="xs"
                />
                <div className="flex-1 bg-gray-100 dark:bg-[#0F1014] rounded-2xl px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-gray-900 dark:text-white truncate">
                      {c.username}
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-zinc-500 shrink-0">
                      {c.timeAgo}
                    </span>
                  </div>
                  <p className="text-gray-700 dark:text-zinc-200 mt-0.5 break-words">{c.text}</p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-3.5 border-t border-gray-200 dark:border-[#2D303A]">
          {currentReel.commentsLocked ? (
            <div className="flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-zinc-400 py-1.5">
              <Lock className="w-4 h-4" /> Comments are locked for this Reel.
            </div>
          ) : (
            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 px-3.5 py-2 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
              />
              <button
                type="submit"
                disabled={postingComment || !commentText.trim()}
                className="p-2 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    );
  };

  // Shared Reels Stage + Controls + Right Side Comments + Scroll Navigation
  const renderPlayerRow = () => {
    if (!currentReel) return null;

    return (
      <div
        onWheel={handleStageWheel}
        className={
          isFullScreen
            ? 'fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-3 sm:p-6 gap-4'
            : 'flex flex-col lg:flex-row items-center justify-center gap-4'
        }
      >
        {/* Top-Right Close Button in Full Screen */}
        {isFullScreen && (
          <button
            type="button"
            onClick={() => setIsFullScreen(false)}
            title="Exit Full Screen"
            className="fixed top-4 right-4 z-50 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
        )}

        {/* Up / Down Scroll Arrows (Both Normal and Full Screen) */}
        {reels.length > 1 && (
          <div className="hidden sm:flex flex-col gap-3 shrink-0">
            <button
              type="button"
              disabled={activeIdx === 0}
              onClick={goPrev}
              className={`w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-30 shadow-sm transition-colors ${
                isFullScreen
                  ? 'bg-white/15 text-white hover:bg-white/25'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-800 dark:text-white hover:border-[#7000FF]'
              }`}
              title="Previous Reel"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={activeIdx >= reels.length - 1}
              onClick={goNext}
              className={`w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-30 shadow-sm transition-colors ${
                isFullScreen
                  ? 'bg-white/15 text-white hover:bg-white/25'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-800 dark:text-white hover:border-[#7000FF]'
              }`}
              title="Next Reel"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Main 9:16 Video Player Container */}
        <div
          className={`relative bg-black rounded-3xl overflow-hidden border shadow-2xl shrink-0 ${
            isFullScreen
              ? 'w-full max-w-[540px] h-[90vh] border-white/15'
              : 'w-full max-w-[460px] sm:max-w-[500px] h-[82vh] min-h-[580px] border-gray-300 dark:border-[#2D303A]'
          }`}
        >
          <ReelVideoStage
            key={currentReel.remoteId}
            reel={currentReel}
            isActive={true}
            muted={muted}
            onForceMute={() => setMuted(true)}
            onDoubleTapLike={() => {
              if (!currentReel.isLiked) void handleReact('LOVE');
            }}
          />

          {/* Top Left Mute + Fullscreen Toggle + Badges */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="p-2 rounded-full bg-black/55 text-white hover:bg-black/75"
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted || currentReel.isAudioMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsFullScreen((fs) => !fs)}
                className="p-2 rounded-full bg-black/55 text-white hover:bg-black/75"
                title={isFullScreen ? 'Exit Full Screen' : 'Full Screen'}
              >
                {isFullScreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              {currentReel.isFeatured && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/85 text-black text-[10px] font-extrabold">
                  FEATURED
                </span>
              )}
              {currentReel.effectName && (
                <span className="px-2.5 py-1 rounded-full bg-purple-600/80 text-white text-[10px] font-bold">
                  {currentReel.effectName}
                </span>
              )}
            </div>
          </div>

          {/* Bottom-Left Author, Caption & Audio */}
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4 pr-16 space-y-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <Link to={currentReel.handle ? `/@${currentReel.handle}` : '#'}>
                <UserAvatar
                  name={currentReel.author}
                  avatarPath={currentReel.userAvatarPath || currentReel.avatarType}
                  size="sm"
                />
              </Link>
              <Link
                to={currentReel.handle ? `/@${currentReel.handle}` : '#'}
                className="text-sm font-bold text-white hover:underline truncate"
              >
                @{currentReel.handle || currentReel.author}
              </Link>
              <VerifiedBadge verified={badgeInfo?.verified} badgeType={badgeInfo?.badgeType} />
            </div>

            {currentReel.caption && (
              <p className="text-xs text-zinc-100 line-clamp-2 leading-relaxed">
                {currentReel.caption}
              </p>
            )}

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-sm text-[11px] text-white ${
                currentReel.isAudioMuted ? 'bg-red-600/75' : 'bg-white/15'
              }`}
            >
              {currentReel.isAudioMuted ? (
                <VolumeX className="w-3 h-3" />
              ) : (
                <Music className="w-3 h-3" />
              )}
              <span className="truncate max-w-[240px]">
                {currentReel.isAudioMuted
                  ? 'Audio muted due to copyright/moderation'
                  : currentReel.music}
              </span>
            </div>
          </div>

          {/* Right-Edge Overlay Actions */}
          <div className="absolute right-3 bottom-4 flex flex-col items-center gap-3 z-20">
            <div
              className="relative flex flex-col items-center"
              onMouseEnter={() => setShowReactionPicker(true)}
              onMouseLeave={() => setShowReactionPicker(false)}
            >
              {showReactionPicker && (
                <div className="absolute right-full mr-2 bottom-0 bg-[#17181E] border border-[#2D303A] rounded-full px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5">
                  {POST_REACTIONS.map((reaction) => (
                    <button
                      key={reaction.code}
                      type="button"
                      onClick={() => void handleReact(reaction.code)}
                      className="text-lg hover:scale-125 transition-transform"
                    >
                      {reaction.emoji}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleReact()}
                className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center text-xl hover:bg-black/75"
              >
                {activeReaction?.emoji || (currentReel.isLiked ? '❤️' : '🤍')}
              </button>
              <span className="text-[11px] font-bold text-white mt-0.5">
                {currentReel.likesCount.toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleComments()}
              className="flex flex-col items-center text-white"
            >
              <span
                className={`w-11 h-11 rounded-full backdrop-blur-sm flex items-center justify-center hover:bg-black/75 ${
                  commentsOpen ? 'bg-[#7000FF]' : 'bg-black/55'
                }`}
              >
                <MessageCircle className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-bold mt-0.5">
                {currentReel.commentsCount.toLocaleString()}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleRepost()}
              className="flex flex-col items-center text-white"
            >
              <span
                className={`w-11 h-11 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center hover:bg-black/75 ${
                  currentReel.isReposted ? 'text-emerald-400' : 'text-white'
                }`}
              >
                <Repeat2 className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold mt-0.5">Repost</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              className="flex flex-col items-center text-white"
            >
              <span
                className={`w-11 h-11 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center hover:bg-black/75 ${
                  currentReel.isSaved ? 'text-[#FFB800]' : 'text-white'
                }`}
              >
                <Bookmark className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold mt-0.5">
                {currentReel.isSaved ? 'Saved' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="flex flex-col items-center text-white"
            >
              <span className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center hover:bg-black/75">
                <Share2 className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold mt-0.5">
                {currentReel.sharesCount > 0 ? currentReel.sharesCount : 'Share'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              title="Report Reel"
              className="w-9 h-9 rounded-full bg-black/55 text-amber-300 flex items-center justify-center hover:bg-black/75"
            >
              <Flag className="w-4 h-4" />
            </button>

            {canDelete && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                title="Delete Reel"
                className="w-9 h-9 rounded-full bg-black/55 text-red-400 flex items-center justify-center hover:bg-black/75"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Side Comments Panel (Opens beside video in BOTH normal and fullscreen modes) */}
        {renderRightCommentPanel()}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">Reels</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            {singleReelId
              ? 'Viewing shared Reel'
              : 'Scroll mouse wheel or use ↑ / ↓ arrows to switch'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {singleReelId && (
            <button
              type="button"
              onClick={() => navigate('/reels')}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-800 dark:text-white"
            >
              All Reels
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/create?tab=reel')}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Upload Reel
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-[80vh] max-w-[480px] mx-auto bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl flex items-center justify-center text-xs text-gray-500 dark:text-zinc-400">
          Loading Reels...
        </div>
      ) : !currentReel ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <Film className="w-8 h-8 text-pink-500 mx-auto" />
          <p className="text-sm font-bold text-gray-900 dark:text-white">No Reels found yet</p>
          <button
            type="button"
            onClick={() => navigate('/create?tab=reel')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
          >
            Upload the first Reel
          </button>
        </div>
      ) : (
        renderPlayerRow()
      )}

      {/* Prebuffer next Reel video silently for instant transitions */}
      {nextReel && <HiddenReelPreloader key={`pre_${nextReel.remoteId}`} reel={nextReel} />}

      {/* Report Modal */}
      {reportOpen && currentReel && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">Report Reel</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Why are you reporting this Reel?"
              className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 text-xs font-bold text-white"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Sheet Modal */}
      <ShareSheetModal payload={sharePayload} onClose={() => setSharePayload(null)} />
    </div>
  );
};
