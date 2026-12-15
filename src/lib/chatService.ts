import { supabase } from './supabase';
import { deleteMediaFromR2, uploadMediaToR2 } from './mediaUrl';
import { checkTextModeration } from './badWords';
import { formatRelativeTime, resolveTimestampMs } from './feedService';
import { translateChatText } from './chatTranslation';
import type {
  AppUser,
  ChatConversationSummary,
  ChatMessageItem,
  VanishModeKey,
} from '../types/avsocial';

const ONLINE_WINDOW_MS = 90_000;

export const VANISH_MODES: Array<{ key: VanishModeKey; label: string; description: string }> = [
  { key: 'OFF', label: 'Off', description: 'Messages stay until cleared' },
  { key: 'INSTANT', label: 'Instant', description: 'Seen messages clear on exit' },
  { key: '1_HOUR', label: '1 Hour', description: 'Messages expire after 1 hour' },
  { key: '24_HOURS', label: '24 Hours', description: 'Messages expire after 24 hours' },
  { key: '7_DAYS', label: '7 Days', description: 'Messages expire after 7 days' },
  { key: '1_MONTH', label: '1 Month', description: 'Messages expire after 1 month' },
];

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

export function normalizeHandle(handle?: string | null): string {
  return (handle ?? '').trim().replace(/^@+/, '').toLowerCase();
}

export function canonicalDmRoom(handleA: string, handleB: string): string {
  const a = normalizeHandle(handleA);
  const b = normalizeHandle(handleB);
  return `dm_${[a, b].sort().join('__')}`;
}

export function directPartnerHandle(roomId: string, myHandle: string): string {
  if (!roomId.startsWith('dm_')) return '';
  const me = normalizeHandle(myHandle);
  const raw = roomId.slice(3);
  const parts = raw.includes('__') ? raw.split('__') : [raw];
  return parts.find((p) => p && normalizeHandle(p) !== me) || parts[0] || '';
}

function formatLastSeen(lastSeenIso?: string | null): { online: boolean; label: string } {
  if (!lastSeenIso) return { online: false, label: 'Offline' };
  const ts = Date.parse(lastSeenIso);
  if (Number.isNaN(ts)) return { online: false, label: 'Offline' };
  const delta = Date.now() - ts;
  if (delta <= ONLINE_WINDOW_MS) return { online: true, label: 'Active now' };
  if (delta < 3_600_000) return { online: false, label: `Active ${Math.max(1, Math.floor(delta / 60_000))}m ago` };
  if (delta < 86_400_000) return { online: false, label: `Active ${Math.floor(delta / 3_600_000)}h ago` };
  return { online: false, label: 'Offline' };
}

function mapChatRow(
  row: Record<string, unknown>,
  fallbackRoomId: string,
  myHandle: string
): ChatMessageItem | null {
  const remoteId = String(row.id ?? '').trim();
  if (!remoteId) return null;
  const ts = resolveTimestampMs(row);
  const senderHandle = cleanText(row.sender_handle);
  const mediaUrl = cleanText(row.media_url) || null;
  const storagePath = cleanText(row.storage_path) || null;
  const mediaType = cleanText(row.media_type, 'text') || 'text';
  const messageText = cleanText(row.message_text);

  if (!messageText && !mediaUrl && !storagePath && mediaType === 'text') {
    return null;
  }

  return {
    remoteId,
    roomId: cleanText(row.room_id, fallbackRoomId) || fallbackRoomId,
    senderName: cleanText(row.sender_name, senderHandle || 'User'),
    senderHandle,
    receiverHandle: cleanText(row.receiver_handle),
    senderAvatar: cleanText(row.sender_avatar, 'default') || 'default',
    senderAvatarPath: cleanText(row.sender_avatar_path) || null,
    messageText,
    originalText: cleanText(row.original_text),
    isTranslated: Boolean(row.is_translated),
    translationLang: cleanText(row.translation_lang),
    mediaUrl,
    storagePath,
    mediaType,
    audioDurationSec: Number(row.audio_duration_sec ?? 0),
    isFromMe: normalizeHandle(senderHandle) === normalizeHandle(myHandle),
    isRead: Boolean(row.is_read),
    reactions: cleanText(row.reactions),
    time: formatRelativeTime(ts),
    timestamp: ts,
  };
}

