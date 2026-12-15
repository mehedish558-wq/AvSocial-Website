import { supabase } from './supabase';
import { deleteMediaFromR2, uploadMediaToR2 } from './mediaUrl';
import {
  formatRelativeTime,
  normalizeReactionCode,
  resolveTimestampMs,
  type AuthorBadgeInfo,
} from './feedService';
import type {
  AppUser,
  BlockedUserItem,
  PostItem,
  PostReactionCode,
  ReelItem,
  StoryItem,
} from '../types/avsocial';

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

export async function fetchUserProfileByHandle(rawHandle: string): Promise<AppUser | null> {
  const clean = rawHandle.trim().replace(/^@+/, '');
  if (!clean) return null;
  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .ilike('handle', clean)
    .maybeSingle();
  if (error) throw error;
  return (data as AppUser | null) ?? null;
}

export async function fetchUserFollowStats(targetUid: string): Promise<{
  followers: string[];
  following: string[];
}> {
  const [followersRes, followingRes] = await Promise.all([
    supabase
      .from('follows')
      .select('follower_uid')
      .eq('following_uid', targetUid)
      .eq('is_following', true),
    supabase
      .from('follows')
      .select('following_uid')
      .eq('follower_uid', targetUid)
      .eq('is_following', true),
  ]);

  const followers = (Array.isArray(followersRes.data) ? followersRes.data : [])
    .map((r: { follower_uid?: string }) => r.follower_uid || '')
    .filter(Boolean);
  const following = (Array.isArray(followingRes.data) ? followingRes.data : [])
    .map((r: { following_uid?: string }) => r.following_uid || '')
    .filter(Boolean);

  return { followers, following };
}

export async function fetchUsersByUids(uids: string[]): Promise<AppUser[]> {
  if (uids.length === 0) return [];
  const unique = Array.from(new Set(uids));
  const { data, error } = await supabase
    .from('app_users')
    .select('uid, name, handle, avatar_type, avatar_path, verification_badge, is_verified, badge_type, bio')
    .in('uid', unique);
  if (error) throw error;
  return (data ?? []) as AppUser[];
}

export async function toggleFollowUser(params: {
  followerUid: string;
  followingUid: string;
  targetHandle?: string;
  shouldFollow: boolean;
}): Promise<void> {
  const { error } = await supabase.from('follows').upsert({
    follower_uid: params.followerUid,
    following_uid: params.followingUid,
    is_following: params.shouldFollow,
  });
  if (error) throw error;

  if (params.shouldFollow && params.targetHandle) {
    // Best-effort follow notification RPC
    await supabase
      .rpc('vn_follow_notify', {
        p_target_handle: params.targetHandle,
        p_action: 'started following you',
      })
      .then(() => undefined, () => undefined);
  }
}

export async function fetchBlockedUsers(blockerHandle: string): Promise<BlockedUserItem[]> {
  if (!blockerHandle) return [];
  const { data, error } = await supabase
    .from('user_blocks')
    .select('*')
    .ilike('blocker_handle', blockerHandle);
  if (error || !Array.isArray(data)) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    blockerId: cleanText(row.blocker_id),
    blockedId: cleanText(row.blocked_id),
    blockType: cleanText(row.block_type, 'ACCOUNT'),
    targetHandle: cleanText(row.target_handle),
    targetName: cleanText(row.target_name),
    targetAvatar: cleanText(row.target_avatar) || null,
  }));
}

export async function blockUser(params: {
  blockerId: string;
  blockerHandle: string;
  blockedId: string;
  targetHandle: string;
  targetName: string;
  targetAvatar?: string | null;
}): Promise<void> {
  const { error } = await supabase.from('user_blocks').insert({
    blocker_id: params.blockerId,
    blocker_handle: params.blockerHandle,
    blocked_id: params.blockedId,
    block_type: 'ACCOUNT',
    target_handle: params.targetHandle,
    target_name: params.targetName || params.targetHandle,
    ...(params.targetAvatar ? { target_avatar: params.targetAvatar } : {}),
  });
  if (error) throw error;
}

export async function unblockUser(params: {
  blockerHandle: string;
  targetHandle: string;
}): Promise<void> {
  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .ilike('blocker_handle', params.blockerHandle)
    .ilike('target_handle', params.targetHandle);
  if (error) throw error;
}

