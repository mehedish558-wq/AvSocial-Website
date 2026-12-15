import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase';
import {
  CallSignalItem,
  CallSignalStatus,
  CallType,
  LiveCommentItem,
  LiveStreamItem,
} from '../types/avsocial';

export interface AgoraTokenResponse {
  token: string;
  appId: string;
  channelName: string;
  uid: number;
  expiresAt: number;
}

export const normalizeHandle = (handle?: string | null): string =>
  (handle || '').trim().replace(/^@+/, '').toLowerCase();

export const extractAgoraChannelFromSdp = (sdp?: string | null): string => {
  const raw = (sdp || '').trim();
  if (!raw.startsWith('AGORA|')) return '';
  return raw.slice('AGORA|'.length).split('|')[0]?.trim() || '';
};

export async function fetchAgoraToken(params: {
  accessToken: string;
  channelName: string;
  uid?: number;
  expireInSeconds?: number;
  role: 'publisher' | 'audience';
}): Promise<AgoraTokenResponse> {
  if (!params.accessToken) {
    throw new Error('Authentication session required for Agora token.');
  }
  const res = await fetch(`${SUPABASE_URL}/functions/v1/generate-agora-token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      channelName: params.channelName,
      uid: params.uid ?? 0,
      expireInSeconds: params.expireInSeconds ?? 3600,
      role: params.role,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : `Could not generate Agora token (HTTP ${res.status})`
    );
  }
  if (!data?.token || !data?.appId) {
    throw new Error('Invalid Agora token response from server.');
  }
  return {
    token: String(data.token),
    appId: String(data.appId),
    channelName: String(data.channelName || params.channelName),
    uid: Number(data.uid ?? 0),
    expiresAt: Number(data.expiresAt ?? 0),
  };
}

const mapCallSignal = (row: Record<string, unknown>): CallSignalItem => ({
  id: String(row.id || ''),
  callerHandle: String(row.caller_handle || ''),
  callerName: String(row.caller_name || row.caller_handle || 'User'),
  callerAvatar: row.caller_avatar ? String(row.caller_avatar) : null,
  receiverHandle: String(row.receiver_handle || ''),
  callType: String(row.call_type || 'VOICE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'VOICE',
  status: (String(row.status || 'OFFERING').toUpperCase() as CallSignalStatus) || 'OFFERING',
  sdp: String(row.sdp || ''),
  timestamp: Number(row.timestamp || Date.now()),
});

export async function createCallSignal(params: {
  callerHandle: string;
  callerName: string;
  callerAvatar?: string | null;
  receiverHandle: string;
  callType: CallType;
  channelName: string;
}): Promise<CallSignalItem> {
  const { data, error } = await supabase
    .from('call_signals')
    .insert({
      caller_handle: normalizeHandle(params.callerHandle),
      caller_name: params.callerName.trim() || params.callerHandle,
      caller_avatar: params.callerAvatar || null,
      receiver_handle: normalizeHandle(params.receiverHandle),
      call_type: params.callType,
      status: 'OFFERING',
      sdp: `AGORA|${params.channelName}`,
      timestamp: Date.now(),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Could not place call signal.');
  }
  return mapCallSignal(data as Record<string, unknown>);
}

export async function updateCallSignalStatus(
  signalId: string,
  status: CallSignalStatus
): Promise<void> {
  if (!signalId) return;
  const { error } = await supabase
    .from('call_signals')
    .update({ status })
    .eq('id', signalId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchPendingIncomingCalls(myHandle: string): Promise<CallSignalItem[]> {
  const clean = normalizeHandle(myHandle);
  if (!clean) return [];
  const cutoff = Date.now() - 90_000;
  const { data, error } = await supabase
    .from('call_signals')
    .select('*')
    .ilike('receiver_handle', clean)
    .eq('status', 'OFFERING')
    .gte('timestamp', cutoff)
    .order('timestamp', { ascending: false })
    .limit(5);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(mapCallSignal);
}

const mapLiveStream = (row: Record<string, unknown>): LiveStreamItem => ({
  id: String(row.id || ''),
  hostId: String(row.host_id || ''),
  hostHandle: String(row.host_handle || ''),
  hostName: String(row.host_name || row.host_handle || 'Host'),
  hostAvatarPath: row.host_avatar_path ? String(row.host_avatar_path) : null,
  pageId: row.page_id ? String(row.page_id) : null,
  title: String(row.title || 'Live Broadcast'),
  agoraChannel: String(row.agora_channel || ''),
  viewersCount: Number(row.viewers_count || 0),
  isActive: Boolean(row.is_active ?? true),
  createdAt: String(row.created_at || ''),
});

export async function fetchActiveLiveStreams(): Promise<LiveStreamItem[]> {
  const { data, error } = await supabase
    .from('live_streams')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) {
    throw new Error(error.message);
  }
  return ((data || []) as Record<string, unknown>[]).map(mapLiveStream);
}

export async function startLiveStream(params: {
  hostId: string;
  hostHandle: string;
  hostName: string;
  hostAvatarPath?: string | null;
  pageId?: string | null;
  title: string;
}): Promise<LiveStreamItem> {
  const cleanHost = normalizeHandle(params.hostHandle) || 'host';
  const agoraChannel = `live_${cleanHost}_${Date.now()}`;
  const payload: Record<string, unknown> = {
    host_id: params.hostId,
    host_handle: cleanHost,
    host_name: params.hostName.trim() || cleanHost,
    host_avatar_path: params.hostAvatarPath || null,
    title: params.title.trim() || 'Live Broadcast',
    agora_channel: agoraChannel,
    viewers_count: 1,
    is_active: true,
  };
  if (params.pageId) {
    payload.page_id = params.pageId;
  }

  const { data, error } = await supabase
    .from('live_streams')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create live broadcast.');
  }
  return mapLiveStream(data as Record<string, unknown>);
}

export async function endLiveStream(streamId: string): Promise<void> {
  if (!streamId) return;
  const { error } = await supabase
    .from('live_streams')
    .update({ is_active: false })
    .eq('id', streamId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function updateLiveViewers(streamId: string, newCount: number): Promise<void> {
  if (!streamId) return;
  await supabase
    .from('live_streams')
    .update({ viewers_count: Math.max(0, newCount) })
    .eq('id', streamId);
}

export async function fetchLiveComments(streamId: string): Promise<LiveCommentItem[]> {
  if (!streamId) return [];
  const { data, error } = await supabase
    .from('live_stream_comments')
    .select('*')
    .eq('stream_id', streamId)
    .order('created_at', { ascending: true })
    .limit(120);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    id: String(row.id || ''),
    streamId: String(row.stream_id || streamId),
    authorHandle: String(row.author_handle || ''),
    authorName: String(row.author_name || row.author_handle || 'User'),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
    message: String(row.message || ''),
    createdAt: String(row.created_at || ''),
  }));
}

export async function sendLiveComment(params: {
  streamId: string;
  authorHandle: string;
  authorName: string;
  authorAvatar?: string | null;
  message: string;
}): Promise<LiveCommentItem> {
  const trimmed = params.message.trim();
  if (!trimmed) {
    throw new Error('Comment cannot be empty.');
  }
  const { data, error } = await supabase
    .from('live_stream_comments')
    .insert({
      stream_id: params.streamId,
      author_handle: normalizeHandle(params.authorHandle),
      author_name: params.authorName.trim() || params.authorHandle,
      author_avatar: params.authorAvatar || null,
      message: trimmed,
    })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Could not post live comment.');
  }
  const row = data as Record<string, unknown>;
  return {
    id: String(row.id || ''),
    streamId: String(row.stream_id || params.streamId),
    authorHandle: String(row.author_handle || params.authorHandle),
    authorName: String(row.author_name || params.authorName),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
    message: String(row.message || trimmed),
    createdAt: String(row.created_at || ''),
  };
}