export async function fetchInboxConversations(
  myHandle: string
): Promise<ChatConversationSummary[]> {
  const cleanMe = normalizeHandle(myHandle);
  if (!cleanMe) return [];

  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .or(`receiver_handle.ilike.${cleanMe},sender_handle.ilike.${cleanMe}`)
    .order('timestamp', { ascending: false })
    .limit(600);

  if (error) throw error;

  const grouped = new Map<string, ChatMessageItem[]>();
  for (const raw of (data ?? []) as Array<Record<string, unknown>>) {
    const rawRoom = cleanText(raw.room_id);
    if (!rawRoom) continue;
    const item = mapChatRow(raw, rawRoom, cleanMe);
    if (!item) continue;

    // Normalize DM room id
    let canonicalRoom = item.roomId;
    if (canonicalRoom.startsWith('dm_')) {
      const partner = directPartnerHandle(canonicalRoom, cleanMe);
      if (partner) canonicalRoom = canonicalDmRoom(cleanMe, partner);
    } else {
      const other = item.isFromMe ? item.receiverHandle : item.senderHandle;
      if (other) canonicalRoom = canonicalDmRoom(cleanMe, other);
    }

    const list = grouped.get(canonicalRoom) ?? [];
    list.push({ ...item, roomId: canonicalRoom });
    grouped.set(canonicalRoom, list);
  }

  const partnerHandles = Array.from(
    new Set(
      Array.from(grouped.keys())
        .map((r) => directPartnerHandle(r, cleanMe))
        .filter(Boolean)
    )
  );

  const profilesByHandle = new Map<string, Record<string, unknown>>();
  if (partnerHandles.length > 0) {
    const { data: usersData } = await supabase
      .from('app_users')
      .select('handle, name, avatar_type, avatar_path, verification_badge, is_verified, badge_type, last_seen_at')
      .in('handle', partnerHandles);

    for (const u of (usersData ?? []) as Array<Record<string, unknown>>) {
      const h = normalizeHandle(String(u.handle ?? ''));
      if (h) profilesByHandle.set(h, u);
    }
  }

  const conversations: ChatConversationSummary[] = [];
  for (const [roomId, msgs] of grouped.entries()) {
    msgs.sort((a, b) => a.timestamp - b.timestamp);
    const latest = msgs[msgs.length - 1];
    const partnerHandle = directPartnerHandle(roomId, cleanMe);
    if (!partnerHandle) continue;

    const profile = profilesByHandle.get(partnerHandle);
    const presence = formatLastSeen(
      typeof profile?.last_seen_at === 'string' ? profile.last_seen_at : null
    );

    const preview =
      latest.messageText ||
      (latest.mediaType === 'image'
        ? '[Photo]'
        : latest.mediaType === 'video'
          ? '[Video]'
          : latest.mediaType === 'audio'
            ? '[Voice note]'
            : 'Message');

    const unreadCount = msgs.filter((m) => !m.isFromMe && !m.isRead).length;

    conversations.push({
      roomId,
      partnerHandle,
      partnerName: cleanText(profile?.name, partnerHandle),
      partnerAvatar:
        cleanText(profile?.avatar_path) ||
        cleanText(profile?.avatar_type) ||
        (latest.isFromMe ? null : latest.senderAvatarPath || latest.senderAvatar),
      partnerVerified: Boolean(profile?.verification_badge || profile?.is_verified),
      partnerBadgeType: cleanText(profile?.badge_type, 'BLUE'),
      partnerOnline: presence.online,
      partnerLastSeenLabel: presence.label,
      lastMessageText: preview,
      lastMessageTime: latest.time,
      lastTimestamp: latest.timestamp,
      unreadCount,
    });
  }

  conversations.sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  return conversations;
}

export async function fetchRoomMessages(
  roomId: string,
  myHandle: string,
  limit = 200
): Promise<ChatMessageItem[]> {
  if (!roomId) return [];
  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .eq('room_id', roomId)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error) throw error;

  const list = ((data ?? []) as Array<Record<string, unknown>>)
    .map((r) => mapChatRow(r, roomId, myHandle))
    .filter((m): m is ChatMessageItem => Boolean(m));

  list.sort((a, b) => a.timestamp - b.timestamp);
  return list;
}

