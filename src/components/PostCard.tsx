import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Edit3,
  Flag,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Repeat2,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  addComment,
  deleteComment,
  deletePost,
  fetchComments,
  isVideoMedia,
  POST_REACTIONS,
  reportContent,
  submitPostBoost,
  togglePostCommentsLock,
  togglePostPin,
  togglePostReaction,
  togglePostRepost,
  togglePostSave,
  updatePostCaption,
  type AuthorBadgeInfo,
} from '../lib/feedService';
import { resolveMediaUrl } from '../lib/mediaUrl';
import { createPostSharePayload, type SharePayload } from '../lib/shareService';
import type { CommentItem, PostItem, PostReactionCode } from '../types/avsocial';
import { PrivateImage, PrivateVideo, UserAvatar, VerifiedBadge } from './PrivateMedia';
import { ShareSheetModal } from './ShareSheetModal';

interface PostCardProps {
  post: PostItem;
  badgeInfo?: AuthorBadgeInfo;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted: (postId: string) => void;
  groupPinMode?: {
    canPin: boolean;
    isPinnedInGroup: boolean;
    onTogglePin: () => void;
  };
}

const BG_GRADIENTS: Record<string, string> = {
  purple: 'bg-gradient-to-br from-[#7000FF] to-[#E1306C]',
  ocean: 'bg-gradient-to-br from-blue-600 to-cyan-500',
  sunset: 'bg-gradient-to-br from-rose-500 to-amber-500',
  emerald: 'bg-gradient-to-br from-emerald-600 to-teal-500',
};

