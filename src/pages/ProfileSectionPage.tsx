import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Bookmark,
  Film,
  Hand,
  History,
  MessageCircle,
  Repeat2,
  Search,
  Sparkles,
  UserMinus,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatRelativeTime } from '../lib/feedService';
import {
  fetchRepostedPosts,
  fetchSavedPosts,
  fetchStoryArchive,
  fetchUserFollowStats,
  fetchUserPosts,
  fetchUserReels,
  fetchUsersByUids,
  toggleFollowUser,
} from '../lib/profileService';
import { supabase } from '../lib/supabase';
import type { AppUser, PostItem, ReelItem, StoryItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { PrivateImage, PrivateVideo, UserAvatar, VerifiedBadge } from '../components/PrivateMedia';

type ActivityKind = 'POST' | 'REEL' | 'STORY' | 'REPOST';

interface ActivityEntry {
  key: string;
  kind: ActivityKind;
  title: string;
  subtitle: string;
  timestamp: number;
  to: string;
}

export const ProfileSectionPage: React.FC = () => {
  const { section } = useParams<{ section: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [reposts, setReposts] = useState<PostItem[]>([]);

  // Friends Hub state
  const [friends, setFriends] = useState<AppUser[]>([]);
  const [followerIds, setFollowerIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [friendSearch, setFriendSearch] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Activity Log filter
  const [activityFilter, setActivityFilter] = useState<'ALL' | ActivityKind>('ALL');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2500);
  };

  const loadData = useCallback(async () => {
    if (!user?.uid || !user.handle) return;
    setLoading(true);
    try {
      if (section === 'saved') {
        const res = await fetchSavedPosts(user.uid);
        setPosts(res.posts);
      } else if (section === 'reposts') {
        const res = await fetchRepostedPosts(user.uid, user.uid);
        setPosts(res);
      } else if (section === 'story-archive') {
        const res = await fetchStoryArchive(user.handle);
        setStories(res);
      } else if (section === 'friends') {
        const stats = await fetchUserFollowStats(user.uid);
        setFollowerIds(new Set(stats.followers));
        setFollowingIds(new Set(stats.following));
        const combined = Array.from(new Set([...stats.followers, ...stats.following]));
        const list = await fetchUsersByUids(combined);
        setFriends(list);
      } else if (section === 'activity-log') {
        const [userPosts, userReels, storyList, repostList] = await Promise.all([
          fetchUserPosts(user.handle, user.uid),
          fetchUserReels(user.handle),
          fetchStoryArchive(user.handle),
          fetchRepostedPosts(user.uid, user.uid),
        ]);
        setPosts(userPosts);
        setReels(userReels);
        setStories(storyList);
        setReposts(repostList);
      }
    } finally {
      setLoading(false);
    }
  }, [section, user?.handle, user?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleWave = async (target: AppUser) => {
    if (!user?.handle || !target.handle) return;
    try {
      await supabase.from('notifications').insert({
        recipient_handle: target.handle,
        actor_handle: user.handle,
        username: user.name || user.handle,
        avatar_type: user.avatar_type || 'default',
        avatar_path: user.avatar_path || user.avatar_type || null,
        action_text: 'waved at you! 👋',
        notification_type: 'WAVE',
        is_read: false,
        timestamp: Date.now(),
      });
      showToast(`Waved at @${target.handle}!`);
    } catch {
      showToast(`Sent wave to @${target.handle}!`);
    }
  };

  const handleUnfollow = async (target: AppUser) => {
    if (!user?.uid || !user?.handle) return;
    const isCurrentlyFollowing = followingIds.has(target.uid);
    if (!window.confirm(`${isCurrentlyFollowing ? 'Unfollow' : 'Follow'} @${target.handle}?`)) return;
    try {
      await toggleFollowUser({
        followerUid: user.uid,
        followingUid: target.uid,
        targetHandle: target.handle,
        shouldFollow: !isCurrentlyFollowing,
      });
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (isCurrentlyFollowing) next.delete(target.uid);
        else next.add(target.uid);
        return next;
      });
      showToast(isCurrentlyFollowing ? `Unfollowed @${target.handle}` : `Following @${target.handle}`);
    } catch {
      showToast('Could not update connection.');
    }
  };

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.handle || '').toLowerCase().includes(q) ||
        (u.location || '').toLowerCase().includes(q)
    );
  }, [friendSearch, friends]);

  const activityItems = useMemo<ActivityEntry[]>(() => {
    if (section !== 'activity-log') return [];
    const list: ActivityEntry[] = [
      ...posts.map((p) => ({
        key: `post_${p.remoteId || p.id}`,
        kind: 'POST' as const,
        title: p.caption || p.actionText || 'Published a feed post',
        subtitle: `${p.likesCount} reactions · ${p.commentsCount} comments`,
        timestamp: p.timestamp,
        to: `/post/${p.remoteId || p.id}`,
      })),
      ...reels.map((r) => ({
        key: `reel_${r.remoteId || r.id}`,
        kind: 'REEL' as const,
        title: r.caption || `Published a Reel (${r.music || 'Original Audio'})`,
        subtitle: `${r.likesCount} reactions · ${r.commentsCount} comments`,
        timestamp: r.timestamp,
        to: `/reels/${r.remoteId || r.id}`,
      })),
      ...stories.map((s) => ({
        key: `story_${s.remoteId}`,
        kind: 'STORY' as const,
        title: s.caption || 'Shared a 24h Story',
        subtitle: s.mediaType === 'video' ? 'Video story' : 'Photo / text story',
        timestamp: s.timestamp,
        to: '/profile/story-archive',
      })),
      ...reposts.map((rp) => ({
        key: `repost_${rp.remoteId || rp.id}`,
        kind: 'REPOST' as const,
        title: `Reposted @${rp.userHandle}: ${rp.caption || 'Shared post'}`,
        subtitle: `${rp.likesCount} reactions`,
        timestamp: rp.timestamp,
        to: `/post/${rp.remoteId || rp.id}`,
      })),
    ];
    return list
      .filter((item) => activityFilter === 'ALL' || item.kind === activityFilter)
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [activityFilter, posts, reels, reposts, section, stories]);

  const titleMap: Record<
    string,
    { title: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    saved: { title: 'Saved Posts', icon: Bookmark },
    reposts: { title: 'Your Reposts', icon: Repeat2 },
    'story-archive': { title: 'Story Archive', icon: History },
    friends: { title: 'Friends & Connections', icon: Users },
    'activity-log': { title: 'Activity Log', icon: Activity },
  };
  const meta = titleMap[section || ''] || { title: 'Profile Section', icon: Users };
  const Icon = meta.icon;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-500/15 flex items-center justify-center">
            <Icon className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <h1 className="text-xl font-black text-gray-900 dark:text-white">{meta.title}</h1>
        </div>
        <Link
          to="/dashboard"
          className="text-xs font-bold text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Dashboard
        </Link>
      </div>

      {toastMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
          {toastMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading...
        </div>
      ) : section === 'friends' ? (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={friendSearch}
              onChange={(e) => setFriendSearch(e.target.value)}
              placeholder="Search connections by name, @handle, or city..."
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredFriends.length === 0 ? (
              <div className="col-span-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
                No matching connections found.
              </div>
            ) : (
              filteredFriends.map((u) => {
                const isMutual = followerIds.has(u.uid) && followingIds.has(u.uid);
                const isFollowing = followingIds.has(u.uid);
                return (
                  <div
                    key={u.uid}
                    className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 space-y-3 shadow-sm"
                  >
                    <Link to={`/@${u.handle}`} className="flex items-center gap-3">
                      <UserAvatar
                        name={u.name}
                        avatarPath={u.avatar_path || u.avatar_type}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                            {u.name}
                          </span>
                          <VerifiedBadge
                            verified={Boolean(u.verification_badge || u.is_verified)}
                            badgeType={u.badge_type}
                          />
                        </div>
                        <p className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                          @{u.handle}
                          {u.location ? ` · ${u.location}` : ''}
                        </p>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold text-gray-600 dark:text-zinc-300">
                          {isMutual
                            ? 'Mutual Friend'
                            : isFollowing
                              ? 'Following'
                              : 'Follows You'}
                        </span>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 pt-1 border-t border-gray-100 dark:border-[#2D303A]">
                      <button
                        type="button"
                        onClick={() => navigate(`/messages?to=${encodeURIComponent(u.handle)}`)}
                        className="flex-1 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-sky-500" /> Message
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleWave(u)}
                        className="py-1.5 px-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-xs font-bold text-amber-700 dark:text-[#FFB800] inline-flex items-center gap-1"
                        title="Send a friendly Wave"
                      >
                        <Hand className="w-3.5 h-3.5" /> Wave
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUnfollow(u)}
                        className="py-1.5 px-2.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-600 dark:text-zinc-300 hover:text-red-500"
                        title={isFollowing ? 'Unfollow' : 'Follow back'}
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : section === 'activity-log' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'ALL', label: 'All Activity' },
                { id: 'POST', label: `Posts (${posts.length})` },
                { id: 'REEL', label: `Reels (${reels.length})` },
                { id: 'STORY', label: `Stories (${stories.length})` },
                { id: 'REPOST', label: `Reposts (${reposts.length})` },
              ] as Array<{ id: 'ALL' | ActivityKind; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActivityFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  activityFilter === f.id
                    ? 'bg-gray-900 text-white border-gray-900 dark:bg-[#23252E]'
                    : 'bg-white dark:bg-[#17181E] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-100 dark:divide-[#2D303A] overflow-hidden shadow-sm">
            {activityItems.length === 0 ? (
              <p className="p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
                No activity recorded in this category yet.
              </p>
            ) : (
              activityItems.map((item) => (
                <Link
                  key={item.key}
                  to={item.to}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      {item.kind === 'REEL' ? (
                        <Film className="w-4 h-4" />
                      ) : item.kind === 'STORY' ? (
                        <Sparkles className="w-4 h-4" />
                      ) : item.kind === 'REPOST' ? (
                        <Repeat2 className="w-4 h-4" />
                      ) : (
                        <Activity className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                        {item.kind} · {item.subtitle} · {formatRelativeTime(item.timestamp)}
                      </p>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      ) : section === 'story-archive' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {stories.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No archived stories yet.
            </div>
          ) : (
            stories.map((s) => {
              const ref = s.storagePath || s.imageRes;
              const isVid = s.mediaType === 'video' || Boolean(s.mimeType?.startsWith('video/'));
              return (
                <div
                  key={s.remoteId}
                  className="aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-gray-200 dark:border-[#2D303A] relative"
                >
                  {isVid ? (
                    <PrivateVideo
                      srcPath={ref}
                      autoPlayInView={false}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <PrivateImage
                      srcPath={ref}
                      alt={s.caption || 'Story'}
                      className="w-full h-full object-cover"
                      fallback={
                        <div className="w-full h-full p-4 bg-gradient-to-br from-[#7000FF] to-[#E1306C] flex items-center justify-center text-center text-xs font-bold text-white">
                          {s.caption}
                        </div>
                      }
                    />
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent text-[10px] text-white">
                    {formatRelativeTime(s.timestamp)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {posts.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              Nothing here yet.
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.remoteId || post.id}
                post={post}
                onPostUpdated={(updated) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                  )
                }
                onPostDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p.remoteId !== postId))
                }
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};
