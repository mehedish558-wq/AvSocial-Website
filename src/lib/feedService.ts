import { supabase } from './supabase';
import { deleteMediaFromR2, resolveMediaUrl, uploadMediaToR2 } from './mediaUrl';
import { checkTextModeration } from './badWords';
import type {
  AppUser,
  CommentItem,
  PageGroupSummary,
  PostItem,
  PostReactionCode,
  StoryItem,
} from '../types/avsocial';

export const POST_REACTIONS: Array<{
  code: PostReactionCode;
  emoji: string;
  label: string;
  color: string;
}> = [
  { code: 'LIKE', emoji: '👍', label: 'Like', color: '#1877F2' },
  { code: 'LOVE', emoji: '❤️', label: 'Love', color: '#F33E58' },
  { code: 'CARE', emoji: '🥰', label: 'Care', color: '#F7B125' },
  { code: 'HAHA', emoji: '😆', label: 'Haha', color: '#F7B125' },
  { code: 'WOW', emoji: '😮', label: 'Wow', color: '#F7B125' },
  { code: 'SAD', emoji: '😢', label: 'Sad', color: '#F7B125' },
  { code: 'ANGRY', emoji: '😡', label: 'Angry', color: '#E9710F' },
];

export function normalizeReactionCode(code?: string | null): PostReactionCode | null {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean) return null;
  if (clean === 'SHOE') return 'LIKE';
  const match = POST_REACTIONS.find((r) => r.code === clean);
  return match ? match.code : null;
}