function mapSimplePosts(
  rows: Array<Record<string, unknown>>,
  likedMap: Map<number, PostReactionCode>,
  savedSet: Set<number>,
  repostSet: Set<number>
): PostItem[] {
  return rows.map((row) => {
    const id = Number(row.id ?? 0);
    const ts = resolveTimestampMs(row);
    const reaction = likedMap.get(id) ?? null;
    return {
      id,
      remoteId: String(row.id ?? ''),
      username: cleanText(row.username, 'AvSocial User'),
      userHandle: cleanText(row.user_handle),
      userAvatarType: cleanText(row.user_avatar_type, 'default'),
      userAvatarPath: cleanText(row.user_avatar_path) || null,
      actionText: cleanText(row.action_text),
      postImageRes: cleanText(row.post_image_res),
      storagePath: cleanText(row.storage_path) || null,
      thumbnailPath: cleanText(row.thumbnail_path) || null,
      caption: cleanText(row.caption),
      likesCount: Number(row.likes_count ?? 0),
      isLiked: reaction !== null,
      userReaction: reaction,
      reactionSummary: '',
      isSaved: savedSet.has(id),
      isReposted: repostSet.has(id),
      repostsCount: Number(row.reposts_count ?? 0),
      commentsCount: Number(row.comments_count ?? 0),
      isPublic: row.is_public !== false,
      isReelPost: Boolean(row.is_reel_post),
      timeAgo: formatRelativeTime(ts),
      timestamp: ts,
      mimeType: cleanText(row.mime_type) || null,
      groupId: cleanText(row.group_id),
      audience: cleanText(row.audience, 'PUBLIC'),
      bgStyle: cleanText(row.bg_style),
      isPinned: Boolean(row.is_pinned),
      isFeatured: Boolean(row.is_featured),
      commentsLocked: Boolean(row.comments_locked),
    };
  });
}

async function loadUserInteractionSets(currentUid?: string | null) {
  if (!currentUid) {
    return {
      likedMap: new Map<number, PostReactionCode>(),
      savedSet: new Set<number>(),
      repostSet: new Set<number>(),
    };
  }
  const [likesRes, savedRes, repostsRes] = await Promise.all([
    supabase.from('post_likes').select('post_id, reaction').eq('user_id', currentUid),
    supabase.from('saved_posts').select('post_id').eq('user_id', currentUid),
    supabase.from('post_reposts').select('post_id').eq('user_id', currentUid),
  ]);

  const likedMap = new Map<number, PostReactionCode>();
  if (Array.isArray(likesRes.data)) {
    for (const r of likesRes.data as Array<{ post_id: number; reaction?: string }>) {
      const pid = Number(r.post_id);
      if (pid) likedMap.set(pid, normalizeReactionCode(r.reaction) ?? 'LIKE');
    }
  }
  const savedSet = new Set<number>(
    (Array.isArray(savedRes.data) ? savedRes.data : []).map((r: { post_id: number }) =>
      Number(r.post_id)
    )
  );
  const repostSet = new Set<number>(
    (Array.isArray(repostsRes.data) ? repostsRes.data : []).map((r: { post_id: number }) =>
      Number(r.post_id)
    )
  );
  return { likedMap, savedSet, repostSet };
}

export async function fetchUserPosts(
  handle: string,
  currentUid?: string | null
): Promise<PostItem[]> {
  const [{ data, error }, interactions] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .ilike('user_handle', handle)
      .order('timestamp', { ascending: false })
      .limit(50),
    loadUserInteractionSets(currentUid),
  ]);
  if (error) throw error;
  return mapSimplePosts(
    (data ?? []) as Array<Record<string, unknown>>,
    interactions.likedMap,
    interactions.savedSet,
    interactions.repostSet
  );
}

export async function fetchUserReels(handle: string): Promise<ReelItem[]> {
  const { data, error } = await supabase
    .from('reels')
    .select('*')
    .ilike('handle', handle)
    .order('timestamp', { ascending: false })
    .limit(40);
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: Number(row.id ?? 0),
    remoteId: String(row.id ?? ''),
    author: cleanText(row.author, 'Creator'),
    handle: cleanText(row.handle),
    avatarType: cleanText(row.avatar_type, 'default'),
    userAvatarPath: cleanText(row.user_avatar_path) || null,
    caption: cleanText(row.caption),
    music: cleanText(row.music, 'Original Audio'),
    audioUrl: cleanText(row.audio_url),
    imageRes: cleanText(row.image_res),
    videoUrl: cleanText(row.video_url),
    storagePath: cleanText(row.storage_path) || null,
    thumbnailPath: cleanText(row.thumbnail_path) || null,
    effectName: cleanText(row.effect_name) || null,
    likesCount: Number(row.likes_count ?? 0),
    commentsCount: Number(row.comments_count ?? 0),
    sharesCount: Number(row.shares_count ?? 0),
    durationSecs: Number(row.duration_secs ?? 0),
    isLiked: false,
    userReaction: null,
    reactionSummary: '',
    isSaved: false,
    isReposted: false,
    isPublic: row.is_public !== false,
    isFeatured: Boolean(row.is_featured),
    isAudioMuted: Boolean(row.is_audio_muted),
    commentsLocked: Boolean(row.comments_locked),
    timestamp: resolveTimestampMs(row),
    mimeType: cleanText(row.mime_type) || null,
  }));
}