export async function sendChatMessage(params: {
  roomId: string;
  senderName: string;
  senderHandle: string;
  receiverHandle: string;
  senderAvatarPath?: string | null;
  text: string;
  autoTranslate?: boolean;
  file?: File | null;
  audioDurationSec?: number;
  accessToken?: string;
}): Promise<ChatMessageItem> {
  const cleanMsg = params.text.trim();
  if (!cleanMsg && !params.file) {
    throw new Error('Write a message or select a media attachment.');
  }

  if (cleanMsg) {
    const mod = await checkTextModeration(cleanMsg);
    if (mod.action === 'BLOCK') {
      throw new Error(mod.message || 'Message blocked by chat safety rules.');
    }
  }

  let storagePath: string | null = null;
  let mediaType: 'text' | 'image' | 'video' | 'audio' = 'text';

  if (params.file) {
    if (!params.accessToken) throw new Error('Session required for media upload.');
    const uploadType = params.file.type.startsWith('audio/') ? 'audio' : 'chat';
    const uploaded = await uploadMediaToR2(params.file, uploadType, params.accessToken);
    storagePath = uploaded.key || uploaded.path;
    if (params.file.type.startsWith('video/')) mediaType = 'video';
    else if (params.file.type.startsWith('audio/')) mediaType = 'audio';
    else mediaType = 'image';
  }

  let finalMessageText = cleanMsg;
  let originalText = '';
  let isTranslated = false;
  let translationLang = '';

  if (params.autoTranslate && cleanMsg) {
    const tr = translateChatText(cleanMsg, 'TO_ENGLISH');
    if (tr.isTranslated) {
      finalMessageText = tr.translatedText;
      originalText = tr.originalText;
      isTranslated = true;
      translationLang = `${tr.sourceLanguage}->${tr.targetLanguage}`;
    }
  }

  const nowMs = Date.now();
  const payload = {
    room_id: params.roomId,
    sender_name: params.senderName,
    sender_handle: normalizeHandle(params.senderHandle),
    receiver_handle: normalizeHandle(params.receiverHandle),
    sender_avatar: 'default',
    sender_avatar_path: params.senderAvatarPath || null,
    message_text: finalMessageText,
    original_text: originalText,
    is_translated: isTranslated,
    translation_lang: translationLang,
    media_url: storagePath || '',
    storage_path: storagePath,
    storage_provider: 'cloudflare_r2',
    media_type: mediaType,
    audio_duration_sec: Math.max(0, Math.round(params.audioDurationSec || 0)),
    is_read: false,
    timestamp: nowMs,
  };

  const { data, error } = await supabase
    .from('chat_messages')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to send message.');
  }

  return (
    mapChatRow(data as Record<string, unknown>, params.roomId, params.senderHandle) ?? {
      remoteId: String((data as { id?: unknown }).id ?? nowMs),
      roomId: params.roomId,
      senderName: params.senderName,
      senderHandle: normalizeHandle(params.senderHandle),
      receiverHandle: normalizeHandle(params.receiverHandle),
      senderAvatar: 'default',
      senderAvatarPath: params.senderAvatarPath || null,
      messageText: finalMessageText,
      originalText,
      isTranslated,
      translationLang,
      mediaUrl: storagePath,
      storagePath,
      mediaType,
      audioDurationSec: 0,
      isFromMe: true,
      isRead: false,
      reactions: '',
      time: 'Just now',
      timestamp: nowMs,
    }
  );
}

export async function markRoomMessagesRead(roomId: string, myHandle: string): Promise<void> {
  const cleanMe = normalizeHandle(myHandle);
  if (!roomId || !cleanMe) return;

  const { error: rpcErr } = await supabase.rpc('mark_room_messages_read', {
    p_room_id: roomId,
    p_reader_handle: cleanMe,
  });
  if (!rpcErr) return;

  await supabase
    .from('chat_messages')
    .update({ is_read: true })
    .eq('room_id', roomId)
    .not('sender_handle', 'ilike', cleanMe)
    .eq('is_read', false);
}