export const PostCard: React.FC<PostCardProps> = ({
  post,
  badgeInfo,
  onPostUpdated,
  onPostDeleted,
  groupPinMode,
}) => {
  const { user, session, activePage, refreshUser } = useAuth();
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [boostModalOpen, setBoostModalOpen] = useState(false);
  const [boostGoal, setBoostGoal] = useState<'ENGAGEMENT' | 'MESSAGES' | 'VISITS'>('ENGAGEMENT');
  const [boostAudience, setBoostAudience] = useState<'ALL' | 'CITY' | 'FOLLOWERS'>('ALL');
  const [boostDays, setBoostDays] = useState(3);
  const [boostBudgetPerDay, setBoostBudgetPerDay] = useState(100);
  const [boostSubmitting, setBoostSubmitting] = useState(false);
  const [boostSuccess, setBoostSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const actingHandle = (
    activePage ? activePage.handle || activePage.id : user?.handle || ''
  ).toLowerCase();
  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingAvatarType = activePage ? 'default' : user?.avatar_type || 'default';
  const actingAvatarPath = activePage ? activePage.avatar_url : user?.avatar_type;

  const isOwner = Boolean(
    user &&
      (post.userHandle.toLowerCase() === (user.handle || '').toLowerCase() ||
        post.userHandle.toLowerCase() === actingHandle)
  );
  const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(
    String(user?.role || '').toUpperCase()
  );

  const mediaRef = post.storagePath || post.postImageRes;
  const resolvedMedia = resolveMediaUrl(mediaRef);
  const hasMedia = Boolean(resolvedMedia);
  const isVideo = hasMedia && isVideoMedia(post);

  const activeReactionMeta = POST_REACTIONS.find((r) => r.code === post.userReaction);
  const summaryCodes = post.reactionSummary
    .split(',')
    .map((c) => POST_REACTIONS.find((r) => r.code === c.trim()))
    .filter(Boolean);

  const handleReact = async (code?: PostReactionCode) => {
    if (!user?.uid) return;
    setShowReactionPicker(false);
    setActionError(null);

    const prev = post;
    const nextLiked = code ? true : !post.isLiked;
    const nextReaction: PostReactionCode | null = code ?? (nextLiked ? 'LIKE' : null);
    const delta = nextLiked && !post.isLiked ? 1 : !nextLiked && post.isLiked ? -1 : 0;

    onPostUpdated({
      ...post,
      isLiked: nextLiked,
      userReaction: nextReaction,
      likesCount: Math.max(0, post.likesCount + delta),
    });

    try {
      await togglePostReaction(post.id, user.uid, nextLiked, nextReaction);
    } catch (err) {
      onPostUpdated(prev);
      setActionError(err instanceof Error ? err.message : 'Could not update reaction.');
    }
  };

  const handleSave = async () => {
    if (!user?.uid) return;
    const prev = post;
    const nextSaved = !post.isSaved;
    onPostUpdated({ ...post, isSaved: nextSaved });
    try {
      await togglePostSave(post.id, user.uid, nextSaved);
    } catch {
      onPostUpdated(prev);
    }
  };

  const handleRepost = async () => {
    if (!user?.uid) return;
    const prev = post;
    const nextReposted = !post.isReposted;
    onPostUpdated({
      ...post,
      isReposted: nextReposted,
      repostsCount: Math.max(0, post.repostsCount + (nextReposted ? 1 : -1)),
    });
    try {
      await togglePostRepost(post.id, user.uid, nextReposted);
    } catch {
      onPostUpdated(prev);
    }
  };

  const handleToggleComments = async () => {
    const next = !showComments;
    setShowComments(next);
    if (next && comments.length === 0) {
      setLoadingComments(true);
      try {
        const list = await fetchComments(post.remoteId);
        setComments(list);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to load comments.');
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !commentText.trim() || post.commentsLocked) return;
    setPostingComment(true);
    setActionError(null);
    try {
      const created = await addComment({
        postId: post.remoteId,
        userId: user.uid,
        username: actingName,
        userAvatarType: actingAvatarType,
        userAvatarPath: actingAvatarPath,
        text: commentText,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      onPostUpdated({ ...post, commentsCount: post.commentsCount + 1 });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.remoteId !== commentId));
      onPostUpdated({ ...post, commentsCount: Math.max(0, post.commentsCount - 1) });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete comment.');
    }
  };

  const handleSaveEdit = async () => {
    try {
      await updatePostCaption(post.remoteId, editCaption);
      onPostUpdated({ ...post, caption: editCaption.trim() });
      setIsEditing(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update caption.');
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      const clearedProfileMedia = await deletePost(
        post.remoteId,
        post.storagePath,
        session?.access_token
      );
      if (clearedProfileMedia) {
        await refreshUser();
      }
      onPostDeleted(post.remoteId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete post.');
    }
  };

  const handleShare = () => {
    setSharePayload(
      createPostSharePayload({
        remoteId: post.remoteId,
        caption: post.caption,
        authorName: post.username || post.userHandle,
        isVideo: isVideoMedia(post),
      })
    );
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim() || !user?.handle) return;
    try {
      await reportContent({
        contentType: 'POST',
        contentId: post.remoteId,
        reporterHandle: user.handle,
        targetHandle: post.userHandle,
        reason: reportReason,
      });
      setReportModalOpen(false);
      setReportReason('');
      setActionError(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleTogglePin = async () => {
    const nextPinned = !post.isPinned;
    try {
      await togglePostPin(post.remoteId, nextPinned);
      onPostUpdated({ ...post, isPinned: nextPinned });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update pin state.');
    }
  };

  const handleToggleCommentsLock = async () => {
    const nextLocked = !post.commentsLocked;
    try {
      await togglePostCommentsLock(post.remoteId, nextLocked);
      onPostUpdated({ ...post, commentsLocked: nextLocked });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update comments lock.');
    }
  };

  const handleSubmitBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.handle) return;
    const totalCoins = Math.max(100, boostDays * boostBudgetPerDay);
    const minReach = totalCoins * 35;
    setBoostSubmitting(true);
    setActionError(null);
    try {
      await submitPostBoost({
        userHandle: actingHandle || user.handle,
        postId: post.remoteId,
        budgetCoins: totalCoins,
        targetReach: minReach,
      });
      setBoostSuccess(
        `Boost campaign (${totalCoins} coins · ~${minReach.toLocaleString()}–${(totalCoins * 90).toLocaleString()} est. reach) submitted for review!`
      );
      window.setTimeout(() => {
        setBoostModalOpen(false);
        setBoostSuccess(null);
      }, 1500);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to submit boost request.');
    } finally {
      setBoostSubmitting(false);
    }
  };

  const bgGradient = !hasMedia && post.bgStyle ? BG_GRADIENTS[post.bgStyle] : undefined;

  return (
    <article className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl overflow-visible shadow-sm">
      {/* Header */}
      <div className="p-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={post.userHandle ? `/@${post.userHandle}` : '#'} className="shrink-0">
            <UserAvatar
              name={post.username}
              avatarPath={post.userAvatarPath || post.userAvatarType}
              size="md"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                to={post.userHandle ? `/@${post.userHandle}` : '#'}
                className="text-sm font-bold text-gray-900 dark:text-white hover:underline truncate"
              >
                {post.username}
              </Link>
              <VerifiedBadge verified={badgeInfo?.verified} badgeType={badgeInfo?.badgeType} />
              {post.actionText && (
                <span className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                  {post.actionText}
                </span>
              )}
              {(post.isPinned || groupPinMode?.isPinnedInGroup) && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                  <Pin className="w-2.5 h-2.5" /> {groupPinMode?.isPinnedInGroup ? 'Pinned in Group' : 'Pinned'}
                </span>
              )}
              {post.isFeatured && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-[#FFB800] text-[10px] font-bold">
                  <Sparkles className="w-2.5 h-2.5" /> Boosted
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
              {post.userHandle ? `@${post.userHandle} · ` : ''}
              {post.timeAgo} · {post.audience}
            </p>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="p-1.5 rounded-lg text-gray-400 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] rounded-xl shadow-2xl py-1 z-20 text-xs">
              {isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setIsEditing(true);
                      setEditCaption(post.caption);
                    }}
                    className="w-full px-3 py-2 text-left text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Caption
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleTogglePin();
                    }}
                    className="w-full px-3 py-2 text-left text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    <Pin className="w-3.5 h-3.5 text-purple-500" />{' '}
                    {post.isPinned ? 'Unpin Post' : 'Pin Post to Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleToggleCommentsLock();
                    }}
                    className="w-full px-3 py-2 text-left text-gray-700 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    {post.commentsLocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-emerald-500" /> Unlock Comments
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-amber-500" /> Lock Comments
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setBoostModalOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left text-amber-600 dark:text-[#FFB800] hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center gap-2 font-semibold"
                  >
                    <Zap className="w-3.5 h-3.5" /> Boost Post
                  </button>
                </>
              )}
              {groupPinMode?.canPin && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    groupPinMode.onTogglePin();
                  }}
                  className="w-full px-3 py-2 text-left text-purple-700 dark:text-purple-300 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2 font-semibold"
                >
                  <Pin className="w-3.5 h-3.5" />{' '}
                  {groupPinMode.isPinnedInGroup ? 'Unpin from Group' : 'Pin in Group'}
                </button>
              )}
              {(isOwner || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleDelete();
                  }}
                  className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Post
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setReportModalOpen(true);
                }}
                className="w-full px-3 py-2 text-left text-amber-600 dark:text-amber-300 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2"
              >
                <Flag className="w-3.5 h-3.5" /> Report Post
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Caption / Edit Form */}
      {isEditing ? (
        <div className="px-4 pb-3 space-y-2">
          <textarea
            rows={3}
            value={editCaption}
            onChange={(e) => setEditCaption(e.target.value)}
            className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveEdit()}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        post.caption && (
          <div
            className={
              bgGradient
                ? `mx-4 mb-3 p-8 rounded-2xl ${bgGradient} text-center text-white text-lg font-bold leading-relaxed`
                : 'px-4 pb-3 text-sm text-gray-800 dark:text-zinc-100 whitespace-pre-wrap leading-relaxed'
            }
          >
            {post.caption}
          </div>
        )
      )}

      {/* Media */}
      {hasMedia && (
        <div className="bg-gray-100 dark:bg-black/60 border-y border-gray-200 dark:border-[#2D303A]/60 max-h-[540px] flex items-center justify-center overflow-hidden">
          {isVideo ? (
            <PrivateVideo
              srcPath={mediaRef}
              posterPath={post.thumbnailPath}
              className="w-full max-h-[540px] object-contain"
            />
          ) : (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="w-full flex items-center justify-center cursor-zoom-in"
            >
              <PrivateImage
                srcPath={mediaRef}
                alt={post.caption || 'Post media'}
                className="w-full max-h-[540px] object-contain"
              />
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div className="mx-4 mt-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Counts Summary */}
      <div className="px-4 py-2.5 flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400 border-b border-gray-200 dark:border-[#2D303A]/70">
        <div className="flex items-center gap-1.5">
          {summaryCodes.length > 0 ? (
            <span className="inline-flex -space-x-1">
              {summaryCodes.map((r) => (
                <span key={r!.code} className="text-sm">
                  {r!.emoji}
                </span>
              ))}
            </span>
          ) : (
            post.likesCount > 0 && <span>👍</span>
          )}
          <span>{post.likesCount.toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleToggleComments()}
            className="hover:text-gray-900 dark:hover:text-white"
          >
            {post.commentsCount.toLocaleString()} Comments
          </button>
          <span>{post.repostsCount.toLocaleString()} Reposts</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="px-2 py-1.5 grid grid-cols-5 gap-1 relative">
        <div
          className="relative"
          onMouseEnter={() => setShowReactionPicker(true)}
          onMouseLeave={() => setShowReactionPicker(false)}
        >
          {showReactionPicker && (
            <div className="absolute bottom-full left-0 mb-1.5 bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] rounded-full px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5 z-30">
              {POST_REACTIONS.map((reaction) => (
                <button
                  key={reaction.code}
                  type="button"
                  title={reaction.label}
                  onClick={() => void handleReact(reaction.code)}
                  className="text-xl hover:scale-125 transition-transform px-0.5"
                >
                  {reaction.emoji}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleReact()}
            className={`w-full py-2 rounded-xl text-xs font-semibold hover:bg-gray-100 dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5 transition-colors ${
              !activeReactionMeta && !post.isLiked ? 'text-gray-600 dark:text-zinc-400' : ''
            }`}
            style={
              activeReactionMeta || post.isLiked
                ? { color: activeReactionMeta?.color || '#1877F2' }
                : undefined
            }
          >
            <span>{activeReactionMeta?.emoji || '👍'}</span>
            <span>{activeReactionMeta?.label || 'React'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleComments()}
          className="py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden sm:inline">Comment</span>
        </button>

        <button
          type="button"
          onClick={() => void handleRepost()}
          className={`py-2 rounded-xl text-xs font-semibold hover:bg-gray-100 dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5 ${
            post.isReposted
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Repeat2 className="w-4 h-4" />
          <span className="hidden sm:inline">Repost</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden sm:inline">Share</span>
        </button>

        <button
          type="button"
          onClick={() => void handleSave()}
          className={`py-2 rounded-xl text-xs font-semibold hover:bg-gray-100 dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5 ${
            post.isSaved
              ? 'text-amber-500 dark:text-[#FFB800]'
              : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span className="hidden sm:inline">{post.isSaved ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* Inline Comments Section */}
      {showComments && (
        <div className="border-t border-gray-200 dark:border-[#2D303A] p-4 space-y-3 bg-gray-50 dark:bg-[#13141A] rounded-b-2xl">
          {post.commentsLocked ? (
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-zinc-400 py-1">
              <Lock className="w-3.5 h-3.5" /> Comments are locked for this post.
            </div>
          ) : (
            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <UserAvatar name={actingName} avatarPath={actingAvatarPath} size="xs" />
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 px-3.5 py-2 bg-white dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-xs text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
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

          {loadingComments ? (
            <p className="text-xs text-gray-500 dark:text-zinc-500">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-zinc-500">
              No comments yet. Be the first to comment!
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {comments.map((c) => {
                const canDel =
                  isOwner || isAdmin || c.username.toLowerCase() === actingName.toLowerCase();
                return (
                  <div key={c.remoteId || c.id} className="flex items-start gap-2.5">
                    <UserAvatar
                      name={c.username}
                      avatarPath={c.userAvatarPath || c.userAvatarType}
                      size="xs"
                    />
                    <div className="flex-1 bg-white dark:bg-[#1B1D24] border border-gray-200 dark:border-transparent rounded-2xl px-3 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900 dark:text-white">{c.username}</span>
                        <div className="flex items-center gap-2 text-[10px] text-gray-400 dark:text-zinc-500">
                          <span>{c.timeAgo}</span>
                          {canDel && c.remoteId && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteComment(c.remoteId)}
                              className="text-red-500 dark:text-red-400 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-gray-700 dark:text-zinc-200 mt-0.5 whitespace-pre-wrap">
                        {c.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">Report Post</h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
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
              placeholder="Why are you reporting this post? (Submitted to Moderation Center)"
              className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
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

      {/* Image Lightbox */}
      {lightboxOpen && !isVideo && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <PrivateImage
            srcPath={mediaRef}
            alt={post.caption || 'Full view'}
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
          />
        </div>
      )}

      {/* Share Sheet Modal */}
      <ShareSheetModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />

      {/* Boost Post Modal */}
      {boostModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitBoost}
            className="w-full max-w-md bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" /> Boost Post Campaign
              </h3>
              <button
                type="button"
                onClick={() => setBoostModalOpen(false)}
                className="text-gray-400 hover:text-gray-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {boostSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                {boostSuccess}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase">
                Campaign Goal
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'ENGAGEMENT', label: 'Engagement' },
                    { id: 'MESSAGES', label: 'Messages' },
                    { id: 'VISITS', label: 'Profile Visits' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setBoostGoal(g.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                      boostGoal === g.id
                        ? 'bg-[#7000FF] text-white border-[#7000FF]'
                        : 'bg-gray-50 dark:bg-[#0F1014] text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-[#2D303A]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase">
                Target Audience
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'ALL', label: 'Everyone' },
                    { id: 'CITY', label: 'Nearby City' },
                    { id: 'FOLLOWERS', label: 'Followers+' },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setBoostAudience(a.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                      boostAudience === a.id
                        ? 'bg-[#E1306C] text-white border-[#E1306C]'
                        : 'bg-gray-50 dark:bg-[#0F1014] text-gray-700 dark:text-zinc-300 border-gray-200 dark:border-[#2D303A]'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 block mb-1">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={boostDays}
                  onChange={(e) => setBoostDays(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 block mb-1">
                  Daily Budget (Coins)
                </label>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={boostBudgetPerDay}
                  onChange={(e) => setBoostBudgetPerDay(Math.max(50, Number(e.target.value) || 50))}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-900 dark:text-white"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-amber-800 dark:text-amber-200">
                  Total Budget: {(boostDays * boostBudgetPerDay).toLocaleString()} Coins
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Estimated Reach: {(boostDays * boostBudgetPerDay * 35).toLocaleString()} –{' '}
                  {(boostDays * boostBudgetPerDay * 90).toLocaleString()} people
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBoostModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={boostSubmitting}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white disabled:opacity-50"
              >
                {boostSubmitting ? 'Submitting...' : 'Launch Boost'}
              </button>
            </div>
          </form>
        </div>
      )}
    </article>
  );
};