export async function fetchSavedPosts(
  currentUid: string
): Promise<{ posts: PostItem[]; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const interactions = await loadUserInteractionSets(currentUid);
  const ids = Array.from(interactions.savedSet);
  if (ids.length === 0) return { posts: [], badgesByHandle: {} };

  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .in('id', ids)
    .order('timestamp', { ascending: false });
  if (error) throw error;

  const posts = mapSimplePosts(
    (data ?? []) as Array<Record<string, unknown>>,
    interactions.likedMap,
    interactions.savedSet,
    interactions.repostSet
  );
  return { posts, badgesByHandle: {} };
}

export async function fetchRepostedPosts(
  targetUid: string,
  currentUid?: string | null
): Promise<PostItem[]> {
  const [repostIdsRes, interactions] = await Promise.all([
    supabase.from('post_reposts').select('post_id').eq('user_id', targetUid),
    loadUserInteractionSets(currentUid),
  ]);
  const ids = (Array.isArray(repostIdsRes.data) ? repostIdsRes.data : [])
    .map((r: { post_id: number }) => Number(r.post_id))
    .filter(Boolean);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .in('id', ids)
    .order('timestamp', { ascending: false });
  if (error) throw error;
  return mapSimplePosts(
    (data ?? []) as Array<Record<string, unknown>>,
    interactions.likedMap,
    interactions.savedSet,
    interactions.repostSet
  );
}

export async function fetchStoryArchive(handle: string): Promise<StoryItem[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .or(`username.ilike.${handle},user_handle.ilike.${handle}`)
    .order('timestamp', { ascending: false })
    .limit(60);
  if (error) throw error;

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    remoteId: String(row.id ?? ''),
    username: cleanText(row.username) || cleanText(row.user_handle) || handle,
    userAvatarType: cleanText(row.user_avatar_type, 'default'),
    userAvatarPath: cleanText(row.user_avatar_path) || null,
    imageRes: cleanText(row.image_res) || cleanText(row.media_url),
    storagePath: cleanText(row.storage_path) || cleanText(row.media_url) || null,
    caption: cleanText(row.caption),
    timestamp: resolveTimestampMs(row),
    expiresAt: cleanText(row.expires_at) || null,
    mediaType: cleanText(row.media_type, 'image'),
    mimeType: cleanText(row.mime_type) || null,
    visibility: cleanText(row.visibility, 'public'),
    isArchived: Boolean(row.is_archived),
  }));
}

async function shareProfilePhotoUpdatePost(params: {
  uid: string;
  target: 'avatar' | 'cover';
  storageKey: string;
  mimeType?: string;
  fileSize?: number;
  customCaption?: string;
}): Promise<void> {
  const { data: u } = await supabase
    .from('app_users')
    .select('name, handle, avatar_path, avatar_type')
    .eq('uid', params.uid)
    .maybeSingle();

  const row = (u || {}) as Record<string, unknown>;
  const handle = String(row.handle || '').trim();
  if (!handle) return;
  const name = String(row.name || handle).trim();
  const avatarPath =
    params.target === 'avatar'
      ? params.storageKey
      : String(row.avatar_path || row.avatar_type || '') || null;

  const isAvatar = params.target === 'avatar';
  const defaultAction = isAvatar ? 'Updated profile picture 📸' : 'Updated cover photo ✨';
  const finalCaption = params.customCaption?.trim() || defaultAction;

  await supabase.from('posts').insert({
    user_uid: params.uid,
    username: name,
    user_handle: handle,
    user_avatar_type: avatarPath || 'default',
    user_avatar_path: avatarPath,
    action_text: defaultAction,
    post_image_res: params.storageKey,
    storage_path: params.storageKey,
    caption: finalCaption,
    likes_count: 0,
    is_public: true,
    is_reel_post: false,
    timestamp: Date.now(),
    storage_provider: 'cloudflare_r2',
    mime_type: params.mimeType || 'image/jpeg',
    file_size: params.fileSize || 0,
    audience: 'PUBLIC',
  });
}

