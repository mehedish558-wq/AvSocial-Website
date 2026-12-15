import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Camera,
  Crown,
  Edit3,
  Film,
  Flag,
  Globe,
  Image as ImageIcon,
  Info,
  Lock,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createGroupPost,
  createPageOrGroup,
  deletePageOrGroup,
  fetchCommunityPosts,
  fetchCommunityReels,
  fetchGroupJoinRequests,
  fetchGroupMembers,
  fetchMyJoinedIds,
  fetchPagesOrGroups,
  isOwnerOfCommunity,
  MAX_GROUPS_PER_ACCOUNT,
  MAX_PAGES_PER_ACCOUNT,
  removeOrBanGroupMember,
  requestJoinPrivateGroup,
  respondGroupJoinRequest,
  toggleMembership,
  updatePageOrGroupDetails,
  uploadCommunityMedia,
} from '../lib/communitiesService';
import { createPost, reportContent, toggleGroupPostPin } from '../lib/feedService';
import { resolveMediaUrl } from '../lib/mediaUrl';
import { buildShareUrl, type SharePayload } from '../lib/shareService';
import type {
  GroupJoinRequestItem,
  GroupMemberItem,
  PageGroupSummary,
  PostItem,
  ReelItem,
} from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { PrivateImage, PrivateVideo, UserAvatar, VerifiedBadge } from '../components/PrivateMedia';
import { ShareSheetModal } from '../components/ShareSheetModal';

