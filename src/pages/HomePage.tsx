import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Image as ImageIcon, Radio, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createPost,
  fetchFeedPosts,
  fetchStories,
  type AuthorBadgeInfo,
} from '../lib/feedService';
import { fetchReelsFeed } from '../lib/reelsService';
import type { PostItem, ReelItem, StoryItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { StoriesBar } from '../components/StoriesBar';
import { UserAvatar } from '../components/PrivateMedia';

const PAGE_SIZE = 15;

export const HomePage: React.FC = () => {
  const { user, session, activePage, config } = useAuth();
  const navigate = useNavigate();

  const [stories, setStories] = useState<StoryItem[]>([]);
  const [trayReels, setTrayReels] = useState<ReelItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [badgesByHandle, setBadgesByHandle] = useState<Record<string, AuthorBadgeInfo>>({});
  const [popularFirst, setPopularFirst] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quickText, setQuickText] = useState('');
  const [publishingQuick, setPublishingQuick] = useState(false);

  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingHandle = activePage ? activePage.handle || activePage.id : user?.handle || 'user';
  const actingAvatar = activePage ? activePage.avatar_url : user?.avatar_type;

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [storiesData, reelsRes, feedRes] = await Promise.all([
        config.app.enable_stories ? fetchStories().catch(() => []) : Promise.resolve([]),
        config.app.enable_reels
          ? fetchReelsFeed({
              currentUid: user?.uid,
              currentHandle: user?.handle,
              limit: 10,
              offset: 0,
            }).catch(() => ({ reels: [], badgesByHandle: {} }))
          : Promise.resolve({ reels: [], badgesByHandle: {} }),
        fetchFeedPosts({
          limit: PAGE_SIZE,
          offset: 0,
          popularFirst,
          currentUid: user?.uid,
          currentHandle: user?.handle,
        }),
      ]);
      setStories(storiesData);
      setTrayReels(reelsRes.reels.slice(0, 10));
      setPosts(feedRes.posts);
      setBadgesByHandle(feedRes.badgesByHandle);
      setHasMore(feedRes.posts.length >= PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load feed.');
    } finally {
      setLoading(false);
    }
  }, [config.app.enable_reels, config.app.enable_stories, popularFirst, user?.handle, user?.uid]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const feedRes = await fetchFeedPosts({
        limit: PAGE_SIZE,
        offset: posts.length,
        popularFirst,
        currentUid: user?.uid,
        currentHandle: user?.handle,
      });
      setPosts((prev) => {
        const existing = new Set(prev.map((p) => p.remoteId));
        const uniqueNew = feedRes.posts.filter((p) => !existing.has(p.remoteId));
        return [...prev, ...uniqueNew];
      });
      setBadgesByHandle((prev) => ({ ...prev, ...feedRes.badgesByHandle }));
      setHasMore(feedRes.posts.length >= PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more posts.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleQuickPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim() || !session?.access_token) return;
    if (config.app.kill_post_uploads) {
      setError('Post uploads are temporarily paused by administrator.');
      return;
    }
    setPublishingQuick(true);
    setError(null);
    try {
      const created = await createPost({
        username: actingName,
        userHandle: actingHandle,
        userAvatarType: 'default',
        userAvatarPath: actingAvatar,
        caption: quickText,
        audience: 'PUBLIC',
        accessToken: session.access_token,
      });
      setPosts((prev) => [created, ...prev]);
      setQuickText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setPublishingQuick(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Stories & Reels Tray */}
      <StoriesBar
        stories={stories}
        reels={trayReels}
        onStoryDeleted={(id) => setStories((prev) => prev.filter((s) => s.remoteId !== id))}
      />

      {/* Quick Post Composer */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm">
        <form onSubmit={handleQuickPublish} className="flex items-center gap-3">
          <UserAvatar name={actingName} avatarPath={actingAvatar} size="md" />
          <input
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder={`What's on your mind, ${actingName}?`}
            className="flex-1 px-4 py-2.5 bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-full text-sm text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
          />
          {quickText.trim() && (
            <button
              type="submit"
              disabled={publishingQuick}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishingQuick ? 'Posting...' : 'Post'}</span>
            </button>
          )}
        </form>

        <div className="pt-2.5 border-t border-gray-200 dark:border-[#2D303A] grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => navigate('/create')}
            className="py-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-zinc-300 inline-flex items-center justify-center gap-2"
          >
            <ImageIcon className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span>Photo / Video</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/create?tab=story')}
            className="py-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-zinc-300 inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            <span>Story</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/live')}
            className="py-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-zinc-300 inline-flex items-center justify-center gap-2"
          >
            <Radio className="w-4 h-4 text-rose-500 dark:text-rose-400" />
            <span>Go Live</span>
          </button>
        </div>
      </div>

      {/* Feed Controls */}
      <div className="flex items-center justify-between">
        <div className="inline-flex p-1 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-xl gap-1 shadow-sm">
          <button
            type="button"
            onClick={() => setPopularFirst(false)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              !popularFirst
                ? 'bg-gray-900 text-white dark:bg-[#23252E]'
                : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Latest
          </button>
          <button
            type="button"
            onClick={() => setPopularFirst(true)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              popularFirst
                ? 'bg-gray-900 text-white dark:bg-[#23252E]'
                : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" /> Popular
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadInitial()}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Feed List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-3 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-gray-200 dark:bg-zinc-800" />
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-36 bg-gray-200 dark:bg-zinc-800 rounded" />
                  <div className="h-2.5 w-24 bg-gray-200 dark:bg-zinc-800 rounded" />
                </div>
              </div>
              <div className="h-32 w-full bg-gray-100 dark:bg-zinc-800/70 rounded-xl" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
          <p className="text-sm font-bold text-gray-900 dark:text-white">No posts in the feed yet</p>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Be the first to share an update above!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <PostCard
              key={post.remoteId || post.id}
              post={post}
              badgeInfo={badgesByHandle[post.userHandle.toLowerCase()]}
              onPostUpdated={(updated) =>
                setPosts((prev) =>
                  prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                )
              }
              onPostDeleted={(postId) =>
                setPosts((prev) => prev.filter((p) => p.remoteId !== postId))
              }
            />
          ))}

          {hasMore && (
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="w-full py-3 rounded-2xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 dark:hover:border-purple-500/40 text-xs font-bold text-gray-800 dark:text-zinc-200 disabled:opacity-50 shadow-sm"
            >
              {loadingMore ? 'Loading more posts...' : 'Load More Posts'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