export async function updateUserProfile(params: {
  uid: string;
  name: string;
  bio: string;
  location: string;
  website: string;
  dateOfBirth: string;
  isPublic: boolean;
  avatarFile?: File | null;
  coverFile?: File | null;
  removeAvatar?: boolean;
  removeCover?: boolean;
  previousAvatarPath?: string | null;
  previousCoverPath?: string | null;
  accessToken: string;
  onProgress?: (percent: number) => void;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    name: params.name.trim(),
    bio: params.bio.trim(),
    location: params.location.trim(),
    website: params.website.trim(),
    date_of_birth: params.dateOfBirth.trim(),
    is_public: params.isPublic,
  };

  let uploadedAvatarKey = '';
  let uploadedCoverKey = '';

  if (params.avatarFile) {
    const uploaded = await uploadMediaToR2(params.avatarFile, 'profile', params.accessToken, {
      onProgress: params.onProgress,
    });
    uploadedAvatarKey = uploaded.key || uploaded.path;
    payload.avatar_type = uploadedAvatarKey;
    payload.avatar_path = uploadedAvatarKey;
    payload.avatar_provider = 'cloudflare_r2';
    payload.avatar_mime = params.avatarFile.type;
    payload.avatar_size = params.avatarFile.size;
  } else if (params.removeAvatar) {
    payload.avatar_type = 'default';
    payload.avatar_path = '';
    if (params.previousAvatarPath && params.previousAvatarPath !== 'default') {
      await deleteMediaFromR2(params.previousAvatarPath, params.accessToken).catch(() => undefined);
    }
  }

  if (params.coverFile) {
    const uploaded = await uploadMediaToR2(params.coverFile, 'cover', params.accessToken, {
      onProgress: params.onProgress,
    });
    uploadedCoverKey = uploaded.key || uploaded.path;
    payload.cover_type = uploadedCoverKey;
    payload.cover_path = uploadedCoverKey;
    payload.cover_provider = 'cloudflare_r2';
    payload.cover_mime = params.coverFile.type;
    payload.cover_size = params.coverFile.size;
  } else if (params.removeCover) {
    payload.cover_type = 'default';
    payload.cover_path = '';
    if (params.previousCoverPath && params.previousCoverPath !== 'default') {
      await deleteMediaFromR2(params.previousCoverPath, params.accessToken).catch(() => undefined);
    }
  }

  let { error } = await supabase.from('app_users').update(payload).eq('uid', params.uid);
  if (error && (error.message.includes('website') || error.message.includes('date_of_birth'))) {
    const fallback = { ...payload };
    delete fallback.website;
    delete fallback.date_of_birth;
    const retry = await supabase.from('app_users').update(fallback).eq('uid', params.uid);
    error = retry.error;
  }
  if (error) throw error;

  if (uploadedAvatarKey) {
    await shareProfilePhotoUpdatePost({
      uid: params.uid,
      target: 'avatar',
      storageKey: uploadedAvatarKey,
      mimeType: params.avatarFile?.type,
      fileSize: params.avatarFile?.size,
    }).catch(() => undefined);
  }
  if (uploadedCoverKey) {
    await shareProfilePhotoUpdatePost({
      uid: params.uid,
      target: 'cover',
      storageKey: uploadedCoverKey,
      mimeType: params.coverFile?.type,
      fileSize: params.coverFile?.size,
    }).catch(() => undefined);
  }
}

export async function quickUploadProfileMedia(params: {
  uid: string;
  target: 'avatar' | 'cover';
  file: File;
  accessToken: string;
  caption?: string;
  shareToFeed?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  const uploadType = params.target === 'avatar' ? 'profile' : 'cover';
  const uploaded = await uploadMediaToR2(params.file, uploadType, params.accessToken, {
    onProgress: params.onProgress,
  });
  const key = uploaded.key || uploaded.path;

  const payload =
    params.target === 'avatar'
      ? {
          avatar_type: key,
          avatar_path: key,
          avatar_provider: 'cloudflare_r2',
          avatar_mime: params.file.type,
          avatar_size: params.file.size,
        }
      : {
          cover_type: key,
          cover_path: key,
          cover_provider: 'cloudflare_r2',
          cover_mime: params.file.type,
          cover_size: params.file.size,
        };

  const { error } = await supabase.from('app_users').update(payload).eq('uid', params.uid);
  if (error) throw error;

  if (params.shareToFeed !== false) {
    await shareProfilePhotoUpdatePost({
      uid: params.uid,
      target: params.target,
      storageKey: key,
      mimeType: params.file.type,
      fileSize: params.file.size,
      customCaption: params.caption,
    }).catch(() => undefined);
  }

  return key;
}

export async function quickRemoveProfileMedia(params: {
  uid: string;
  target: 'avatar' | 'cover';
  deletePermanent?: boolean;
  previousPath?: string | null;
  accessToken?: string;
}): Promise<void> {
  const payload =
    params.target === 'avatar'
      ? { avatar_type: 'default', avatar_path: '' }
      : { cover_type: 'default', cover_path: '' };

  const { error } = await supabase.from('app_users').update(payload).eq('uid', params.uid);
  if (error) throw error;

  if (params.deletePermanent && params.previousPath && params.previousPath !== 'default') {
    // Also remove any feed post sharing this permanently deleted avatar/cover
    await supabase
      .from('posts')
      .delete()
      .eq('storage_path', params.previousPath)
      .then(() => undefined, () => undefined);

    if (params.accessToken) {
      await deleteMediaFromR2(params.previousPath, params.accessToken).catch(() => undefined);
    }
  }
}