export async function deleteSingleChatMessage(
  remoteId: string,
  storagePath?: string | null,
  accessToken?: string
): Promise<void> {
  const { error } = await supabase.from('chat_messages').delete().eq('id', remoteId);
  if (error) throw error;
  if (storagePath && accessToken) {
    await deleteMediaFromR2(storagePath, accessToken).catch(() => undefined);
  }
}

export async function clearRoomMessages(roomId: string): Promise<void> {
  if (!roomId) return;
  const { error } = await supabase.from('chat_messages').delete().eq('room_id', roomId);
  if (error) throw error;
}

export async function updateChatMessageReaction(
  remoteId: string,
  reactions: string
): Promise<void> {
  const { error } = await supabase
    .from('chat_messages')
    .update({ reactions })
    .eq('id', remoteId);
  if (error) throw error;
}

export async function getRoomVanishMode(roomId: string): Promise<VanishModeKey> {
  if (!roomId) return 'OFF';
  const { data, error } = await supabase.rpc('primary_get_vanish_mode', {
    p_room_id: roomId,
  });
  if (error || !data) return 'OFF';
  const mode = String((data as { vanish_mode?: string }).vanish_mode || data || 'OFF').toUpperCase();
  return (VANISH_MODES.find((v) => v.key === mode)?.key ?? 'OFF') as VanishModeKey;
}

export async function setRoomVanishMode(
  roomId: string,
  mode: VanishModeKey,
  actorHandle: string
): Promise<VanishModeKey> {
  const { data, error } = await supabase.rpc('primary_set_vanish_mode', {
    p_room_id: roomId,
    p_mode: mode,
    p_actor_handle: normalizeHandle(actorHandle),
  });
  if (error) throw error;
  const next = String((data as { vanish_mode?: string })?.vanish_mode || mode).toUpperCase();
  return (VANISH_MODES.find((v) => v.key === next)?.key ?? mode) as VanishModeKey;
}

export async function purgeRoomVanishMessages(
  roomId: string,
  includeInstant: boolean
): Promise<void> {
  if (!roomId) return;
  await supabase.rpc('primary_purge_vanish_messages', {
    p_room_id: roomId,
    p_include_instant: includeInstant,
  });
}

export async function searchChatContacts(query: string, myHandle: string): Promise<AppUser[]> {
  const cleanMe = normalizeHandle(myHandle);
  const q = query.trim();
  const builder = supabase
    .from('app_users')
    .select('uid, name, handle, avatar_type, avatar_path, verification_badge, is_verified, badge_type, last_seen_at')
    .eq('is_banned', false)
    .limit(15);

  if (q) {
    builder.or(`name.ilike.%${q}%,handle.ilike.%${q}%`);
  } else {
    builder.order('last_seen_at', { ascending: false, nullsFirst: false });
  }

  const { data, error } = await builder;
  if (error || !Array.isArray(data)) return [];
  return (data as unknown as AppUser[]).filter((u) => normalizeHandle(u.handle) !== cleanMe);
}

export interface CallHistoryEntry {
  id: string;
  callerHandle: string;
  receiverHandle: string;
  callType: string;
  status: string;
  durationSec: number;
  createdAt: string;
}

export async function fetchCallHistory(myHandle: string): Promise<CallHistoryEntry[]> {
  const cleanMe = normalizeHandle(myHandle);
  if (!cleanMe) return [];
  const { data, error } = await supabase
    .from('call_history')
    .select('*')
    .or(`caller_handle.ilike.${cleanMe},receiver_handle.ilike.${cleanMe}`)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    id: String(row.id || ''),
    callerHandle: String(row.caller_handle || ''),
    receiverHandle: String(row.receiver_handle || ''),
    callType: String(row.call_type || 'VOICE').toUpperCase(),
    status: String(row.status || ''),
    durationSec: Number(row.duration_sec || 0),
    createdAt: String(row.created_at || ''),
  }));
}

export async function updateMessageRequestsPreference(
  uid: string,
  allowRequests: boolean
): Promise<void> {
  const { error } = await supabase
    .from('app_users')
    .update({ allow_message_requests: allowRequests })
    .eq('uid', uid);
  if (error) throw error;
}

