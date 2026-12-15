import { supabase } from './supabase';
import { deleteMediaFromR2, resolveMediaUrl, uploadMediaToR2 } from './mediaUrl';
import { checkTextModeration } from './badWords';
import {
  formatRelativeTime,
  normalizeReactionCode,
  POST_REACTIONS,
  resolveTimestampMs,
  type AuthorBadgeInfo,
} from './feedService';
import type { CommentItem, PostReactionCode, ReelItem } from '../types/avsocial';

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

function mediaKeysForDedupe(values: Array<string | null | undefined>): string[] {
  return values
    .map((v) => (v ?? '').trim())
    .filter(Boolean)
    .map((v) => v.split('?')[0].replace(/\/+$/, ''));
}

function mapReelRow(
  row: Record<string, unknown>,
  userReaction: PostReactionCode | null,
  reactionSummary: string,
  isSaved: boolean,
  isReposted: boolean
): ReelItem {
  return {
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
    isLiked: userReaction !== null,
    userReaction,
    reactionSummary,
    isSaved,
    isReposted,
    isPublic: row.is_public !== false,
    isFeatured: Boolean(row.is_featured),
    isAudioMuted: Boolean(row.is_audio_muted),
    commentsLocked: Boolean(row.comments_locked),
    timestamp: resolveTimestampMs(row),
    mimeType: cleanText(row.mime_type) || null,
  };
}

async function hydrateReels(
  rows: Array<Record<string, unknown>>,
  currentUid?: string | null,
  currentHandle?: string | null
): Promise<{ reels: ReelItem[]; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const visibleRows = rows.filter((row) => {
    const shadow = Boolean(row.is_shadowbanned);
    if (!shadow) return true;
    const author = cleanText(row.handle).toLowerCase();
    return Boolean(currentHandle && author === currentHandle.toLowerCase());
  });

  const reelIds = visibleRows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0);
  const handles = Array.from(
    new Set(visibleRows.map((r) => cleanText(r.handle).toLowerCase()).filter(Boolean))
  );

  const [myLikesRes, savedRes, repostsRes, allLikesRes, usersRes] = await Promise.all([
    currentUid
      ? supabase.from('reel_likes').select('reel_id, reaction').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    currentUid
      ? supabase.from('saved_reels').select('reel_id').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    currentUid
      ? supabase.from('reel_reposts').select('reel_id').eq('user_id', currentUid)
      : Promise.resolve({ data: [], error: null }),
    reelIds.length > 0
      ? supabase.from('reel_likes').select('reel_id, reaction').in('reel_id', reelIds)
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
    for (const r of myLikesRes.data as Array<{ reel_id: number; reaction?: string }>) {
      const rid = Number(r.reel_id);
      if (rid) myReactions.set(rid, normalizeReactionCode(r.reaction) ?? 'LIKE');
    }
  }

  const savedIds = new Set<number>(
    (Array.isArray(savedRes.data) ? savedRes.data : []).map((r: { reel_id: number }) =>
      Number(r.reel_id)
    )
  );
  const repostedIds = new Set<number>(
    (Array.isArray(repostsRes.data) ? repostsRes.data : []).map((r: { reel_id: number }) =>
      Number(r.reel_id)
    )
  );

  const summaryCounts = new Map<number, Map<PostReactionCode, number>>();
  if (Array.isArray(allLikesRes.data)) {
    for (const r of allLikesRes.data as Array<{ reel_id: number; reaction?: string }>) {
      const rid = Number(r.reel_id);
      if (!rid) continue;
      const code = normalizeReactionCode(r.reaction) ?? 'LIKE';
      const inner = summaryCounts.get(rid) ?? new Map<PostReactionCode, number>();
      inner.set(code, (inner.get(code) ?? 0) + 1);
      summaryCounts.set(rid, inner);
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
      const rid = Number(row.id);
      const counts = summaryCounts.get(rid);
      const summary = counts
        ? Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([code]) => code)
            .join(',')
        : '';

      return mapReelRow(
        row,
        myReactions.get(rid) ?? null,
        summary,
        savedIds.has(rid),
        repostedIds.has(rid)
      );
    })
    .filter((reel) => Boolean(resolveMediaUrl(reel.storagePath || reel.videoUrl || reel.imageRes)));

  return { reels: mapped, badgesByHandle };
}

