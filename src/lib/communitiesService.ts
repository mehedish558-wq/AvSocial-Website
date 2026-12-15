import { supabase } from './supabase';
import { uploadMediaToR2 } from './mediaUrl';
import { checkTextModeration } from './badWords';
import { formatRelativeTime, normalizeReactionCode, resolveTimestampMs } from './feedService';
import type {
  GroupJoinRequestItem,
  GroupMemberItem,
  PageGroupSummary,
  PostItem,
  PostReactionCode,
  ReelItem,
} from '../types/avsocial';

export const MAX_PAGES_PER_ACCOUNT = 5;
export const MAX_GROUPS_PER_ACCOUNT = 5;

function cleanHandle(raw?: string | null): string {
  return (raw ?? '').trim().replace(/^@+/, '').toLowerCase();
}

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

export function isOwnerOfCommunity(
  item: PageGroupSummary,
  userHandle?: string | null,
  userUid?: string | null
): boolean {
  const uid = (userUid ?? '').trim().toLowerCase();
  if (uid && item.creator_uid && item.creator_uid.trim().toLowerCase() === uid) {
    return true;
  }
  const me = cleanHandle(userHandle);
  if (!me) return false;
  return cleanHandle(item.owner_handle) === me || cleanHandle(item.admin_handle) === me;
}

export async function fetchPagesOrGroups(type: 'PAGE' | 'GROUP'): Promise<PageGroupSummary[]> {
  const { data, error } = await supabase
    .from('pages_groups')
    .select('*')
    .eq('type', type)
    .order('created_at', { ascending: false })
    .limit(150);

  if (error) throw error;
  return (data ?? []) as PageGroupSummary[];
}

export async function fetchSinglePageOrGroup(id: string): Promise<PageGroupSummary | null> {
  const { data, error } = await supabase
    .from('pages_groups')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as PageGroupSummary | null) ?? null;
}

export async function fetchMyJoinedIds(userHandle: string): Promise<Set<string>> {
  const clean = cleanHandle(userHandle);
  if (!clean) return new Set();
  const { data, error } = await supabase
    .from('page_group_members')
    .select('page_group_id')
    .ilike('user_handle', clean);
  if (error || !Array.isArray(data)) return new Set();
  return new Set(
    (data as Array<{ page_group_id?: string }>)
      .map((r) => String(r.page_group_id ?? ''))
      .filter(Boolean)
  );
}

export async function createPageOrGroup(params: {
  type: 'PAGE' | 'GROUP';
  name: string;
  handle?: string;
  category: string;
  privacy: 'PUBLIC' | 'PRIVATE';
  description: string;
  location?: string;
  website?: string;
  ownerHandle: string;
  creatorUid: string;
  avatarFile?: File | null;
  coverFile?: File | null;
  accessToken?: string;
}): Promise<PageGroupSummary> {
  const cleanOwner = cleanHandle(params.ownerHandle);
  const { count } = await supabase
    .from('pages_groups')
    .select('id', { count: 'exact', head: true })
    .eq('type', params.type)
    .ilike('owner_handle', cleanOwner);

  const maxAllowed = params.type === 'GROUP' ? MAX_GROUPS_PER_ACCOUNT : MAX_PAGES_PER_ACCOUNT;
  if ((count ?? 0) >= maxAllowed) {
    throw new Error(
      `Limit reached: 1 account can create at most ${maxAllowed} ${params.type === 'GROUP' ? 'Groups' : 'Pages'}.`
    );
  }

  const slug =
    params.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 16) || 'av';
  const rand = String(Date.now()).slice(-4);
  const resolvedHandle =
    cleanHandle(params.handle)
      .replace(/[^a-z0-9._]/g, '_')
      .slice(0, 30) || `${params.type === 'GROUP' ? 'grp' : 'page'}_${slug}_${rand}`;

  let avatarPath = '';
  let coverPath = '';
  if (params.avatarFile && params.accessToken) {
    const up = await uploadMediaToR2(params.avatarFile, 'profile', params.accessToken);
    avatarPath = up.key || up.path;
  }
  if (params.coverFile && params.accessToken) {
    const up = await uploadMediaToR2(params.coverFile, 'cover', params.accessToken);
    coverPath = up.key || up.path;
  }

  const payload: Record<string, unknown> = {
    name: params.name.trim(),
    type: params.type,
    owner_handle: cleanOwner,
    admin_handle: cleanOwner,
    creator_uid: params.creatorUid,
    category: params.category.trim() || 'General',
    privacy: params.privacy,
    followers: params.type === 'PAGE' ? 1 : 0,
    members: params.type === 'GROUP' ? 1 : 0,
    description: params.description.trim(),
    handle: resolvedHandle,
    ...(params.location?.trim() ? { location: params.location.trim() } : {}),
    ...(params.website?.trim() ? { website: params.website.trim() } : {}),
    ...(avatarPath ? { avatar_path: avatarPath, avatar_type: avatarPath } : {}),
    ...(coverPath ? { cover_path: coverPath, cover_type: coverPath } : {}),
  };

  const { data, error } = await supabase
    .from('pages_groups')
    .insert(payload)
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || `Failed to create ${params.type.toLowerCase()}.`);
  }

  const created = data as PageGroupSummary;
  if (created.id && cleanOwner) {
    await supabase
      .from('page_group_members')
      .insert({ page_group_id: created.id, user_handle: cleanOwner, role: 'ADMIN' })
      .then(() => undefined, () => undefined);
  }
  return created;
}

