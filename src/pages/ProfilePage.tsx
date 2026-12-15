import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Ban,
  Bookmark,
  Calendar,
  Camera,
  Check,
  Edit3,
  Eye,
  Film,
  Flag,
  Globe,
  Grid,
  Heart,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  Repeat2,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useOptionalCall } from '../contexts/CallContext';
import { isVideoMedia, reportContent } from '../lib/feedService';
import { resolveMediaUrl } from '../lib/mediaUrl';
import {
  blockUser,
  fetchBlockedUsers,
  fetchRepostedPosts,
  fetchSavedPosts,
  fetchUserFollowStats,
  fetchUserPosts,
  fetchUserProfileByHandle,
  fetchUserReels,
  fetchUsersByUids,
  quickRemoveProfileMedia,
  quickUploadProfileMedia,
  toggleFollowUser,
  unblockUser,
  updateUserProfile,
} from '../lib/profileService';
import { createProfileSharePayload, type SharePayload } from '../lib/shareService';
import type { AppUser, PostItem, ReelItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { PrivateImage, PrivateVideo, UserAvatar, VerifiedBadge } from '../components/PrivateMedia';
import { ShareSheetModal } from '../components/ShareSheetModal';

type ProfileTab = 'POSTS' | 'REELS' | 'PHOTOS' | 'REPOSTS' | 'SAVED';

export const ProfilePage: React.FC = () => {
  const { handle: rawParamHandle } = useParams<{ handle: string }>();
  const { user, session, refreshUser } = useAuth();
  const callCtx = useOptionalCall();
  const navigate = useNavigate();

  const targetHandle = (rawParamHandle || '').replace(/^@+/, '').trim();
  const isOwnProfile = Boolean(
    user?.handle && targetHandle.toLowerCase() === user.handle.toLowerCase()
  );

  const [profile, setProfile] = useState<AppUser | null>(null);
  const [followersUids, setFollowersUids] = useState<string[]>([]);
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [reposts, setReposts] = useState<PostItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);

  const [activeTab, setActiveTab] = useState<ProfileTab>('POSTS');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Direct Cover / Avatar menus & lightbox
  const [coverMenuOpen, setCoverMenuOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mediaBusy, setMediaBusy] = useState<'avatar' | 'cover' | null>(null);
  const [mediaUploadProgress, setMediaUploadProgress] = useState<number | null>(null);
  const [pendingMediaUpload, setPendingMediaUpload] = useState<{
    target: 'avatar' | 'cover';
    file: File;
    previewUrl: string;
    caption: string;
    shareToFeed: boolean;
  } | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ title: string; path: string } | null>(null);

  const avatarDirectInputRef = useRef<HTMLInputElement | null>(null);
  const coverDirectInputRef = useRef<HTMLInputElement | null>(null);

  // Share sheet
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  // Followers / Following modal
  const [followModalType, setFollowModalType] = useState<'FOLLOWERS' | 'FOLLOWING' | null>(null);
  const [followModalUsers, setFollowModalUsers] = useState<AppUser[]>([]);
  const [loadingFollowList, setLoadingFollowList] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [removeCover, setRemoveCover] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Report modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const loadProfile = useCallback(async () => {
    if (!targetHandle) return;
    setLoading(true);
    setError(null);
    try {
      const p = await fetchUserProfileByHandle(targetHandle);
      setProfile(p);
      if (!p) return;

      const ownMatch = Boolean(
        user?.handle && p.handle.toLowerCase() === user.handle.toLowerCase()
      );

      const [followStats, userPosts, userReels, userReposts, blockedList, savedRes] =
        await Promise.all([
          fetchUserFollowStats(p.uid),
          fetchUserPosts(p.handle, user?.uid),
          fetchUserReels(p.handle),
          fetchRepostedPosts(p.uid, user?.uid),
          user?.handle && !ownMatch ? fetchBlockedUsers(user.handle) : Promise.resolve([]),
          ownMatch && user?.uid ? fetchSavedPosts(user.uid) : Promise.resolve({ posts: [], badgesByHandle: {} }),
        ]);

      setFollowersUids(followStats.followers);
      setFollowingUids(followStats.following);
      setPosts(userPosts);
      setReels(userReels);
      setReposts(userReposts);
      setSavedPosts(savedRes.posts);
      setIsBlocked(
        blockedList.some((b) => b.targetHandle.toLowerCase() === p.handle.toLowerCase())
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [targetHandle, user?.handle, user?.uid]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const isFollowing = Boolean(user?.uid && followersUids.includes(user.uid));

  const totalLikesCount = useMemo(
    () =>
      posts.reduce((sum, p) => sum + (p.likesCount || 0), 0) +
      reels.reduce((sum, r) => sum + (r.likesCount || 0), 0),
    [posts, reels]
  );

  const openDirectMediaStage = (target: 'avatar' | 'cover', file: File) => {
    if (pendingMediaUpload?.previewUrl) {
      URL.revokeObjectURL(pendingMediaUpload.previewUrl);
    }
    setPendingMediaUpload({
      target,
      file,
      previewUrl: URL.createObjectURL(file),
      caption:
        target === 'avatar'
          ? 'Updated profile picture 📸'
          : 'Updated cover photo ✨',
      shareToFeed: true,
    });
    setMediaUploadProgress(null);
  };

  const closeDirectMediaStage = () => {
    if (mediaBusy) return;
    if (pendingMediaUpload?.previewUrl) {
      URL.revokeObjectURL(pendingMediaUpload.previewUrl);
    }
    setPendingMediaUpload(null);
    setMediaUploadProgress(null);
  };

  const handleConfirmDirectMediaUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !session?.access_token || !isOwnProfile || !pendingMediaUpload) return;
    const { target, file, caption, shareToFeed, previewUrl } = pendingMediaUpload;
    setMediaBusy(target);
    setMediaUploadProgress(0);
    setError(null);
    setNotice(null);
    try {
      await quickUploadProfileMedia({
        uid: profile.uid,
        target,
        file,
        accessToken: session.access_token,
        caption,
        shareToFeed,
        onProgress: (pct) => setMediaUploadProgress(pct),
      });
      URL.revokeObjectURL(previewUrl);
      setPendingMediaUpload(null);
      setMediaUploadProgress(null);
      await Promise.all([refreshUser(), loadProfile()]);
      setNotice(
        target === 'avatar' ? 'Profile photo updated!' : 'Cover photo updated!'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to upload ${target === 'avatar' ? 'profile photo' : 'cover photo'}.`
      );
    } finally {
      setMediaBusy(null);
    }
  };

  const handleDirectMediaRemove = async (
    target: 'avatar' | 'cover',
    deletePermanent: boolean
  ) => {
    if (!profile || !isOwnProfile) return;
    const label = target === 'avatar' ? 'profile photo' : 'cover photo';
    if (deletePermanent && !window.confirm(`Permanently delete your ${label}?`)) {
      return;
    }
    setMediaBusy(target);
    setError(null);
    setNotice(null);
    try {
      const previousPath =
        target === 'avatar'
          ? profile.avatar_path || profile.avatar_type
          : profile.cover_path || profile.cover_type;
      await quickRemoveProfileMedia({
        uid: profile.uid,
        target,
        deletePermanent,
        previousPath,
        accessToken: session?.access_token,
      });
      await Promise.all([refreshUser(), loadProfile()]);
      setNotice(
        deletePermanent
          ? `${target === 'avatar' ? 'Profile photo' : 'Cover photo'} deleted permanently.`
          : `${target === 'avatar' ? 'Profile photo' : 'Cover photo'} removed.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not remove ${label}.`);
    } finally {
      setMediaBusy(null);
    }
  };

  const handleToggleFollow = async () => {
    if (!profile) return;
    if (!user?.uid) {
      navigate(`/auth?redirect=${encodeURIComponent(`/@${profile.handle}`)}`);
      return;
    }
    if (isOwnProfile) return;
    const next = !isFollowing;
    setFollowersUids((prev) =>
      next ? [...prev, user.uid] : prev.filter((id) => id !== user.uid)
    );
    try {
      await toggleFollowUser({
        followerUid: user.uid,
        followingUid: profile.uid,
        targetHandle: profile.handle,
        shouldFollow: next,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update follow status.');
      void loadProfile();
    }
  };

  const handleToggleBlock = async () => {
    if (!user?.uid || !user.handle || !profile || isOwnProfile) return;
    try {
      if (isBlocked) {
        await unblockUser({ blockerHandle: user.handle, targetHandle: profile.handle });
        setIsBlocked(false);
      } else {
        if (!window.confirm(`Block @${profile.handle}?`)) return;
        await blockUser({
          blockerId: user.uid,
          blockerHandle: user.handle,
          blockedId: profile.uid,
          targetHandle: profile.handle,
          targetName: profile.name,
          targetAvatar: profile.avatar_path || profile.avatar_type,
        });
        setIsBlocked(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update block status.');
    }
  };

  const handleOpenFollowList = async (type: 'FOLLOWERS' | 'FOLLOWING') => {
    setFollowModalType(type);
    setLoadingFollowList(true);
    try {
      const uids = type === 'FOLLOWERS' ? followersUids : followingUids;
      const users = await fetchUsersByUids(uids);
      setFollowModalUsers(users);
    } finally {
      setLoadingFollowList(false);
    }
  };

  const openEditModal = () => {
    if (!profile) return;
    setEditName(profile.name || '');
    setEditBio(profile.bio || '');
    setEditLocation(profile.location || '');
    setEditWebsite(profile.website || '');
    setEditDob(profile.date_of_birth || '');
    setEditIsPublic(profile.is_public !== false);
    setAvatarFile(null);
    setCoverFile(null);
    setRemoveAvatar(false);
    setRemoveCover(false);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !session?.access_token) return;
    setSavingProfile(true);
    setMediaUploadProgress(avatarFile || coverFile ? 0 : null);
    setError(null);
    setNotice(null);
    try {
      await updateUserProfile({
        uid: profile.uid,
        name: editName,
        bio: editBio,
        location: editLocation,
        website: editWebsite,
        dateOfBirth: editDob,
        isPublic: editIsPublic,
        avatarFile,
        coverFile,
        removeAvatar,
        removeCover,
        previousAvatarPath: profile.avatar_path || profile.avatar_type,
        previousCoverPath: profile.cover_path || profile.cover_type,
        accessToken: session.access_token,
        onProgress: (pct) => setMediaUploadProgress(pct),
      });
      await Promise.all([refreshUser(), loadProfile()]);
      setEditOpen(false);
      setNotice('Profile saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
      setMediaUploadProgress(null);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !user?.handle || !reportReason.trim()) return;
    await reportContent({
      contentType: 'USER',
      contentId: profile.uid,
      reporterHandle: user.handle,
      targetHandle: profile.handle,
      reason: reportReason,
    });
    setReportOpen(false);
    setReportReason('');
    setNotice('Report submitted to Moderation Center.');
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
        Loading profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-10 text-center space-y-2 shadow-sm">
        <p className="text-base font-bold text-gray-900 dark:text-white">
          User @{targetHandle} not found
        </p>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          The handle may have changed or this account does not exist.
        </p>
      </div>
    );
  }

  const coverRef = profile.cover_path || profile.cover_type;
  const hasCover = Boolean(resolveMediaUrl(coverRef));
  const avatarRef = profile.avatar_path || profile.avatar_type;
  const hasAvatar = Boolean(resolveMediaUrl(avatarRef));

  const photoPosts = posts.filter(
    (p) => Boolean(resolveMediaUrl(p.storagePath || p.postImageRes)) && !isVideoMedia(p)
  );
  const badgeInfo = {
    verified: Boolean(profile.verification_badge || profile.is_verified),
    badgeType: profile.badge_type || 'BLUE',
  };

  const tabsList: Array<{
    id: ProfileTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'POSTS', label: `Posts (${posts.length})`, icon: Grid },
    { id: 'REELS', label: `Reels (${reels.length})`, icon: Film },
    { id: 'PHOTOS', label: `Photos (${photoPosts.length})`, icon: ImageIcon },
    { id: 'REPOSTS', label: `Reposts (${reposts.length})`, icon: Repeat2 },
    ...(isOwnProfile
      ? [{ id: 'SAVED' as ProfileTab, label: `Saved (${savedPosts.length})`, icon: Bookmark }]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Hidden Direct Inputs for Instant Avatar / Cover Upload */}
      <input
        ref={avatarDirectInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) openDirectMediaStage('avatar', f);
        }}
      />
      <input
        ref={coverDirectInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) openDirectMediaStage('cover', f);
        }}
      />

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl overflow-visible shadow-sm">
        {/* Cover Banner */}
        <div className="h-52 sm:h-64 lg:h-72 rounded-t-3xl overflow-visible bg-gradient-to-br from-[#7000FF] via-[#833AB4] to-[#E1306C] relative">
          <div
            onClick={() => {
              if (hasCover && coverRef) {
                setLightboxMedia({ title: `${profile.name}'s Cover Photo`, path: coverRef });
              }
            }}
            className={`w-full h-full rounded-t-3xl overflow-hidden ${hasCover ? 'cursor-pointer' : ''}`}
          >
            {hasCover && (
              <PrivateImage
                srcPath={coverRef}
                alt="Cover"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          {/* Direct Cover Photo Controls (Owner) */}
          {isOwnProfile && (
            <div className="absolute top-3 right-3 z-20">
              <button
                type="button"
                disabled={mediaBusy === 'cover'}
                onClick={() => {
                  setCoverMenuOpen((v) => !v);
                  setAvatarMenuOpen(false);
                  setProfileMenuOpen(false);
                }}
                className="px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/75 text-white text-xs font-bold backdrop-blur-md inline-flex items-center gap-1.5 shadow-md"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{mediaBusy === 'cover' ? 'Uploading...' : 'Cover'}</span>
              </button>

              {coverMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] shadow-2xl py-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setCoverMenuOpen(false);
                      coverDirectInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    <Camera className="w-3.5 h-3.5 text-purple-500" />
                    Upload / Change Cover
                  </button>
                  {hasCover && coverRef && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setCoverMenuOpen(false);
                          setLightboxMedia({ title: `${profile.name}'s Cover Photo`, path: coverRef });
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-500" />
                        View Cover Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCoverMenuOpen(false);
                          void handleDirectMediaRemove('cover', false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Cover
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCoverMenuOpen(false);
                          void handleDirectMediaRemove('cover', true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Cover Permanently
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Identity + Direct Avatar Controls + Actions */}
        <div className="px-6 sm:px-8 pb-7">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-16 sm:-mt-20 relative z-10">
            {/* Protruding Avatar + Camera Badge */}
            <div className="relative">
              <div
                onClick={() => {
                  if (isOwnProfile) {
                    setAvatarMenuOpen((v) => !v);
                    setCoverMenuOpen(false);
                    setProfileMenuOpen(false);
                  } else if (hasAvatar && avatarRef) {
                    setLightboxMedia({ title: `${profile.name}'s Profile Photo`, path: avatarRef });
                  }
                }}
                className="p-1.5 rounded-full bg-white dark:bg-[#17181E] cursor-pointer shadow-lg"
                title={isOwnProfile ? 'Profile photo options' : 'View profile photo'}
              >
                <UserAvatar name={profile.name} avatarPath={avatarRef} size="2xl" />
              </div>

              {isOwnProfile && (
                <button
                  type="button"
                  disabled={mediaBusy === 'avatar'}
                  onClick={() => {
                    setAvatarMenuOpen((v) => !v);
                    setCoverMenuOpen(false);
                    setProfileMenuOpen(false);
                  }}
                  title="Change profile photo"
                  className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1877F2] hover:bg-blue-600 text-white border-[3px] border-white dark:border-[#17181E] flex items-center justify-center shadow-lg"
                >
                  <Camera className="w-5 h-5" />
                </button>
              )}

              {isOwnProfile && avatarMenuOpen && (
                <div className="absolute left-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] shadow-2xl py-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      avatarDirectInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    <Camera className="w-3.5 h-3.5 text-purple-500" />
                    {mediaBusy === 'avatar' ? 'Uploading...' : 'Upload / Change Photo'}
                  </button>
                  {hasAvatar && avatarRef && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          setLightboxMedia({ title: `${profile.name}'s Profile Photo`, path: avatarRef });
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-500" />
                        View Profile Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          void handleDirectMediaRemove('avatar', false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          void handleDirectMediaRemove('avatar', true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Photo Permanently
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons Row */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] hover:bg-gray-200 dark:hover:bg-zinc-700 text-xs font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSharePayload(
                        createProfileSharePayload({
                          handle: profile.handle,
                          name: profile.name,
                        })
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] hover:bg-gray-200 dark:hover:bg-zinc-700 text-xs font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share Profile
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/create')}
                    title="Create Post or Reel"
                    className="p-2 rounded-xl bg-[#7000FF] hover:bg-[#5E00D9] text-white"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  {/* Android ProfileSettingsScreen Shortcut Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen((v) => !v);
                        setAvatarMenuOpen(false);
                        setCoverMenuOpen(false);
                      }}
                      title="Profile Settings & Archive"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-[#23252E] hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {profileMenuOpen && (
                      <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] shadow-2xl py-1.5 z-30">
                        <Link
                          to="/profile/saved"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <Bookmark className="w-3.5 h-3.5 text-purple-500" /> Saved Posts
                        </Link>
                        <Link
                          to="/profile/story-archive"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <History className="w-3.5 h-3.5 text-indigo-500" /> Story Archive
                        </Link>
                        <Link
                          to="/profile/friends"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <Users className="w-3.5 h-3.5 text-blue-500" /> Friends &amp; Connections
                        </Link>
                        <Link
                          to="/profile/activity-log"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <History className="w-3.5 h-3.5 text-teal-500" /> Activity Log
                        </Link>
                        <Link
                          to="/dashboard"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <LayoutGrid className="w-3.5 h-3.5 text-pink-500" /> Full Dashboard
                        </Link>
                        <Link
                          to="/settings"
                          onClick={() => setProfileMenuOpen(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-gray-800 dark:text-zinc-100 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2"
                        >
                          <Settings className="w-3.5 h-3.5 text-gray-500" /> Settings &amp; Privacy
                        </Link>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow()}
                    className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'bg-gray-100 dark:bg-[#23252E] text-gray-900 dark:text-white'
                        : 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5 text-emerald-500" /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" /> Follow
                      </>
                    )}
                  </button>

                  {user && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/messages?to=${encodeURIComponent(profile.handle)}`)}
                        className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Message
                      </button>
                      {callCtx && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void callCtx.startCall({
                                receiverHandle: profile.handle,
                                receiverName: profile.name || profile.handle,
                                receiverAvatar: profile.avatar_path || profile.avatar_type || null,
                                callType: 'VOICE',
                              })
                            }
                            title="Voice call"
                            className="p-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void callCtx.startCall({
                                receiverHandle: profile.handle,
                                receiverName: profile.name || profile.handle,
                                receiverAvatar: profile.avatar_path || profile.avatar_type || null,
                                callType: 'VIDEO',
                              })
                            }
                            title="Video call"
                            className="p-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setSharePayload(
                        createProfileSharePayload({
                          handle: profile.handle,
                          name: profile.name,
                        })
                      )
                    }
                    title="Share Profile"
                    className="p-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-200 hover:text-purple-600 dark:hover:text-purple-400"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>

                  {user && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleBlock()}
                        title={isBlocked ? 'Unblock user' : 'Block user'}
                        className={`p-2 rounded-xl border text-xs font-bold ${
                          isBlocked
                            ? 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-300'
                            : 'bg-gray-100 dark:bg-[#23252E] border-transparent text-gray-600 dark:text-zinc-300'
                        }`}
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportOpen(true)}
                        title="Report user"
                        className="p-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-amber-600 dark:text-amber-300"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-gray-900 dark:text-white">{profile.name}</h1>
              <VerifiedBadge verified={badgeInfo.verified} badgeType={badgeInfo.badgeType} />
              {profile.role && profile.role.toUpperCase() !== 'USER' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-500/20 text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase">
                  {profile.role}
                </span>
              )}
              {profile.is_public === false && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-[10px] font-bold text-gray-600 dark:text-zinc-300">
                  <Lock className="w-3 h-3" /> Private
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 dark:text-zinc-400">@{profile.handle}</p>

            {profile.bio && (
              <p className="text-sm text-gray-700 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed pt-1">
                {profile.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-zinc-400 pt-1">
              {profile.location && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5" /> {profile.location}
                </span>
              )}
              {profile.website && (
                <a
                  href={
                    profile.website.startsWith('http')
                      ? profile.website
                      : `https://${profile.website}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:underline font-medium"
                >
                  <Globe className="w-3.5 h-3.5" /> {profile.website}
                </a>
              )}
              {profile.date_of_birth && (
                <span className="inline-flex items-center gap-1 font-medium">
                  <Calendar className="w-3.5 h-3.5" /> Born {profile.date_of_birth}
                </span>
              )}
            </div>

            {/* Stats Row (Matching Android: Followers, Following, Posts, Likes) */}
            <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-gray-200 dark:border-[#2D303A] mt-3">
              <button
                type="button"
                onClick={() => void handleOpenFollowList('FOLLOWERS')}
                className="hover:underline"
              >
                <span className="text-sm font-black text-gray-900 dark:text-white">
                  {followersUids.length}
                </span>{' '}
                <span className="text-xs text-gray-500 dark:text-zinc-400">Followers</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOpenFollowList('FOLLOWING')}
                className="hover:underline"
              >
                <span className="text-sm font-black text-gray-900 dark:text-white">
                  {followingUids.length}
                </span>{' '}
                <span className="text-xs text-gray-500 dark:text-zinc-400">Following</span>
              </button>
              <div>
                <span className="text-sm font-black text-gray-900 dark:text-white">
                  {posts.length}
                </span>{' '}
                <span className="text-xs text-gray-500 dark:text-zinc-400">Posts</span>
              </div>
              <div className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-rose-500" />
                <span className="text-sm font-black text-gray-900 dark:text-white">
                  {totalLikesCount}
                </span>{' '}
                <span className="text-xs text-gray-500 dark:text-zinc-400">Likes</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content Tabs */}
      <div
        className={`grid ${
          isOwnProfile ? 'grid-cols-5' : 'grid-cols-4'
        } gap-1.5 p-1 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl shadow-sm`}
      >
        {tabsList.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2 px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === t.id
                  ? 'bg-gray-900 text-white dark:bg-[#23252E]'
                  : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'POSTS' && (
        <div className="space-y-4">
          {posts.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No posts yet.
            </div>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.remoteId || post.id}
                post={post}
                badgeInfo={badgeInfo}
                onPostUpdated={(updated) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                  )
                }
                onPostDeleted={(postId) => {
                  setPosts((prev) => prev.filter((p) => p.remoteId !== postId));
                  void loadProfile();
                }}
              />
            ))
          )}
        </div>
      )}

      {activeTab === 'REELS' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {reels.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No reels yet.
            </div>
          ) : (
            reels.map((r) => (
              <Link
                key={r.remoteId || r.id}
                to={`/reel/${r.remoteId}`}
                className="aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-gray-200 dark:border-[#2D303A] relative group"
              >
                <PrivateVideo
                  srcPath={r.storagePath || r.videoUrl}
                  posterPath={r.thumbnailPath}
                  controls={false}
                  autoPlayInView={false}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent text-[11px] text-white font-semibold truncate">
                  {r.caption || 'Watch Reel'}
                </div>
              </Link>
            ))
          )}
        </div>
      )}

      {activeTab === 'PHOTOS' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {photoPosts.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No photos yet.
            </div>
          ) : (
            photoPosts.map((p) => (
              <Link
                key={p.remoteId || p.id}
                to={`/post/${p.remoteId}`}
                className="aspect-square rounded-2xl overflow-hidden bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-[#2D303A]"
              >
                <PrivateImage
                  srcPath={p.storagePath || p.postImageRes}
                  alt={p.caption || 'Photo'}
                  className="w-full h-full object-cover"
                />
              </Link>
            ))
          )}
        </div>
      )}

      {activeTab === 'REPOSTS' && (
        <div className="space-y-4">
          {reposts.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No reposted posts yet.
            </div>
          ) : (
            reposts.map((post) => (
              <PostCard
                key={post.remoteId || post.id}
                post={post}
                onPostUpdated={(updated) =>
                  setReposts((prev) =>
                    prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                  )
                }
                onPostDeleted={(postId) =>
                  setReposts((prev) => prev.filter((p) => p.remoteId !== postId))
                }
              />
            ))
          )}
        </div>
      )}

      {isOwnProfile && activeTab === 'SAVED' && (
        <div className="space-y-4">
          {savedPosts.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No saved posts yet.
            </div>
          ) : (
            savedPosts.map((post) => (
              <PostCard
                key={post.remoteId || post.id}
                post={post}
                onPostUpdated={(updated) =>
                  setSavedPosts((prev) =>
                    prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                  )
                }
                onPostDeleted={(postId) =>
                  setSavedPosts((prev) => prev.filter((p) => p.remoteId !== postId))
                }
              />
            ))
          )}
        </div>
      )}

      {/* Lightbox Image Viewer */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="max-w-3xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <span className="text-sm font-bold">{lightboxMedia.title}</span>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-black border border-white/10 max-h-[80vh] flex items-center justify-center">
              <PrivateImage
                srcPath={lightboxMedia.path}
                alt={lightboxMedia.title}
                className="max-h-[80vh] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Followers / Following Modal */}
      {followModalType && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {followModalType === 'FOLLOWERS' ? 'Followers' : 'Following'}
              </h3>
              <button
                type="button"
                onClick={() => setFollowModalType(null)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto space-y-2">
              {loadingFollowList ? (
                <p className="text-xs text-gray-500 dark:text-zinc-400">Loading list...</p>
              ) : followModalUsers.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-zinc-400">No users yet.</p>
              ) : (
                followModalUsers.map((u) => (
                  <Link
                    key={u.uid}
                    to={`/@${u.handle}`}
                    onClick={() => setFollowModalType(null)}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-gray-50 dark:hover:bg-white/5"
                  >
                    <UserAvatar
                      name={u.name}
                      avatarPath={u.avatar_path || u.avatar_type}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                          {u.name}
                        </span>
                        <VerifiedBadge
                          verified={Boolean(u.verification_badge || u.is_verified)}
                          badgeType={u.badge_type}
                          className="w-3.5 h-3.5"
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                        @{u.handle}
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile & Photo Management Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Edit Profile &amp; Photos
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar & Cover Controls */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-2">
                <span className="text-xs font-bold text-gray-700 dark:text-zinc-300 block">
                  Profile Photo
                </span>
                <label className="cursor-pointer w-full py-2 px-3 rounded-lg bg-white dark:bg-[#23252E] border border-gray-200 dark:border-transparent text-xs font-semibold text-gray-800 dark:text-white inline-flex items-center justify-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-purple-500" />
                  <span className="truncate">{avatarFile ? avatarFile.name : 'Change Avatar'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      setAvatarFile(e.target.files?.[0] ?? null);
                      setRemoveAvatar(false);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAvatarFile(null);
                    setRemoveAvatar(true);
                  }}
                  className="text-[11px] text-red-500 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> {removeAvatar ? 'Will remove' : 'Remove photo'}
                </button>
              </div>

              <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-2">
                <span className="text-xs font-bold text-gray-700 dark:text-zinc-300 block">
                  Cover Banner
                </span>
                <label className="cursor-pointer w-full py-2 px-3 rounded-lg bg-white dark:bg-[#23252E] border border-gray-200 dark:border-transparent text-xs font-semibold text-gray-800 dark:text-white inline-flex items-center justify-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                  <span className="truncate">{coverFile ? coverFile.name : 'Change Cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      setCoverFile(e.target.files?.[0] ?? null);
                      setRemoveCover(false);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCoverFile(null);
                    setRemoveCover(true);
                  }}
                  className="text-[11px] text-red-500 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> {removeCover ? 'Will remove' : 'Remove cover'}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                  Bio
                </label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="City, Country"
                    className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    value={editWebsite}
                    onChange={(e) => setEditWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                  Date of Birth
                </label>
                <input
                  type="text"
                  value={editDob}
                  onChange={(e) => setEditDob(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                />
              </div>
              <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-zinc-200">
                  <ShieldCheck className="w-4 h-4 text-purple-500" /> Public Account (Visible to all)
                </span>
                <input
                  type="checkbox"
                  checked={editIsPublic}
                  onChange={(e) => setEditIsPublic(e.target.checked)}
                  className="accent-[#7000FF] w-4 h-4"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {savingProfile
                  ? mediaUploadProgress !== null
                    ? `Uploading ${mediaUploadProgress}%...`
                    : 'Saving...'
                  : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report User Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="max-w-sm w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                Report @{profile.handle}
              </h3>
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
              placeholder="Reason for reporting this account..."
              className="w-full p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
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

      {/* Direct Avatar / Cover Upload Preview + Caption + Progress Modal */}
      {pendingMediaUpload && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDirectMediaUpload}
            className="max-w-lg w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-gray-900 dark:text-white">
                {pendingMediaUpload.target === 'avatar'
                  ? 'Upload Profile Picture'
                  : 'Upload Cover Photo'}
              </h3>
              <button
                type="button"
                disabled={Boolean(mediaBusy)}
                onClick={closeDirectMediaStage}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Preview */}
            <div className="bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 flex items-center justify-center">
              {pendingMediaUpload.target === 'avatar' ? (
                <img
                  src={pendingMediaUpload.previewUrl}
                  alt="Avatar preview"
                  className="w-44 h-44 rounded-full object-cover ring-4 ring-[#7000FF]/30 shadow-lg"
                />
              ) : (
                <img
                  src={pendingMediaUpload.previewUrl}
                  alt="Cover preview"
                  className="w-full h-48 rounded-xl object-cover shadow-md"
                />
              )}
            </div>

            {/* Caption */}
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                Caption (Shown on Feed &amp; Profile)
              </label>
              <textarea
                rows={2}
                value={pendingMediaUpload.caption}
                disabled={Boolean(mediaBusy)}
                onChange={(e) =>
                  setPendingMediaUpload((prev) =>
                    prev ? { ...prev, caption: e.target.value } : null
                  )
                }
                placeholder="Write a caption for this update..."
                className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] cursor-pointer">
              <span className="text-xs font-semibold text-gray-700 dark:text-zinc-200">
                Share update to Home Feed &amp; Profile Posts
              </span>
              <input
                type="checkbox"
                checked={pendingMediaUpload.shareToFeed}
                disabled={Boolean(mediaBusy)}
                onChange={(e) =>
                  setPendingMediaUpload((prev) =>
                    prev ? { ...prev, shareToFeed: e.target.checked } : null
                  )
                }
                className="accent-[#7000FF] w-4 h-4"
              />
            </label>

            {/* Upload Progress Bar */}
            {mediaBusy && mediaUploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#7000FF] dark:text-purple-400">
                  <span>Uploading to cloud...</span>
                  <span>{mediaUploadProgress}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-gray-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] transition-all duration-200"
                    style={{ width: `${mediaUploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(mediaBusy)}
                onClick={closeDirectMediaStage}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(mediaBusy)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-60 shadow-md"
              >
                <Check className="w-4 h-4" />
                {mediaBusy
                  ? `Uploading ${mediaUploadProgress ?? 0}%...`
                  : 'Upload & Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Profile Modal */}
      <ShareSheetModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