export const CommunityPage: React.FC<{ type: 'PAGE' | 'GROUP' }> = ({ type }) => {
  const { user, session, activePage, setActivePage, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isGroup = type === 'GROUP';
  const label = isGroup ? 'Group' : 'Page';
  const plural = isGroup ? 'Groups' : 'Pages';
  const maxAllowed = isGroup ? MAX_GROUPS_PER_ACCOUNT : MAX_PAGES_PER_ACCOUNT;

  const [items, setItems] = useState<PageGroupSummary[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [filterTab, setFilterTab] = useState<'ALL' | 'MINE' | 'JOINED'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Selected Detail
  const [selected, setSelected] = useState<PageGroupSummary | null>(null);
  const [detailTab, setDetailTab] = useState<'FEED' | 'REELS' | 'MEMBERS' | 'REQUESTS' | 'ABOUT'>(
    'FEED'
  );
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [pageReels, setPageReels] = useState<ReelItem[]>([]);
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [requests, setRequests] = useState<GroupJoinRequestItem[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Post Composer (Page or Group)
  const [postText, setPostText] = useState('');
  const [postFile, setPostFile] = useState<File | null>(null);
  const [posting, setPosting] = useState(false);

  // Direct Cover/Avatar Menu + Upload Preview Modal
  const [mediaMenu, setMediaMenu] = useState<'avatar' | 'cover' | null>(null);
  const [pendingUpload, setPendingUpload] = useState<{
    kind: 'avatar' | 'cover';
    file: File;
    previewUrl: string;
  } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLFormElement | null>(null);

  // Edit Community Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrivacy, setEditPrivacy] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [editDesc, setEditDesc] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Report Modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createHandle, setCreateHandle] = useState('');
  const [createCategory, setCreateCategory] = useState('General');
  const [createPrivacy, setCreatePrivacy] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [createDesc, setCreateDesc] = useState('');
  const [createLocation, setCreateLocation] = useState('');
  const [createWebsite, setCreateWebsite] = useState('');
  const [createAvatar, setCreateAvatar] = useState<File | null>(null);
  const [createCover, setCreateCover] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, joined] = await Promise.all([
        fetchPagesOrGroups(type),
        user?.handle ? fetchMyJoinedIds(user.handle) : Promise.resolve(new Set<string>()),
      ]);
      setItems(list);
      setJoinedIds(joined);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to load ${plural.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, [plural, type, user?.handle]);

  useEffect(() => {
    setSelected(null);
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const targetId = searchParams.get('id');
    if (!targetId || items.length === 0) return;
    const found = items.find((i) => i.id === targetId);
    if (found) setSelected(found);
  }, [items, searchParams]);

  const loadSelectedDetail = useCallback(
    async (community: PageGroupSummary) => {
      setLoadingDetail(true);
      try {
        const [feedPosts, memList, reqList, reelsList] = await Promise.all([
          fetchCommunityPosts({ type, community, currentUid: user?.uid }),
          isGroup ? fetchGroupMembers(community.id) : Promise.resolve([]),
          isGroup && isOwnerOfCommunity(community, user?.handle, user?.uid)
            ? fetchGroupJoinRequests(community.id)
            : Promise.resolve([]),
          !isGroup && community.handle
            ? fetchCommunityReels(community.handle)
            : Promise.resolve([]),
        ]);
        setPosts(feedPosts);
        setMembers(memList);
        setRequests(reqList);
        setPageReels(reelsList);
      } finally {
        setLoadingDetail(false);
      }
    },
    [isGroup, type, user?.handle, user?.uid]
  );

  useEffect(() => {
    if (!selected) return;
    setDetailTab('FEED');
    void loadSelectedDetail(selected);
  }, [loadSelectedDetail, selected]);

  const ownedItems = items.filter((i) => isOwnerOfCommunity(i, user?.handle, user?.uid));

  const visibleItems = items.filter((item) => {
    if (item.is_suspended && !isOwnerOfCommunity(item, user?.handle, user?.uid)) return false;
    if (filterTab === 'MINE' && !isOwnerOfCommunity(item, user?.handle, user?.uid)) return false;
    if (filterTab === 'JOINED' && !joinedIds.has(item.id)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q) ||
      (item.handle || '').toLowerCase().includes(q)
    );
  });

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const syncUpdatedCommunity = (updated: PageGroupSummary) => {
    setSelected(updated);
    setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    if (activePage?.id === updated.id) setActivePage(updated);
  };

  const handleToggleMembership = async (item: PageGroupSummary) => {
    if (!user?.handle || !user?.uid) return;
    const isJoined = joinedIds.has(item.id);
    const currentCount = isGroup
      ? Number(item.members ?? item.members_count ?? 0)
      : Number(item.followers ?? item.followers_count ?? 0);

    try {
      if (isGroup && !isJoined && String(item.privacy).toUpperCase() === 'PRIVATE') {
        const msg = await requestJoinPrivateGroup({
          groupId: item.id,
          userHandle: user.handle,
          userUid: user.uid,
        });
        showTempNotice(msg);
        return;
      }

      const res = await toggleMembership({
        id: item.id,
        type,
        currentCount,
        joining: !isJoined,
        userHandle: user.handle,
      });

      setJoinedIds((prev) => {
        const next = new Set(prev);
        if (res.joined) next.add(item.id);
        else next.delete(item.id);
        return next;
      });
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                ...(isGroup
                  ? { members: res.newCount, members_count: res.newCount }
                  : { followers: res.newCount, followers_count: res.newCount }),
              }
            : i
        )
      );
      if (selected?.id === item.id) {
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                ...(isGroup
                  ? { members: res.newCount, members_count: res.newCount }
                  : { followers: res.newCount, followers_count: res.newCount }),
              }
            : null
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleSelectCommunityMedia = (kind: 'avatar' | 'cover', file: File | null) => {
    setMediaMenu(null);
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setPendingUpload({ kind, file, previewUrl });
    setUploadPercent(0);
  };

  const handleConfirmMediaUpload = async () => {
    if (!selected || !pendingUpload || !session?.access_token) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const updated = await uploadCommunityMedia({
        id: selected.id,
        kind: pendingUpload.kind,
        file: pendingUpload.file,
        accessToken: session.access_token,
        onProgress: (pct) => setUploadPercent(pct),
      });
      URL.revokeObjectURL(pendingUpload.previewUrl);
      setPendingUpload(null);
      syncUpdatedCommunity(updated);
      showTempNotice(
        pendingUpload.kind === 'cover'
          ? `${label} cover updated!`
          : `${label} profile picture updated!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleRemoveCommunityMedia = async (kind: 'avatar' | 'cover') => {
    if (!selected || !session?.access_token) return;
    setMediaMenu(null);
    if (!window.confirm(`Remove this ${kind === 'cover' ? 'cover photo' : 'avatar'}?`)) return;
    try {
      const updated = await uploadCommunityMedia({
        id: selected.id,
        kind,
        file: null,
        remove: true,
        accessToken: session.access_token,
      });
      syncUpdatedCommunity(updated);
      showTempNotice(`${kind === 'cover' ? 'Cover photo' : 'Avatar'} removed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove photo.');
    }
  };

  const openEditModal = () => {
    if (!selected) return;
    setEditName(selected.name || '');
    setEditCategory(selected.category || 'General');
    setEditPrivacy(
      String(selected.privacy || 'PUBLIC').toUpperCase() === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC'
    );
    setEditDesc(selected.description || '');
    setEditLocation(selected.location || '');
    setEditWebsite(selected.website || '');
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !editName.trim()) return;
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await updatePageOrGroupDetails(selected.id, {
        name: editName,
        category: editCategory,
        privacy: isGroup ? editPrivacy : undefined,
        description: editDesc,
        location: editLocation,
        website: editWebsite,
      });
      syncUpdatedCommunity(updated);
      setEditOpen(false);
      showTempNotice(`${label} details saved!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.handle || !user?.uid || !createName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createPageOrGroup({
        type,
        name: createName,
        handle: createHandle,
        category: createCategory,
        privacy: createPrivacy,
        description: createDesc,
        location: createLocation,
        website: createWebsite,
        ownerHandle: user.handle,
        creatorUid: user.uid,
        avatarFile: createAvatar,
        coverFile: createCover,
        accessToken: session?.access_token,
      });
      setItems((prev) => [created, ...prev]);
      setJoinedIds((prev) => new Set(prev).add(created.id));
      setCreateOpen(false);
      setCreateName('');
      setCreateHandle('');
      setCreateDesc('');
      setCreateAvatar(null);
      setCreateCover(null);
      setSelected(created);
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to create ${label.toLowerCase()}.`);
    } finally {
      setCreating(false);
    }
  };

  const handlePublishCommunityPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !user?.handle || !session?.access_token) return;
    setPosting(true);
    setError(null);
    try {
      if (isGroup) {
        const created = await createGroupPost({
          groupId: selected.id,
          username: user.name,
          userHandle: user.handle,
          userAvatarPath: user.avatar_path || user.avatar_type,
          caption: postText,
          file: postFile,
          accessToken: session.access_token,
        });
        setPosts((prev) => [created, ...prev]);
      } else {
        const pageHandle = (selected.handle || selected.id).replace(/^@+/, '');
        const pageAvatar = selected.avatar_path || selected.avatar_url || selected.avatar_type;
        const created = await createPost({
          username: selected.name,
          userHandle: pageHandle,
          userAvatarType: 'default',
          userAvatarPath: pageAvatar || null,
          caption: postText,
          audience: 'PUBLIC',
          file: postFile,
          accessToken: session.access_token,
        });
        setPosts((prev) => [created, ...prev]);
      }
      setPostText('');
      setPostFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post.');
    } finally {
      setPosting(false);
    }
  };

  const handleRespondRequest = async (
    req: GroupJoinRequestItem,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    try {
      await respondGroupJoinRequest(req.id, decision);
      setRequests((prev) => prev.filter((r) => r.id !== req.id));
      if (selected && decision === 'APPROVED') {
        void loadSelectedDetail(selected);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update request.');
    }
  };

  const handleRemoveMember = async (memberHandle: string, ban: boolean) => {
    if (!selected || !user?.handle) return;
    if (!window.confirm(`${ban ? 'Ban' : 'Remove'} @${memberHandle} from this group?`)) return;
    const count = Number(selected.members ?? selected.members_count ?? members.length);
    const nextCount = await removeOrBanGroupMember({
      groupId: selected.id,
      userHandle: memberHandle,
      actorHandle: user.handle,
      ban,
      currentMembersCount: count,
    });
    setMembers((prev) =>
      prev.filter((m) => m.user_handle.toLowerCase() !== memberHandle.toLowerCase())
    );
    setSelected((prev) =>
      prev ? { ...prev, members: nextCount, members_count: nextCount } : null
    );
  };

  const handleDeleteCommunity = async () => {
    if (!selected) return;
    if (!window.confirm(`Delete "${selected.name}" permanently?`)) return;
    await deletePageOrGroup(selected.id);
    setItems((prev) => prev.filter((i) => i.id !== selected.id));
    if (activePage?.id === selected.id) setActivePage(null);
    setSelected(null);
    setSearchParams({});
  };

  const handleReportCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !user?.handle || !reportReason.trim()) return;
    try {
      await reportContent({
        contentType: 'USER',
        contentId: selected.id,
        reporterHandle: user.handle,
        targetHandle: selected.owner_handle || selected.handle || selected.name,
        reason: `[${label}: ${selected.name}] ${reportReason}`,
      });
      setReportOpen(false);
      setReportReason('');
      showTempNotice(`${label} report submitted to moderation.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleOpenShareModal = () => {
    if (!selected) return;
    if (isGroup) {
      const url = buildShareUrl(`/group/${selected.id}`);
      setSharePayload({
        kind: 'GROUP',
        title: selected.name,
        subtitle: selected.description || `${selected.category || 'Community'} Group`,
        url,
        shareText: `Join "${selected.name}" group on AvSocial:\n${url}`,
      });
    } else {
      const cleanHandle = (selected.handle || selected.id).replace(/^@+/, '');
      const url = buildShareUrl(`/@${cleanHandle}`);
      setSharePayload({
        kind: 'PAGE',
        title: selected.name,
        subtitle: `@${cleanHandle}`,
        url,
        shareText: `Follow ${selected.name} (@${cleanHandle}) Page on AvSocial:\n${url}`,
      });
    }
  };

  // Detail View (Page OR Group)
  if (selected) {
    const isOwner = isOwnerOfCommunity(selected, user?.handle, user?.uid);
    const isJoined = joinedIds.has(selected.id);
    const isPrivate = String(selected.privacy).toUpperCase() === 'PRIVATE';
    const count = isGroup
      ? Number(selected.members ?? selected.members_count ?? 0)
      : Number(selected.followers ?? selected.followers_count ?? 0);
    const coverRef = selected.cover_path || selected.cover_url || selected.cover_type;
    const avatarRef = selected.avatar_path || selected.avatar_url || selected.avatar_type;
    const hasCover = Boolean(resolveMediaUrl(coverRef));
    const hasAvatar = Boolean(resolveMediaUrl(avatarRef));
    const totalLikes =
      posts.reduce((acc, p) => acc + p.likesCount, 0) +
      pageReels.reduce((acc, r) => acc + r.likesCount, 0);
    const totalComments =
      posts.reduce((acc, p) => acc + p.commentsCount, 0) +
      pageReels.reduce((acc, r) => acc + r.commentsCount, 0);

    return (
      <div className="space-y-5">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleSelectCommunityMedia('avatar', e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleSelectCommunityMedia('cover', e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setSearchParams({});
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" /> Back to {plural}
          </button>

          <div className="flex items-center gap-2">
            {!isOwner && (
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" /> Report {label}
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => void handleDeleteCommunity()}
                className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete {label}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
            {notice}
          </div>
        )}

        {/* Header Card: Page (Avatar + Cover) vs Group (Facebook-style Cover-only Banner) */}
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl overflow-hidden shadow-sm">
          <div className="h-44 sm:h-52 bg-gradient-to-br from-[#7000FF] to-[#E1306C] relative">
            {hasCover && (
              <PrivateImage srcPath={coverRef} alt={selected.name} className="w-full h-full object-cover" />
            )}

            {isOwner && (
              <div className="absolute top-3 right-3 z-20">
                <button
                  type="button"
                  onClick={() => setMediaMenu((m) => (m === 'cover' ? null : 'cover'))}
                  className="px-3 py-1.5 rounded-xl bg-black/65 hover:bg-black/80 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg"
                >
                  <Camera className="w-3.5 h-3.5" /> Edit Cover
                </button>
                {mediaMenu === 'cover' && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] rounded-xl shadow-2xl py-1 text-xs z-30">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="w-full px-3 py-2 text-left text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2 font-semibold"
                    >
                      <Upload className="w-3.5 h-3.5 text-purple-500" /> Upload Cover
                    </button>
                    {hasCover && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveCommunityMedia('cover')}
                        className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Cover
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={`px-6 pb-6 ${isGroup ? 'pt-5' : 'pt-0'}`}>
            <div
              className={`flex flex-wrap items-end justify-between gap-4 relative z-10 ${
                isGroup ? '' : '-mt-12'
              }`}
            >
              {!isGroup ? (
                <div className="relative">
                  <div className="p-1.5 rounded-full bg-white dark:bg-[#17181E] shadow-md">
                    <UserAvatar name={selected.name} avatarPath={avatarRef} size="2xl" />
                  </div>
                  {isOwner && (
                    <div className="absolute bottom-1 right-1 z-20">
                      <button
                        type="button"
                        onClick={() => setMediaMenu((m) => (m === 'avatar' ? null : 'avatar'))}
                        className="w-8 h-8 rounded-full bg-[#7000FF] text-white border-2 border-white dark:border-[#17181E] flex items-center justify-center shadow-lg hover:bg-[#5B00D6]"
                        title="Edit Page Picture"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                      {mediaMenu === 'avatar' && (
                        <div className="absolute left-0 mt-1.5 w-44 bg-white dark:bg-[#1F212A] border border-gray-200 dark:border-[#2D303A] rounded-xl shadow-2xl py-1 text-xs z-30">
                          <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            className="w-full px-3 py-2 text-left text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2 font-semibold"
                          >
                            <Upload className="w-3.5 h-3.5 text-purple-500" /> Upload Avatar
                          </button>
                          {hasAvatar && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveCommunityMedia('avatar')}
                              className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 font-semibold"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove Avatar
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-2xl font-black text-gray-900 dark:text-white">
                      {selected.name}
                    </h1>
                    <VerifiedBadge verified={Boolean(selected.is_verified)} badgeType={selected.badge_type} />
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-[11px] font-bold text-gray-700 dark:text-zinc-300">
                      {isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                      {isPrivate ? 'Private Group' : 'Public Group'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    {selected.category || 'Community'} · {count.toLocaleString()} members
                    {selected.location ? ` · ${selected.location}` : ''}
                  </p>
                </div>
              )}

              {/* Header Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-2">
                {!isGroup && isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePage(activePage?.id === selected.id ? null : selected)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                        activePage?.id === selected.id
                          ? 'bg-purple-600 text-white border-transparent'
                          : 'bg-gray-100 dark:bg-[#23252E] text-gray-900 dark:text-white border-transparent'
                      }`}
                    >
                      {activePage?.id === selected.id ? 'Exit Page Mode' : 'Switch to Page'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage(selected);
                        navigate('/monetization');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-[#FFB800] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Wallet className="w-3.5 h-3.5" /> Monetization
                    </button>
                  </>
                )}

                {isOwner && (
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit {label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleMembership(selected)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    isJoined
                      ? 'bg-gray-100 dark:bg-[#23252E] text-gray-900 dark:text-white'
                      : 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
                  }`}
                >
                  {isJoined ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5 text-emerald-500" />{' '}
                      {isGroup ? 'Joined' : 'Following'}
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />{' '}
                      {isGroup ? (isPrivate ? 'Request Join' : 'Join Group') : 'Follow Page'}
                    </>
                  )}
                </button>

                {!isGroup && !isOwner && selected.owner_handle && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/messages?to=${encodeURIComponent(selected.owner_handle || '')}`)
                    }
                    className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-sky-500" /> Message
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleOpenShareModal}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isGroup ? 'Share / Invite' : 'Share Page'}</span>
                </button>
              </div>
            </div>

            {/* Page Title & Bio (Groups already showed title in banner bottom row) */}
            {!isGroup && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-black text-gray-900 dark:text-white">
                    {selected.name}
                  </h1>
                  <VerifiedBadge verified={Boolean(selected.is_verified)} badgeType={selected.badge_type} />
                </div>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  {selected.handle ? `@${selected.handle} · ` : ''}
                  {selected.category || 'General'} · {count.toLocaleString()} followers
                  {selected.location ? ` · ${selected.location}` : ''}
                </p>
                {selected.description && (
                  <p className="text-sm text-gray-700 dark:text-zinc-200">{selected.description}</p>
                )}

                {/* Page Owner Quick Publish Shortcuts + Page Insights */}
                {isOwner && (
                  <div className="pt-2 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => composerRef.current?.scrollIntoView({ behavior: 'smooth' })}
                        className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <ImageIcon className="w-3.5 h-3.5" /> Page Post
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePage(selected);
                          navigate('/create?tab=reel');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Film className="w-3.5 h-3.5" /> Upload Page Reel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePage(selected);
                          navigate('/create?tab=story');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Add Page Story
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A]">
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                          <BarChart3 className="w-3 h-3 text-purple-500" /> Followers
                        </p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {count.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">Uploads</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {posts.length + pageReels.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">Likes</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {totalLikes.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase">Comments</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {totalComments.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {isGroup && selected.description && (
              <p className="text-sm text-gray-700 dark:text-zinc-200 mt-3 pt-3 border-t border-gray-100 dark:border-[#2D303A]">
                {selected.description}
              </p>
            )}
          </div>
        </div>

        {/* Detail Tabs */}
        <div className="flex flex-wrap gap-2">
          {(isGroup
            ? [
                { id: 'FEED' as const, label: `Feed (${posts.length})` },
                { id: 'MEMBERS' as const, label: `Members (${members.length})` },
                ...(isOwner
                  ? [{ id: 'REQUESTS' as const, label: `Requests (${requests.length})` }]
                  : []),
                { id: 'ABOUT' as const, label: 'About & Rules' },
              ]
            : [
                { id: 'FEED' as const, label: `Posts (${posts.length})` },
                { id: 'REELS' as const, label: `Reels (${pageReels.length})` },
                { id: 'ABOUT' as const, label: 'About' },
              ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDetailTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                detailTab === t.id
                  ? 'bg-gray-900 text-white border-gray-900 dark:bg-[#23252E]'
                  : 'bg-white dark:bg-[#17181E] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Post Composer (Group members OR Page owner) */}
        {detailTab === 'FEED' &&
          ((isGroup && (isJoined || isOwner || !isPrivate)) || (!isGroup && isOwner)) && (
            <form
              ref={composerRef}
              onSubmit={handlePublishCommunityPost}
              className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm"
            >
              <textarea
                rows={2}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder={
                  isGroup
                    ? `Share something in ${selected.name}...`
                    : `Publish a post as ${selected.name}...`
                }
                className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#0F1014] text-xs font-bold text-gray-700 dark:text-zinc-300 inline-flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-emerald-500" />
                  <span>{postFile ? postFile.name : 'Photo / Video'}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => setPostFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="submit"
                  disabled={posting || (!postText.trim() && !postFile)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{posting ? 'Posting...' : 'Post'}</span>
                </button>
              </div>
            </form>
          )}

        {/* Detail Tab Body */}
        {loadingDetail ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
            Loading {label.toLowerCase()} details...
          </div>
        ) : detailTab === 'REELS' ? (
          pageReels.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No reels published by this page yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {pageReels.map((reel) => (
                <Link
                  key={reel.remoteId || reel.id}
                  to={`/reels/${reel.remoteId}`}
                  className="aspect-[9/14] rounded-2xl overflow-hidden bg-black relative group border border-gray-200 dark:border-[#2D303A]"
                >
                  <PrivateVideo
                    srcPath={reel.storagePath || reel.videoUrl || reel.imageRes}
                    className="w-full h-full object-cover"
                    muted
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent text-white">
                    <p className="text-[11px] font-bold truncate">{reel.caption || reel.music}</p>
                    <p className="text-[10px] text-zinc-300">❤️ {reel.likesCount}</p>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : detailTab === 'MEMBERS' ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
            {members.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-500 dark:text-zinc-400">
                No members listed yet.
              </p>
            ) : (
              members.map((m) => {
                const isSelf = m.user_handle.toLowerCase() === (user?.handle || '').toLowerCase();
                return (
                  <div
                    key={m.user_handle}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <Link
                      to={`/@${m.user_handle}`}
                      className="text-sm font-bold text-gray-900 dark:text-white hover:underline inline-flex items-center gap-1.5"
                    >
                      <span>@{m.user_handle}</span>
                      {m.role === 'ADMIN' && <Crown className="w-3.5 h-3.5 text-[#FFB800]" />}
                    </Link>
                    {isOwner && !isSelf && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(m.user_handle, false)}
                          className="p-1.5 rounded-lg bg-gray-100 dark:bg-[#23252E] text-gray-600 dark:text-zinc-300"
                          title="Remove member"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(m.user_handle, true)}
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400"
                          title="Ban member"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : detailTab === 'REQUESTS' ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
            {requests.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-500 dark:text-zinc-400">
                No pending join requests.
              </p>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                      @{r.requester_handle}
                    </p>
                    {r.message && (
                      <p className="text-xs text-gray-500 dark:text-zinc-400">{r.message}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondRequest(r, 'APPROVED')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespondRequest(r, 'REJECTED')}
                      className="px-3 py-1.5 rounded-lg bg-gray-200 dark:bg-[#23252E] text-gray-800 dark:text-zinc-300 text-xs font-bold"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : detailTab === 'ABOUT' ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
              <Info className="w-4 h-4 text-purple-500" />
              {isGroup ? 'Group Rules & About' : 'Page Information'}
            </h3>
            <p className="text-xs text-gray-600 dark:text-zinc-300 whitespace-pre-wrap">
              {selected.description || `Welcome to ${selected.name}. Be respectful and follow community guidelines.`}
            </p>
            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100 dark:border-[#2D303A] text-xs">
              <div className="flex items-center gap-2 text-gray-600 dark:text-zinc-400">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  Admin: <strong>@{selected.owner_handle || selected.admin_handle || 'admin'}</strong>
                </span>
              </div>
              {selected.location && (
                <div className="flex items-center gap-2 text-gray-600 dark:text-zinc-400">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  <span>{selected.location}</span>
                </div>
              )}
              {selected.website && (
                <div className="flex items-center gap-2 text-gray-600 dark:text-zinc-400">
                  <Globe className="w-3.5 h-3.5 text-sky-500" />
                  <a
                    href={
                      selected.website.startsWith('http')
                        ? selected.website
                        : `https://${selected.website}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="text-purple-600 dark:text-purple-400 hover:underline truncate"
                  >
                    {selected.website}
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
            No posts in this {label.toLowerCase()} yet.
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.remoteId || post.id}
                post={post}
                groupPinMode={
                  isGroup
                    ? {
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
                      }
                    : undefined
                }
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
          </div>
        )}

        {/* Media Upload Preview + % Progress Modal */}
        {pendingUpload && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  Preview {pendingUpload.kind === 'cover' ? 'Cover Photo' : 'Avatar'}
                </h3>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => {
                    URL.revokeObjectURL(pendingUpload.previewUrl);
                    setPendingUpload(null);
                  }}
                  className="text-gray-400 hover:text-gray-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl overflow-hidden bg-black max-h-64 flex items-center justify-center">
                <img
                  src={pendingUpload.previewUrl}
                  alt="Upload preview"
                  className="max-h-64 object-contain"
                />
              </div>
              {uploadingMedia && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold text-purple-600 dark:text-purple-400">
                    <span>Uploading...</span>
                    <span>{uploadPercent}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] transition-all"
                      style={{ width: `${uploadPercent}%` }}
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => {
                    URL.revokeObjectURL(pendingUpload.previewUrl);
                    setPendingUpload(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => void handleConfirmMediaUpload()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white disabled:opacity-50"
                >
                  {uploadingMedia ? `Uploading ${uploadPercent}%...` : 'Save Photo'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Community Modal */}
        {editOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveEdit}
              className="max-w-lg w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  Edit {label} Details
                </h3>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="text-gray-400 hover:text-gray-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder={`${label} Name`}
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
                />
                <input
                  type="text"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  placeholder="Category"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                {isGroup && (
                  <div className="grid grid-cols-2 gap-2">
                    {(['PUBLIC', 'PRIVATE'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setEditPrivacy(p)}
                        className={`py-2 rounded-xl text-xs font-bold border ${
                          editPrivacy === p
                            ? 'bg-[#7000FF] text-white border-transparent'
                            : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
                        }`}
                      >
                        {p === 'PUBLIC' ? 'Public Group' : 'Private (Approval)'}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder={isGroup ? 'Description & Group Rules...' : 'Page bio & description...'}
                  className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="Location"
                    className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                  />
                  {!isGroup && (
                    <input
                      type="text"
                      value={editWebsite}
                      onChange={(e) => setEditWebsite(e.target.value)}
                      placeholder="Website"
                      className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Report Community Modal */}
        {reportOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <form
              onSubmit={handleReportCommunity}
              className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  Report {label}: {selected.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="text-gray-400 hover:text-gray-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder={`Why are you reporting this ${label.toLowerCase()}?`}
                className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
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

        <ShareSheetModal payload={sharePayload} onClose={() => setSharePayload(null)} />
      </div>
    );
  }

  // Directory View
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            {isGroup ? (
              <Users className="w-6 h-6 text-emerald-500" />
            ) : (
              <Flag className="w-6 h-6 text-indigo-500" />
            )}
            <span>{plural}</span>
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Owned by you: {ownedItems.length}/{maxAllowed}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={ownedItems.length >= maxAllowed}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Create {label}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${plural.toLowerCase()}...`}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
          />
        </div>
        {(
          [
            { id: 'ALL', label: 'Discover' },
            { id: 'MINE', label: `Your ${plural} (${ownedItems.length})` },
            { id: 'JOINED', label: isGroup ? 'Joined' : 'Following' },
          ] as Array<{ id: 'ALL' | 'MINE' | 'JOINED'; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilterTab(t.id)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border ${
              filterTab === t.id
                ? 'bg-gray-900 text-white border-gray-900 dark:bg-[#23252E]'
                : 'bg-white dark:bg-[#17181E] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading {plural.toLowerCase()}...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          No {plural.toLowerCase()} matched your filter.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const isJoined = joinedIds.has(item.id);
            const count = isGroup
              ? Number(item.members ?? item.members_count ?? 0)
              : Number(item.followers ?? item.followers_count ?? 0);
            const coverRef = item.cover_path || item.cover_url || item.cover_type;
            const avatarRef = item.avatar_path || item.avatar_url || item.avatar_type;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between"
              >
                <div onClick={() => setSelected(item)} className="cursor-pointer">
                  <div className="h-24 bg-gradient-to-br from-[#7000FF] to-[#E1306C] relative">
                    {resolveMediaUrl(coverRef) && (
                      <PrivateImage
                        srcPath={coverRef}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-4 pt-3 flex items-start gap-3">
                    {!isGroup && (
                      <div className="-mt-8 p-1 rounded-full bg-white dark:bg-[#17181E] shrink-0 relative z-10">
                        <UserAvatar name={item.name} avatarPath={avatarRef} size="md" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {item.name}
                        </h3>
                        <VerifiedBadge
                          verified={Boolean(item.is_verified)}
                          badgeType={item.badge_type}
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                        {item.category || 'General'} · {count.toLocaleString()}{' '}
                        {isGroup ? 'members' : 'followers'}
                      </p>
                      {item.description && (
                        <p className="text-xs text-gray-600 dark:text-zinc-300 line-clamp-2 mt-1.5">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(item)}
                    className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-zinc-200"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleMembership(item)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                      isJoined
                        ? 'bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-300'
                        : 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
                    }`}
                  >
                    {isJoined ? (isGroup ? 'Joined' : 'Following') : isGroup ? 'Join' : 'Follow'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateSubmit}
            className="max-w-lg w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Create New {label}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder={`${label} Name`}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={createHandle}
                  onChange={(e) => setCreateHandle(e.target.value)}
                  placeholder="Handle (optional)"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <input
                  type="text"
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  placeholder="Category"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
              </div>

              {isGroup && (
                <div className="grid grid-cols-2 gap-2">
                  {(['PUBLIC', 'PRIVATE'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setCreatePrivacy(p)}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        createPrivacy === p
                          ? 'bg-purple-600 text-white border-transparent'
                          : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
                      }`}
                    >
                      {p === 'PUBLIC' ? 'Public Group' : 'Private (Approval)'}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                rows={3}
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
                placeholder="Description..."
                className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={createLocation}
                  onChange={(e) => setCreateLocation(e.target.value)}
                  placeholder="Location (optional)"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <input
                  type="text"
                  value={createWebsite}
                  onChange={(e) => setCreateWebsite(e.target.value)}
                  placeholder="Website (optional)"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {!isGroup && (
                  <label className="cursor-pointer py-2 px-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-semibold text-gray-700 dark:text-zinc-300 text-center truncate">
                    {createAvatar ? createAvatar.name : 'Avatar Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setCreateAvatar(e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
                <label
                  className={`cursor-pointer py-2 px-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-semibold text-gray-700 dark:text-zinc-300 text-center truncate ${
                    isGroup ? 'col-span-2' : ''
                  }`}
                >
                  {createCover ? createCover.name : 'Cover Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setCreateCover(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !createName.trim()}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white disabled:opacity-50"
              >
                {creating ? 'Creating...' : `Create ${label}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