export async function toggleMembership(params: {
  id: string;
  type: 'PAGE' | 'GROUP';
  currentCount: number;
  joining: boolean;
  userHandle: string;
}): Promise<{ joined: boolean; newCount: number }> {
  const { data, error } = await supabase.rpc('toggle_page_group_membership', {
    p_page_group_id: params.id,
    p_user_handle: cleanHandle(params.userHandle),
  });

  if (!error && Array.isArray(data) && data[0]) {
    const row = data[0] as { joined?: boolean; new_count?: number };
    return {
      joined: Boolean(row.joined ?? params.joining),
      newCount: Number(row.new_count ?? params.currentCount),
    };
  }

  const nextCount = params.joining
    ? params.currentCount + 1
    : Math.max(0, params.currentCount - 1);
  const field = params.type === 'GROUP' ? 'members' : 'followers';
  await supabase.from('pages_groups').update({ [field]: nextCount }).eq('id', params.id);
  return { joined: params.joining, newCount: nextCount };
}

export async function requestJoinPrivateGroup(params: {
  groupId: string;
  userHandle: string;
  userUid: string;
  message?: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc('request_join_private_group', {
    p_group_id: params.groupId,
    p_user_handle: cleanHandle(params.userHandle),
    p_user_uid: params.userUid,
    p_message: params.message?.trim() || '',
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) {
    throw new Error(obj.message || 'Could not send join request.');
  }
  return obj.message || 'Join request sent for admin approval.';
}

export async function fetchGroupMembers(groupId: string): Promise<GroupMemberItem[]> {
  const { data, error } = await supabase
    .from('page_group_members')
    .select('*')
    .eq('page_group_id', groupId);
  if (error || !Array.isArray(data)) return [];
  return data as GroupMemberItem[];
}

export async function fetchGroupJoinRequests(groupId: string): Promise<GroupJoinRequestItem[]> {
  const { data, error } = await supabase
    .from('group_join_requests')
    .select('*')
    .eq('group_id', groupId)
    .eq('status', 'PENDING')
    .order('created_at', { ascending: false });
  if (error || !Array.isArray(data)) return [];
  return data as GroupJoinRequestItem[];
}

export async function respondGroupJoinRequest(
  requestId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<void> {
  const { data, error } = await supabase.rpc('respond_group_join_request', {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) {
    throw new Error(obj.message || 'Failed to respond to request.');
  }
}

export async function removeOrBanGroupMember(params: {
  groupId: string;
  userHandle: string;
  actorHandle: string;
  ban: boolean;
  currentMembersCount: number;
}): Promise<number> {
  const target = cleanHandle(params.userHandle);
  if (params.ban) {
    await supabase.from('group_banned_members').upsert({
      group_id: params.groupId,
      user_handle: target,
      banned_by: cleanHandle(params.actorHandle),
      reason: 'Removed by group admin',
    });
  }
  await supabase
    .from('page_group_members')
    .delete()
    .eq('page_group_id', params.groupId)
    .ilike('user_handle', target);

  const nextCount = Math.max(1, params.currentMembersCount - 1);
  await supabase.from('pages_groups').update({ members: nextCount }).eq('id', params.groupId);
  return nextCount;
}

export async function fetchCommunityPosts(params: {
  type: 'PAGE' | 'GROUP';
  community: PageGroupSummary;
  currentUid?: string | null;
}): Promise<PostItem[]> {
  let query = supabase.from('posts').select('*');
  if (params.type === 'GROUP') {
    query = query
      .eq('group_id', params.community.id)
      .order('is_pinned_in_group', { ascending: false })
      .order('timestamp', { ascending: false });
  } else {
    const handle = cleanHandle(params.community.handle);
    if (!handle) return [];
    query = query.ilike('user_handle', handle).order('timestamp', { ascending: false });
  }

  const [{ data, error }, likesRes, savedRes] = await Promise.all([
    query.limit(60),
    params.currentUid
      ? supabase.from('post_likes').select('post_id, reaction').eq('user_id', params.currentUid)
      : Promise.resolve({ data: [], error: null }),
    params.currentUid
      ? supabase.from('saved_posts').select('post_id').eq('user_id', params.currentUid)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (error) throw error;

  const likedMap = new Map<number, PostReactionCode>();
  for (const r of (likesRes.data ?? []) as Array<{ post_id: number; reaction?: string }>) {
    likedMap.set(Number(r.post_id), normalizeReactionCode(r.reaction) ?? 'LIKE');
  }
  const savedSet = new Set<number>(
    ((savedRes.data ?? []) as Array<{ post_id: number }>).map((r) => Number(r.post_id))
  );

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const id = Number(row.id ?? 0);
    const ts = resolveTimestampMs(row);
    const reaction = likedMap.get(id) ?? null;
    return {
      id,
      remoteId: String(row.id ?? ''),
      username: cleanText(row.username, params.community.name),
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
      isReposted: false,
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
      isPinned: Boolean(row.is_pinned || row.is_pinned_in_group),
      isPinnedInGroup: Boolean(row.is_pinned_in_group),
      isFeatured: Boolean(row.is_featured),
      commentsLocked: Boolean(row.comments_locked),
    };
  });
}

export async function createGroupPost(params: {
  groupId: string;
  username: string;
  userHandle: string;
  userAvatarPath?: string | null;
  caption: string;
  file?: File | null;
  accessToken: string;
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
    const up = await uploadMediaToR2(
      params.file,
      isVid ? 'post_video' : 'post',
      params.accessToken
    );
    storagePath = up.key || up.path;
    mimeType = params.file.type;
    fileSize = params.file.size;
  }

  if (!params.caption.trim() && !storagePath) {
    throw new Error('Write something or attach a photo/video.');
  }

  const nowMs = Date.now();
  const { data, error } = await supabase
    .from('posts')
    .insert({
      username: params.username,
      user_handle: cleanHandle(params.userHandle),
      user_avatar_type: 'default',
      user_avatar_path: params.userAvatarPath || null,
      action_text: 'posted in group',
      post_image_res: storagePath,
      storage_path: storagePath || null,
      caption: params.caption.trim(),
      likes_count: 0,
      is_public: true,
      is_reel_post: false,
      timestamp: nowMs,
      storage_provider: 'cloudflare_r2',
      mime_type: mimeType || null,
      file_size: fileSize,
      group_id: params.groupId,
      audience: 'PUBLIC',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to publish group post.');
  }

  const row = data as Record<string, unknown>;
  return {
    id: Number(row.id ?? 0),
    remoteId: String(row.id ?? ''),
    username: params.username,
    userHandle: cleanHandle(params.userHandle),
    userAvatarType: 'default',
    userAvatarPath: params.userAvatarPath || null,
    actionText: 'posted in group',
    postImageRes: storagePath,
    storagePath: storagePath || null,
    thumbnailPath: null,
    caption: params.caption.trim(),
    likesCount: 0,
    isLiked: false,
    userReaction: null,
    reactionSummary: '',
    isSaved: false,
    isReposted: false,
    repostsCount: 0,
    commentsCount: 0,
    isPublic: true,
    isReelPost: false,
    timeAgo: 'Just now',
    timestamp: nowMs,
    mimeType: mimeType || null,
    groupId: params.groupId,
    audience: 'PUBLIC',
    bgStyle: '',
    isPinned: false,
    isFeatured: false,
    commentsLocked: false,
  };
}

export async function deletePageOrGroup(id: string): Promise<void> {
  const { error } = await supabase.from('pages_groups').delete().eq('id', id);
  if (error) throw error;
}

export async function updatePageOrGroupDetails(
  id: string,
  patch: {
    name?: string;
    category?: string;
    privacy?: string;
    description?: string;
    location?: string;
    website?: string;
  }
): Promise<PageGroupSummary> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.category !== undefined) payload.category = patch.category.trim();
  if (patch.privacy !== undefined) payload.privacy = patch.privacy;
  if (patch.description !== undefined) payload.description = patch.description.trim();
  if (patch.location !== undefined) payload.location = patch.location.trim();
  if (patch.website !== undefined) payload.website = patch.website.trim();

  const { data, error } = await supabase
    .from('pages_groups')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Failed to update details.');
  }
  return data as PageGroupSummary;
}

export async function uploadCommunityMedia(params: {
  id: string;
  kind: 'avatar' | 'cover';
  file: File | null;
  remove?: boolean;
  accessToken: string;
  onProgress?: (pct: number) => void;
}): Promise<PageGroupSummary> {
  let pathVal: string | null = null;
  if (!params.remove && params.file) {
    const up = await uploadMediaToR2(
      params.file,
      params.kind === 'cover' ? 'cover' : 'profile',
      params.accessToken,
      { onProgress: params.onProgress }
    );
    pathVal = up.key || up.path;
  }

  const patch =
    params.kind === 'cover'
      ? { cover_type: pathVal || 'default', cover_path: pathVal || '' }
      : { avatar_type: pathVal || 'default', avatar_path: pathVal || '' };

  const { data, error } = await supabase
    .from('pages_groups')
    .update(patch)
    .eq('id', params.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || `Failed to update ${params.kind}.`);
  }
  return data as PageGroupSummary;
}

export async function fetchCommunityReels(handle: string): Promise<ReelItem[]> {
  const clean = cleanHandle(handle);
  if (!clean) return [];
  const { data, error } = await supabase
    .from('reels')
    .select('*')
    .ilike('handle', clean)
    .order('timestamp', { ascending: false })
    .limit(40);
  if (error || !Array.isArray(data)) return [];
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: Number(row.id ?? 0),
    remoteId: String(row.id ?? ''),
    author: cleanText(row.author, clean),
    handle: cleanText(row.handle, clean),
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
    mimeType: cleanText(row.mime_type) || 'video/mp4',
  }));
}