export async function fetchReelsFeed(params: {
  currentUid?: string | null;
  currentHandle?: string | null;
  limit?: number;
  offset?: number;
}): Promise<{ reels: ReelItem[]; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const [reelsRes, videoPostsRes] = await Promise.all([
    supabase
      .from('reels')
      .select('*')
      .order('is_featured', { ascending: false })
      .order('timestamp', { ascending: false })
      .range(offset, offset + limit - 1),
    offset === 0
      ? supabase
          .from('posts')
          .select('*')
          .or('is_reel_post.eq.true,mime_type.ilike.video%')
          .order('timestamp', { ascending: false })
          .limit(15)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (reelsRes.error) throw reelsRes.error;

  const hydrated = await hydrateReels(
    (reelsRes.data ?? []) as Array<Record<string, unknown>>,
    params.currentUid,
    params.currentHandle
  );

  // Deduplicate video posts against existing reels (matching ReelFeedDeduplicator.kt)
  const existingKeys = new Set(
    hydrated.reels.flatMap((r) =>
      mediaKeysForDedupe([r.videoUrl, r.storagePath, r.imageRes, r.thumbnailPath])
    )
  );

  const fallbackReels: ReelItem[] = ((videoPostsRes.data ?? []) as Array<Record<string, unknown>>)
    .filter((p) => {
      const keys = mediaKeysForDedupe([
        cleanText(p.post_image_res),
        cleanText(p.storage_path),
        cleanText(p.thumbnail_path),
      ]);
      return keys.length > 0 && !keys.some((k) => existingKeys.has(k));
    })
    .filter((p) =>
      Boolean(resolveMediaUrl(cleanText(p.storage_path) || cleanText(p.post_image_res)))
    )
    .map((p) => ({
      id: Number(p.id ?? 0),
      remoteId: String(p.id ?? ''),
      author: cleanText(p.username, 'Creator'),
      handle: cleanText(p.user_handle),
      avatarType: cleanText(p.user_avatar_type, 'default'),
      userAvatarPath: cleanText(p.user_avatar_path) || null,
      caption: cleanText(p.caption),
      music: 'Original Audio',
      audioUrl: '',
      imageRes: cleanText(p.post_image_res),
      videoUrl: cleanText(p.storage_path) || cleanText(p.post_image_res),
      storagePath: cleanText(p.storage_path) || null,
      thumbnailPath: cleanText(p.thumbnail_path) || null,
      effectName: null,
      likesCount: Number(p.likes_count ?? 0),
      commentsCount: Number(p.comments_count ?? 0),
      sharesCount: Number(p.reposts_count ?? 0),
      durationSecs: 0,
      isLiked: false,
      userReaction: null,
      reactionSummary: '',
      isSaved: false,
      isReposted: false,
      isPublic: p.is_public !== false,
      isFeatured: Boolean(p.is_featured),
      isAudioMuted: false,
      commentsLocked: Boolean(p.comments_locked),
      timestamp: resolveTimestampMs(p),
      mimeType: cleanText(p.mime_type) || 'video/mp4',
      isVideoPostFallback: true,
    }));

  return {
    reels: [...hydrated.reels, ...fallbackReels],
    badgesByHandle: hydrated.badgesByHandle,
  };
}

export async function fetchSingleReel(
  reelId: string,
  currentUid?: string | null,
  currentHandle?: string | null
): Promise<{ reel: ReelItem | null; badgesByHandle: Record<string, AuthorBadgeInfo> }> {
  const { data, error } = await supabase.from('reels').select('*').eq('id', reelId).maybeSingle();
  if (error) throw error;
  if (!data) return { reel: null, badgesByHandle: {} };
  const res = await hydrateReels([data as Record<string, unknown>], currentUid, currentHandle);
  return { reel: res.reels[0] ?? null, badgesByHandle: res.badgesByHandle };
}

export async function toggleReelReaction(
  reelId: number,
  userId: string,
  shouldLike: boolean,
  reaction: PostReactionCode | null
): Promise<void> {
  const normalized = reaction ?? 'LIKE';

  const { error: rpc4Err } = await supabase.rpc('toggle_reel_like', {
    p_reel_id: reelId,
    p_user_id: userId,
    p_should_like: shouldLike,
    p_reaction: normalized,
  });
  if (!rpc4Err) return;

  const { error: rpc3Err } = await supabase.rpc('toggle_reel_like', {
    p_reel_id: reelId,
    p_user_id: userId,
    p_should_like: shouldLike,
  });
  if (!rpc3Err) {
    if (shouldLike) {
      await supabase
        .from('reel_likes')
        .update({ reaction: normalized })
        .eq('reel_id', reelId)
        .eq('user_id', userId);
    }
    return;
  }

  if (shouldLike) {
    const { error } = await supabase
      .from('reel_likes')
      .upsert({ reel_id: reelId, user_id: userId, reaction: normalized });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('reel_likes')
      .delete()
      .eq('reel_id', reelId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function toggleReelSave(
  reelId: number,
  userId: string,
  shouldSave: boolean
): Promise<void> {
  const { error: rpcErr } = await supabase.rpc('toggle_reel_save', {
    p_reel_id: reelId,
    p_user_id: userId,
    p_should_save: shouldSave,
  });
  if (!rpcErr) return;

  if (shouldSave) {
    const { error } = await supabase
      .from('saved_reels')
      .upsert({ reel_id: reelId, user_id: userId });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('saved_reels')
      .delete()
      .eq('reel_id', reelId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function toggleReelRepost(
  reelId: number,
  userId: string,
  shouldRepost: boolean
): Promise<void> {
  const { error: rpcErr } = await supabase.rpc('toggle_reel_repost', {
    p_reel_id: reelId,
    p_user_id: userId,
    p_should_repost: shouldRepost,
  });
  if (!rpcErr) return;

  if (shouldRepost) {
    const { error } = await supabase
      .from('reel_reposts')
      .upsert({ reel_id: reelId, user_id: userId });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('reel_reposts')
      .delete()
      .eq('reel_id', reelId)
      .eq('user_id', userId);
    if (error) throw error;
  }
}

export async function fetchReelComments(reelId: string): Promise<CommentItem[]> {
  let { data, error } = await supabase
    .from('comments')
    .select('*')
    .eq('reel_id', reelId)
    .order('timestamp', { ascending: true });

  if (error) {
    const fallback = await supabase
      .from('comments')
      .select('*')
      .eq('post_id', reelId)
      .order('timestamp', { ascending: true });
    data = fallback.data;
    error = fallback.error;
  }
  if (error) throw error;

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const ts = resolveTimestampMs(row);
    const rawAgo = cleanText(row.time_ago);
    return {
      id: Number(row.id ?? 0),
      remoteId: String(row.id ?? ''),
      postId: Number(reelId) || 0,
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

export async function addReelComment(params: {
  reelId: string;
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
  const numericId = Number(params.reelId);
  const keyVal = Number.isFinite(numericId) ? numericId : params.reelId;

  let { data, error } = await supabase
    .from('comments')
    .insert({
      reel_id: keyVal,
      user_id: params.userId,
      username: params.username,
      user_avatar_type: params.userAvatarType || 'default',
      user_avatar_path: params.userAvatarPath || null,
      text: params.text.trim(),
      timestamp: nowMs,
    })
    .select('*')
    .single();

  if (error) {
    const fallback = await supabase
      .from('comments')
      .insert({
        post_id: keyVal,
        user_id: params.userId,
        username: params.username,
        user_avatar_type: params.userAvatarType || 'default',
        user_avatar_path: params.userAvatarPath || null,
        text: params.text.trim(),
        timestamp: nowMs,
      })
      .select('*')
      .single();
    data = fallback.data;
    error = fallback.error;
  }

  if (error || !data) throw new Error(error?.message || 'Failed to add comment.');
  const row = data as Record<string, unknown>;
  return {
    id: Number(row.id ?? 0),
    remoteId: String(row.id ?? ''),
    postId: Number(params.reelId) || 0,
    parentId: 0,
    username: cleanText(row.username, params.username),
    userAvatarType: cleanText(row.user_avatar_type, params.userAvatarType),
    userAvatarPath: cleanText(row.user_avatar_path) || null,
    text: cleanText(row.text),
    likesCount: 0,
    timeAgo: 'Just now',
    timestamp: nowMs,
  };
}

export async function createReel(params: {
  author: string;
  handle: string;
  avatarType: string;
  userAvatarPath?: string | null;
  caption: string;
  music?: string;
  audioUrl?: string;
  effectName?: string | null;
  audience: 'PUBLIC' | 'FRIENDS';
  file: File;
  accessToken: string;
  onProgress?: (percent: number) => void;
}): Promise<ReelItem> {
  const mod = await checkTextModeration(params.caption);
  if (mod.action === 'BLOCK') {
    throw new Error(mod.message || 'Reel caption blocked by moderation rules.');
  }

  const uploaded = await uploadMediaToR2(params.file, 'reel', params.accessToken, {
    onProgress: params.onProgress,
  });
  const storagePath = uploaded.key || uploaded.path;
  const nowMs = Date.now();

  const { data, error } = await supabase
    .from('reels')
    .insert({
      author: params.author,
      handle: params.handle,
      avatar_type: params.avatarType || 'default',
      user_avatar_path: params.userAvatarPath || null,
      caption: params.caption.trim(),
      music: params.music?.trim() || 'Original Audio',
      ...(params.audioUrl ? { audio_url: params.audioUrl } : {}),
      ...(params.effectName ? { effect_name: params.effectName } : {}),
      video_url: storagePath,
      image_res: storagePath,
      storage_path: storagePath,
      is_public: params.audience === 'PUBLIC',
      audience: params.audience,
      timestamp: nowMs,
      storage_provider: 'cloudflare_r2',
      mime_type: params.file.type || 'video/mp4',
      file_size: params.file.size,
      shares_count: 0,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to publish reel.');
  }

  // Also share a companion post to the main Feed & Profile (matching Android)
  const { data: authData } = await supabase.auth.getUser();
  const resolvedUid = authData.user?.id || null;
  const feedCaption = params.caption.trim()
    ? `${params.caption.trim()}\n\n🎬 #AvSocial #reels`
    : 'Check out my new Reel! 🎬 #AvSocial #reels';
  await supabase
    .from('posts')
    .insert({
      ...(resolvedUid ? { user_uid: resolvedUid } : {}),
      username: params.author,
      user_handle: params.handle,
      user_avatar_type: params.avatarType || 'default',
      user_avatar_path: params.userAvatarPath || null,
      action_text: `${params.handle} shared a new reel`,
      post_image_res: storagePath,
      storage_path: storagePath,
      caption: feedCaption,
      likes_count: 0,
      is_public: params.audience === 'PUBLIC',
      is_reel_post: true,
      timestamp: nowMs,
      storage_provider: 'cloudflare_r2',
      mime_type: params.file.type || 'video/mp4',
      file_size: params.file.size,
      audience: params.audience,
    })
    .then(() => undefined, () => undefined);

  return mapReelRow(data as Record<string, unknown>, null, '', false, false);
}

export interface AudioTrackItem {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  durationSeconds: number;
}

export async function fetchAudioLibrary(): Promise<AudioTrackItem[]> {
  const { data, error } = await supabase
    .from('audio_library')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return [];
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    title: cleanText(row.title, 'Untitled Track'),
    artist: cleanText(row.artist, 'AvSocial Audio'),
    audioUrl: cleanText(row.audio_url),
    durationSeconds: Number(row.duration_seconds ?? row.duration_secs ?? 0),
  }));
}

export async function deleteReel(
  reelId: string,
  storagePath: string | null | undefined,
  accessToken: string | undefined
): Promise<void> {
  const { error } = await supabase.from('reels').delete().eq('id', reelId);
  if (error) throw error;
  if (storagePath && accessToken) {
    await deleteMediaFromR2(storagePath, accessToken).catch(() => undefined);
  }
}

export { POST_REACTIONS };
