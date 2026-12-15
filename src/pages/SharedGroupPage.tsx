import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Globe,
  Lock,
  LogIn,
  Share2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchCommunityPosts,
  fetchMyJoinedIds,
  fetchSinglePageOrGroup,
  isOwnerOfCommunity,
  requestJoinPrivateGroup,
  toggleMembership,
} from '../lib/communitiesService';
import { toggleGroupPostPin } from '../lib/feedService';
import { resolveMediaUrl } from '../lib/mediaUrl';
import { buildShareUrl, type SharePayload } from '../lib/shareService';
import type { PageGroupSummary, PostItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { PrivateImage } from '../components/PrivateMedia';
import { ShareSheetModal } from '../components/ShareSheetModal';

export const SharedGroupPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, session } = useAuth();

  const [group, setGroup] = useState<PageGroupSummary | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [isJoined, setIsJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  const loadGroup = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSinglePageOrGroup(id);
      setGroup(data);
      if (!data) return;

      const [joinedIds, groupPosts] = await Promise.all([
        user?.handle ? fetchMyJoinedIds(user.handle) : Promise.resolve(new Set<string>()),
        fetchCommunityPosts({
          type: 'GROUP',
          community: data,
          currentUid: user?.uid,
        }),
      ]);
      setIsJoined(joinedIds.has(data.id));
      setPosts(groupPosts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shared group.');
    } finally {
      setLoading(false);
    }
  }, [id, user?.handle, user?.uid]);

  useEffect(() => {
    void loadGroup();
  }, [loadGroup]);

  const handleJoinAction = async () => {
    if (!group) return;
    if (!user?.handle || !user.uid) {
      navigate(`/auth?redirect=${encodeURIComponent(location.pathname)}`);
      return;
    }

    setError(null);
    setNotice(null);
    try {
      const isPrivate = String(group.privacy || 'PUBLIC').toUpperCase() === 'PRIVATE';
      if (isPrivate && !isJoined) {
        await requestJoinPrivateGroup({
          groupId: group.id,
          userHandle: user.handle,
          userUid: user.uid,
          message: 'Requested via shared group link',
        });
        setNotice('Join request sent to group admins.');
        return;
      }

      const nextJoined = !isJoined;
      const curCount = Number(group.members ?? group.members_count ?? group.followers_count ?? 0);
      await toggleMembership({
        id: group.id,
        type: 'GROUP',
        currentCount: curCount,
        joining: nextJoined,
        userHandle: user.handle,
      });
      setIsJoined(nextJoined);
      setGroup((prev) =>
        prev
          ? {
              ...prev,
              members_count: Math.max(0, curCount + (nextJoined ? 1 : -1)),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update membership.');
    }
  };

  const openShareModal = () => {
    if (!group) return;
    const url = buildShareUrl(`/group/${group.id}`);
    setSharePayload({
      kind: 'GROUP',
      title: group.name,
      subtitle: group.description || `${group.category} Group on AvSocial`,
      url,
      shareText: `Join "${group.name}" group on AvSocial:\n${url}`,
    });
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
        Loading group...
      </div>
    );
  }

  if (!group) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-10 text-center space-y-2 shadow-sm">
        <Users className="w-8 h-8 text-purple-500 mx-auto" />
        <p className="text-base font-bold text-gray-900 dark:text-white">Group not found</p>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          This group link may be invalid or no longer available.
        </p>
      </div>
    );
  }

  const coverRef = group.cover_path || group.cover_url || group.cover_type;
  const hasCover = Boolean(resolveMediaUrl(coverRef));
  const isOwner = isOwnerOfCommunity(group, user?.handle, user?.uid);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={session ? '/groups' : '/auth'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          {session ? 'All Groups' : 'Sign In to AvSocial'}
        </Link>

        <button
          type="button"
          onClick={openShareModal}
          className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5 shadow-sm"
        >
          <Share2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Share Group
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Group Card */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl overflow-hidden shadow-sm">
        <div className="h-36 sm:h-44 bg-gradient-to-br from-[#7000FF] to-[#E1306C] relative">
          {hasCover && (
            <PrivateImage srcPath={coverRef} alt={group.name} className="w-full h-full object-cover" />
          )}
        </div>

        <div className="px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black text-gray-900 dark:text-white">{group.name}</h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold text-gray-600 dark:text-zinc-300">
                  {String(group.privacy || 'PUBLIC').toUpperCase() === 'PRIVATE' ? (
                    <>
                      <Lock className="w-3 h-3" /> Private
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3" /> Public
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-zinc-400">
                {group.category} ·{' '}
                {(group.members ?? group.members_count ?? group.followers_count ?? 0).toLocaleString()} members
              </p>
              {group.description && (
                <p className="text-sm text-gray-700 dark:text-zinc-200 pt-1">
                  {group.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {session ? (
                <button
                  type="button"
                  onClick={() => void handleJoinAction()}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    isJoined
                      ? 'bg-gray-100 dark:bg-[#23252E] text-gray-900 dark:text-white'
                      : 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
                  }`}
                >
                  {isJoined ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5 text-emerald-500" /> Joined
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" /> Join Group
                    </>
                  )}
                </button>
              ) : (
                <Link
                  to={`/auth?redirect=${encodeURIComponent(location.pathname)}`}
                  className="px-4 py-2 rounded-xl bg-[#7000FF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" /> Sign In to Join
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Group Posts */}
      <div className="space-y-4">
        {posts.length === 0 ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
            {String(group.privacy || 'PUBLIC').toUpperCase() === 'PRIVATE' && !isJoined
              ? 'Join this private group to see posts.'
              : 'No posts in this group yet.'}
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.remoteId || post.id}
              post={post}
              groupPinMode={{
                canPin: isOwner,
                isPinnedInGroup: Boolean(post.isPinnedInGroup),
                onTogglePin: () => {
                  const next = !post.isPinnedInGroup;
                  void toggleGroupPostPin(post.remoteId, next).then(() => {
                    setPosts((prev) =>
                      prev
                        .map((p) =>
                          p.remoteId === post.remoteId ? { ...p, isPinnedInGroup: next } : p
                        )
                        .sort(
                          (a, b) =>
                            Number(Boolean(b.isPinnedInGroup)) -
                            Number(Boolean(a.isPinnedInGroup))
                        )
                    );
                  });
                },
              }}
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

      <ShareSheetModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