export function resolveTimestampMs(row: Record<string, unknown>): number {
  const ts = row.timestamp;
  if (typeof ts === 'number' && ts > 0) return ts;
  if (typeof ts === 'string' && /^\d+$/.test(ts)) return Number(ts);
  const created = row.created_at;
  if (typeof created === 'string' && created) {
    const parsed = Date.parse(created);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d`;
  return new Date(timestampMs).toLocaleDateString();
}

export function isVideoMedia(post: Pick<PostItem, 'mimeType' | 'storagePath' | 'postImageRes'>): boolean {
  if (post.mimeType?.toLowerCase().startsWith('video/')) return true;
  const target = `${post.storagePath ?? ''} ${post.postImageRes ?? ''}`.toLowerCase();
  return /\.(mp4|mov|webm|mkv|m4v)(\?|$)/.test(target) || target.includes('posts/videos/');
}

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

function mapPostRow(
  row: Record<string, unknown>,
  userReaction: PostReactionCode | null,
  reactionSummary: string,
  isSaved: boolean,
  isReposted: boolean
): PostItem {
  const idNum = Number(row.id ?? 0);
  const ts = resolveTimestampMs(row);
  const rawTimeAgo = cleanText(row.time_ago);
  const timeAgo =
    !rawTimeAgo || rawTimeAgo.toLowerCase() === 'just now'
      ? formatRelativeTime(ts)
      : rawTimeAgo;

  return {
    id: idNum,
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
    isLiked: userReaction !== null,
    userReaction,
    reactionSummary,
    isSaved,
    isReposted,
    repostsCount: Number(row.reposts_count ?? 0),
    commentsCount: Number(row.comments_count ?? 0),
    isPublic: row.is_public !== false,
    isReelPost: Boolean(row.is_reel_post),
    timeAgo,
    timestamp: ts,
    mimeType: cleanText(row.mime_type) || null,
    groupId: cleanText(row.group_id),
    audience: cleanText(row.audience, row.is_public === false ? 'FRIENDS' : 'PUBLIC'),
    bgStyle: cleanText(row.bg_style),
    isPinned: Boolean(row.is_pinned),
    isFeatured: Boolean(row.is_featured),
    commentsLocked: Boolean(row.comments_locked),
  };
}

export interface AuthorBadgeInfo {
  verified: boolean;
  badgeType: string;
}

async function hydratePosts(
  rows: Array<Record<string, unknown>>,
  currentUid?: string | null,
  currentHandle?: string | null
): Promise<{ posts: PostItem[]; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const visibleRows = rows.filter((row) => {
    const shadow = Boolean(row.is_shadowbanned);
    if (!shadow) return true;
    const author = cleanText(row.user_handle).toLowerCase();
    return Boolean(currentHandle && author === currentHandle.toLowerCase());
  });

  const postIds = visibleRows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
  const handles = Array.from(
    new Set(visibleRows.map((r) => cleanText(r.user_handle).toLowerCase()).filter(Boolean))
  );

  const [myLikesRes, savedRes, repostsRes, allLikesRes, usersRes] = await Promise.all([
    currentUid
      ? supabase.from('post_likes').select('post_id, reaction').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    currentUid
      ? supabase.from('saved_posts').select('post_id').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    currentUid
      ? supabase.from('post_reposts').select('post_id').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    postIds.length > 0
      ? supabase.from('post_likes').select('post_id, reaction').in('post_id', postIds)
      : Promise.resolve({ data: [], error: null }),
    handles.length > 0
      ? supabase
          .from('app_users')
          .select('handle, verification_badge, is_verified, badge_type')
          .in('handle', handles)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const myReactions = new Map<number, PostReactionCode>();
  if (Array.isArray(myLikesRes.data)) {
    for (const r of myLikesRes.data as Array<{ post_id: number; reaction?: string }>) {
      const pid = Number(r.post_id);
      if (pid) myReactions.set(pid, normalizeReactionCode(r.reaction) ?? 'LIKE');
    }
  }

  const savedIds = new Set<number>(
    (Array.isArray(savedRes.data) ? savedRes.data : []).map((r: { post_id: number }) =>
      Number(r.post_id)
    )
  );
  const repostedIds = new Set<number>(
    (Array.isArray(repostsRes.data) ? repostsRes.data : []).map((r: { post_id: number }) =>
      Number(r.post_id)
    )
  );

  const summaryCounts = new Map<number, Map<PostReactionCode, number>>();
  if (Array.isArray(allLikesRes.data)) {
    for (const r of allLikesRes.data as Array<{ post_id: number; reaction?: string }>) {
      const pid = Number(r.post_id);
      if (!pid) continue;
      const code = normalizeReactionCode(r.reaction) ?? 'LIKE';
      const inner = summaryCounts.get(pid) ?? new Map<PostReactionCode, number>();
      inner.set(code, (inner.get(code) ?? 0) + 1);
      summaryCounts.set(pid, inner);
    }
  }

  const badgesByHandle: Record<string, AuthorBadgeInfo> = {};
  if (Array.isArray(usersRes.data)) {
    for (const u of usersRes.data as Array<{
      handle?: string;
      verification_badge?: boolean;
      is_verified?: boolean;
      badge_type?: string;
    }>) {
      const h = (u.handle || '').toLowerCase();
      if (!h) continue;
      badgesByHandle[h] = {
        verified: Boolean(u.verification_badge || u.is_verified),
        badgeType: u.badge_type || 'BLUE',
      };
    }
  }

  const mapped = visibleRows
    .map((row) => {
      const pid = Number(row.id);
      const counts = summaryCounts.get(pid);
      const summary = counts
        ? Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([code]) => code)
            .join(',')
        : '';

      return mapPostRow(
        row,
        myReactions.get(pid) ?? null,
        summary,
        savedIds.has(pid),
        repostedIds.has(pid)
      );
    })
    .filter((p) => {
      const hasMedia = Boolean(resolveMediaUrl(p.storagePath || p.postImageRes));
      return Boolean(p.caption || p.actionText || hasMedia);
    });

  return { posts: mapped, badgesByHandle };
}

export async function fetchFeedPosts(params: {
  limit?: number;
  offset?: number;
  popularFirst?: boolean;
  currentUid?: string | null;
  currentHandle?: string | null;
}): Promise<{ posts: PostItem[]; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const limit = params.limit ?? 15;
  const offset = params.offset ?? 0;

  let query = supabase.from('posts').select('*');
  if (params.popularFirst) {
    query = query.order('likes_count', { ascending: false }).order('timestamp', { ascending: false });
  } else {
    query = query.order('timestamp', { ascending: false });
  }

  const { data, error } = await query.range(offset, offset + limit - 1);
  if (error) throw error;

  return hydratePosts(
    (data ?? []) as Array<Record<string, unknown>>,
    params.currentUid,
    params.currentHandle
  );
}

export async function fetchSinglePost(
  postId: string,
  currentUid?: string | null,
  currentHandle?: string | null
): Promise<{ post: PostItem | null; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const { data, error } = await supabase.from('posts').select('*').eq('id', postId).maybeSingle();
  if (error) throw error;
  if (!data) return { post: null, badgesByHandle: {} };
  const res = await hydratePosts([data as Record<string, unknown>], currentUid, currentHandle);
  return { post: res.posts[0] ?? null, badgesByHandle: res.badgesByHandle };
}

export async function togglePostReaction(
  postId: number,
  userId: string,
  shouldLike: boolean,
  reaction: PostReactionCode | null
): Promise<void> {
  const normalized = reaction ?? 'LIKE';

  const { error: rpc4Err } = await supabase.rpc('toggle_post_like', {
    p_post_id: postId,
    p_user_id: userId,
    p_should_like: shouldLike,
    p_reaction: normalized,
  });
  if (!rpc4Err) return;

  const { error: rpc3Err } = await supabase.rpc('toggle_post_like', {
    p_post_id: postId,
    p_user_id: userId,
    p_should_like: shouldLike,
  });
  if (!rpc3Err) {
    if (shouldLike) {
      await supabase
        .from('post_likes')
        .update({ reaction: normalized })
        .eq('post_id', postId)
        .eq('user_id', userId);
    }
    return;
  }

  if (shouldLike) {
    const { error } = await supabase
      .from('post_likes')
      .upsert({ post_id: postId, user_id: userId, reaction: normalized });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function togglePostSave(
  postId: number,
  userId: string,
  shouldSave: boolean
): Promise<void> {
  const { error: rpcErr } = await supabase.rpc('toggle_post_save', {
    p_post_id: postId,
    p_user_id: userId,
    p_should_save: shouldSave,
  });
  if (!rpcErr) return;

  if (shouldSave) {
    const { error } = await supabase
      .from('saved_posts')
      .upsert({ post_id: postId, user_id: userId });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('saved_posts')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function togglePostRepost(
  postId: number,
  userId: string,
  shouldRepost: boolean
): Promise<void> {
  const { error: rpcErr } = await supabase.rpc('toggle_post_repost', {
    p_post_id: postId,
    p_user_id: userId,
    p_should_repost: shouldRepost,
  });
  if (!rpcErr) return;

  if (shouldRepost) {
    const { error } = await supabase
      .from('post_reposts')
      .upsert({ post_id: postId, user_id: userId });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('post_reposts')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function createPost(params: {
  username: string;
  userHandle: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  caption: string;
  audience: 'PUBLIC' | 'FRIENDS';
  bgStyle?: string;
  file?: File | null;
  accessToken: string;
  onProgress?: (percent: number) => void;
}): Promise<PostItem> {
  const mod = await checkTextModeration(params.caption);
  if (mod.action === 'BLOCK') {
    throw new Error(mod.message || 'Post blocked by community moderation rules.');
  }

  let storagePath = '';
  let mimeType = '';
  let fileSize = 0;

  if (params.file) {
    const isVid = params.file.type.startsWith('video/');
    const uploaded = await uploadMediaToR2(
      params.file,
      isVid ? 'post_video' : 'post',
      params.accessToken,
      { onProgress: params.onProgress }
    );
    storagePath = uploaded.key || uploaded.path;
    mimeType = params.file.type;
    fileSize = params.file.size;
  }

  if (!params.caption.trim() && !storagePath) {
    throw new Error('Please write something or attach a photo/video.');
  }

  const nowMs = Date.now();
  const { data: authData } = await supabase.auth.getUser();
  const resolvedUid = authData.user?.id || null;

  const payload: Record<string, unknown> = {
    ...(resolvedUid ? { user_uid: resolvedUid } : {}),
    username: params.username,
    user_handle: params.userHandle,
    user_avatar_type: params.userAvatarType || 'default',
    user_avatar_path: params.userAvatarPath || null,
    action_text: storagePath ? (mimeType.startsWith('video/') ? 'shared a video' : 'shared a photo') : '',
    post_image_res: storagePath,
    storage_path: storagePath || null,
    caption: params.caption.trim(),
    likes_count: 0,
    is_public: params.audience === 'PUBLIC',
    is_reel_post: false,
    timestamp: nowMs,
    storage_provider: 'cloudflare_r2',
    mime_type: mimeType || null,
    file_size: fileSize,
    audience: params.audience,
    ...(params.bgStyle ? { bg_style: params.bgStyle } : {}),
  };

  let { data, error } = await supabase.from('posts').insert(payload).select('*').single();

  if (error && (error.message.includes('audience') || error.message.includes('bg_style'))) {
    const fallbackPayload = { ...payload };
    delete fallbackPayload.audience;
    delete fallbackPayload.bg_style;
    const retry = await supabase.from('posts').insert(fallbackPayload).select('*').single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(error?.message || 'Failed to publish post.');
  }

  return mapPostRow(data as Record<string, unknown>, null, '', false, false);
}

export async function updatePostCaption(postId: string, caption: string): Promise<void> {
  const mod = await checkTextModeration(caption);
  if (mod.action === 'BLOCK') {
    throw new Error(mod.message || 'Caption blocked by moderation rules.');
  }
  const { error } = await supabase
    .from('posts')
    .update({ caption: caption.trim() })
    .eq('id', postId);
  if (error) throw error;
}

export async function deletePost(
  postId: string,
  storagePath: string | null | undefined,
  accessToken: string | undefined
): Promise<boolean> {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;

  let clearedProfileMedia = false;
  if (storagePath) {
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData.user?.id;
    if (uid) {
      const { data: userRow } = await supabase
        .from('app_users')
        .select('avatar_path, avatar_type, cover_path, cover_type')
        .eq('uid', uid)
        .maybeSingle();

      if (userRow) {
        const row = userRow as Record<string, string | null>;
        const resetPatch: Record<string, unknown> = {};
        if (row.avatar_path === storagePath || row.avatar_type === storagePath) {
          resetPatch.avatar_type = 'default';
          resetPatch.avatar_path = '';
        }
        if (row.cover_path === storagePath || row.cover_type === storagePath) {
          resetPatch.cover_type = 'default';
          resetPatch.cover_path = '';
        }
        if (Object.keys(resetPatch).length > 0) {
          await supabase.from('app_users').update(resetPatch).eq('uid', uid);
          clearedProfileMedia = true;
        }
      }
    }
  }

  if (storagePath && accessToken) {
    await deleteMediaFromR2(storagePath, accessToken).catch(() => undefined);
  }
  return clearedProfileMedia;
}

export async function fetchComments(postId: string): Promise<CommentItem[]> {
  const { data, error } = await supabase
    .from('comments')
    .select('*')
    .eq('post_id', postId)
    .order('timestamp', { ascending: true });

  if (error) throw error;

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const ts = resolveTimestampMs(row);
    const rawAgo = cleanText(row.time_ago);
    return {
      id: Number(row.id ?? 0),
      remoteId: String(row.id ?? ''),
      postId: Number(postId) || 0,
      parentId: Number(row.parent_id ?? 0),
      username: cleanText(row.username, 'User'),
      userAvatarType: cleanText(row.user_avatar_type, 'default'),
      userAvatarPath: cleanText(row.user_avatar_path) || null,
      text: cleanText(row.text),
      likesCount: Number(row.likes_count ?? 0),
      timeAgo: !rawAgo || rawAgo.toLowerCase() === 'just now' ? formatRelativeTime(ts) : rawAgo,
      timestamp: ts,
    };
  });
}

export async function addComment(params: {
  postId: string;
  userId: string;
  username: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  text: string;
}): Promise<CommentItem> {
  const mod = await checkTextModeration(params.text);
  if (mod.action === 'BLOCK') {
    throw new Error(mod.message || 'Comment blocked by moderation rules.');
  }

  const nowMs = Date.now();
  const numericId = Number(params.postId);
  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: Number.isFinite(numericId) ? numericId : params.postId,
      user_id: params.userId,
      username: params.username,
      user_avatar_type: params.userAvatarType || 'default',
      user_avatar_path: params.userAvatarPath || null,
      text: params.text.trim(),
      timestamp: nowMs,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to add comment.');
  }

  const row = data as Record<string, unknown>;
  return {
    id: Number(row.id ?? 0),
    remoteId: String(row.id ?? ''),
    postId: Number(params.postId) || 0,
    parentId: Number(row.parent_id ?? 0),
    username: cleanText(row.username, params.username),
    userAvatarType: cleanText(row.user_avatar_type, params.userAvatarType),
    userAvatarPath: cleanText(row.user_avatar_path) || null,
    text: cleanText(row.text),
    likesCount: 0,
    timeAgo: 'Just now',
    timestamp: nowMs,
  };
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) throw error;
}

export async function reportContent(params: {
  contentType: 'POST' | 'USER' | 'COMMENT' | 'REEL';
  contentId: string;
  reporterHandle: string;
  targetHandle: string;
  reason: string;
}): Promise<void> {
  const { error } = await supabase.from('reported_content').insert({
    content_type: params.contentType,
    content_id: params.contentId,
    reporter_handle: params.reporterHandle,
    target_handle: params.targetHandle,
    reason: params.reason.trim(),
    status: 'PENDING',
  });
  if (error) throw error;
}

export async function fetchStories(): Promise<StoryItem[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(60);

  if (error) throw error;
  const now = Date.now();

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((row) => {
      const expiresAt = cleanText(row.expires_at) || null;
      return {
        remoteId: String(row.id ?? ''),
        username: cleanText(row.username) || cleanText(row.user_handle) || 'User',
        userAvatarType: cleanText(row.user_avatar_type, 'default'),
        userAvatarPath: cleanText(row.user_avatar_path) || null,
        imageRes: cleanText(row.image_res) || cleanText(row.media_url),
        storagePath: cleanText(row.storage_path) || cleanText(row.media_url) || null,
        caption: cleanText(row.caption),
        timestamp: resolveTimestampMs(row),
        expiresAt,
        mediaType: cleanText(row.media_type, 'image'),
        mimeType: cleanText(row.mime_type) || null,
        visibility: cleanText(row.visibility, 'public'),
        isArchived: Boolean(row.is_archived),
      };
    })
    .filter((s) => {
      if (s.isArchived) return false;
      if (s.expiresAt) {
        const expMs = Date.parse(s.expiresAt);
        if (!Number.isNaN(expMs) && expMs < now) return false;
      }
      return Boolean(s.caption || resolveMediaUrl(s.storagePath || s.imageRes));
    });
}

export async function createStory(params: {
  uid: string;
  username: string;
  userAvatarType: string;
  userAvatarPath?: string | null;
  caption: string;
  file?: File | null;
  accessToken: string;
  onProgress?: (percent: number) => void;
}): Promise<StoryItem> {
  const mod = await checkTextModeration(params.caption);
  if (mod.action === 'BLOCK') {
    throw new Error(mod.message || 'Story blocked by moderation rules.');
  }

  let storagePath = '';
  let mimeType = '';
  let fileSize = 0;

  if (params.file) {
    const uploaded = await uploadMediaToR2(params.file, 'story', params.accessToken, {
      onProgress: params.onProgress,
    });
    storagePath = uploaded.key || uploaded.path;
    mimeType = params.file.type;
    fileSize = params.file.size;
  }

  if (!storagePath && !params.caption.trim()) {
    throw new Error('Select a photo/video or write a story caption.');
  }

  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
  const mediaType = mimeType.startsWith('video/') ? 'video' : storagePath ? 'image' : 'text';

  const { data, error } = await supabase
    .from('stories')
    .insert({
      username: params.username,
      user_handle: params.username,
      user_avatar_type: params.userAvatarType || 'default',
      user_avatar_path: params.userAvatarPath || null,
      image_res: storagePath || 'default',
      storage_path: storagePath || null,
      media_url: storagePath || 'default',
      expires_at: expiresAt,
      caption: params.caption.trim(),
      storage_provider: 'cloudflare_r2',
      mime_type: mimeType,
      file_size: fileSize,
      media_type: mediaType,
      timestamp: nowMs,
      user_id: params.uid,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to publish story.');
  }

  const row = data as Record<string, unknown>;
  return {
    remoteId: String(row.id ?? ''),
    username: params.username,
    userAvatarType: params.userAvatarType,
    userAvatarPath: params.userAvatarPath,
    imageRes: storagePath || 'default',
    storagePath: storagePath || null,
    caption: params.caption.trim(),
    timestamp: nowMs,
    expiresAt,
    mediaType,
    mimeType: mimeType || null,
    visibility: 'public',
    isArchived: false,
  };
}

export async function deleteStory(
  storyId: string,
  storagePath: string | null | undefined,
  accessToken: string | undefined
): Promise<void> {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  if (error) throw error;
  if (storagePath && accessToken) {
    await deleteMediaFromR2(storagePath, accessToken).catch(() => undefined);
  }
}

export async function searchExplore(params: {
  query: string;
  currentUid?: string | null;
  currentHandle?: string | null;
}): Promise<{
  users: AppUser[];
  posts: PostItem[];
  pagesAndGroups: PageGroupSummary[];
  badgesByHandle: Record<string, AuthorBadgeInfo>;
}> {
  const q = params.query.trim();

  const usersQuery = supabase
    .from('app_users')
    .select('uid, name, handle, avatar_type, verification_badge, is_verified, badge_type, bio')
    .eq('is_banned', false)
    .limit(12);

  const postsQuery = supabase
    .from('posts')
    .select('*')
    .order('likes_count', { ascending: false })
    .order('timestamp', { ascending: false })
    .limit(20);

  const pgQuery = supabase
    .from('pages_groups')
    .select('id, name, handle, type, category, avatar_url, is_verified, badge_type, followers_count, members_count, is_suspended')
    .or('is_suspended.is.null,is_suspended.eq.false')
    .limit(12);

  if (q) {
    usersQuery.or(`name.ilike.%${q}%,handle.ilike.%${q}%`);
    postsQuery.or(`caption.ilike.%${q}%,username.ilike.%${q}%,user_handle.ilike.%${q}%`);
    pgQuery.or(`name.ilike.%${q}%,category.ilike.%${q}%`);
  }

  const [uRes, pRes, pgRes] = await Promise.all([usersQuery, postsQuery, pgQuery]);

  const hydrated = await hydratePosts(
    (pRes.data ?? []) as Array<Record<string, unknown>>,
    params.currentUid,
    params.currentHandle
  );

  return {
    users: (uRes.data ?? []) as AppUser[],
    posts: hydrated.posts,
    pagesAndGroups: (pgRes.data ?? []) as PageGroupSummary[],
    badgesByHandle: hydrated.badgesByHandle,
  };
}

export async function togglePostPin(postId: string, pinned: boolean): Promise<void> {
  const { error } = await supabase.from('posts').update({ is_pinned: pinned }).eq('id', postId);
  if (error) throw error;
}

export async function toggleGroupPostPin(postId: string, pinned: boolean): Promise<void> {
  const { error } = await supabase
    .from('posts')
    .update({ is_pinned_in_group: pinned })
    .eq('id', postId);
  if (error) throw error;
}

export async function togglePostCommentsLock(postId: string, locked: boolean): Promise<void> {
  const { error } = await supabase
    .from('posts')
    .update({ comments_locked: locked })
    .eq('id', postId);
  if (error) throw error;
}

export async function submitPostBoost(params: {
  userHandle: string;
  postId: string;
  budgetCoins: number;
  targetReach: number;
}): Promise<void> {
  const numericPostId = Number(params.postId);
  const { error } = await supabase.from('boosted_posts').insert({
    user_handle: params.userHandle,
    post_id: Number.isFinite(numericPostId) ? numericPostId : params.postId,
    budget_coins: params.budgetCoins,
    target_reach: params.targetReach,
    status: 'PENDING',
  });
  if (error) throw error;
}

export interface StoryViewerItem {
  id: string;
  viewerHandle: string;
  viewerName: string;
  viewerAvatarType: string;
  viewerAvatarPath: string | null;
  createdAt: string;
}

export interface StoryReactionItem {
  id: string;
  username: string;
  emoji: string;
  userAvatarType: string;
  userAvatarPath: string | null;
  createdAt: string;
}

export async function recordStoryView(params: {
  storyId: string;
  viewerUid?: string;
  viewerHandle: string;
  viewerName: string;
  viewerAvatarType?: string;
  viewerAvatarPath?: string | null;
}): Promise<void> {
  if (!params.storyId || !params.viewerHandle) return;
  const numericId = Number(params.storyId);
  const sid = Number.isFinite(numericId) ? numericId : params.storyId;

  const { data: existing } = await supabase
    .from('story_views')
    .select('id')
    .eq('story_id', sid)
    .eq('viewer_handle', params.viewerHandle)
    .limit(1);

  if (Array.isArray(existing) && existing.length > 0) return;

  await supabase
    .from('story_views')
    .insert({
      story_id: sid,
      viewer_handle: params.viewerHandle,
      viewer_name: params.viewerName || params.viewerHandle,
      viewer_avatar_type: params.viewerAvatarType || 'default',
      viewer_avatar_path: params.viewerAvatarPath || null,
      ...(params.viewerUid ? { viewer_uid: params.viewerUid } : {}),
    })
    .then(() => undefined, () => undefined);
}

export async function fetchStoryEngagement(storyId: string): Promise<{
  viewers: StoryViewerItem[];
  reactions: StoryReactionItem[];
}> {
  const numericId = Number(storyId);
  const sid = Number.isFinite(numericId) ? numericId : storyId;

  const [vRes, rRes] = await Promise.all([
    supabase
      .from('story_views')
      .select('*')
      .eq('story_id', sid)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('story_reactions')
      .select('*')
      .eq('story_id', sid)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const viewers: StoryViewerItem[] = ((vRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    viewerHandle: cleanText(row.viewer_handle, 'user'),
    viewerName: cleanText(row.viewer_name, cleanText(row.viewer_handle, 'User')),
    viewerAvatarType: cleanText(row.viewer_avatar_type, 'default'),
    viewerAvatarPath: cleanText(row.viewer_avatar_path) || null,
    createdAt: cleanText(row.created_at),
  }));

  const reactions: StoryReactionItem[] = ((rRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    username: cleanText(row.username, 'user'),
    emoji: cleanText(row.emoji, '❤️'),
    userAvatarType: cleanText(row.user_avatar_type, 'default'),
    userAvatarPath: cleanText(row.user_avatar_path) || null,
    createdAt: cleanText(row.created_at),
  }));

  return { viewers, reactions };
}

export async function reactToStory(params: {
  storyId: string;
  userId: string;
  username: string;
  userAvatarType?: string;
  userAvatarPath?: string | null;
  emoji: string;
}): Promise<void> {
  const numericId = Number(params.storyId);
  const sid = Number.isFinite(numericId) ? numericId : params.storyId;

  await supabase
    .from('story_reactions')
    .delete()
    .eq('story_id', sid)
    .eq('user_id', params.userId);

  const { error } = await supabase.from('story_reactions').insert({
    story_id: sid,
    user_id: params.userId,
    username: params.username,
    user_avatar_type: params.userAvatarType || 'default',
    user_avatar_path: params.userAvatarPath || null,
    emoji: params.emoji,
  });
  if (error) throw error;
}

