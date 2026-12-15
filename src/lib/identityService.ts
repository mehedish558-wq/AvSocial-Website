import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabase, SUPABASE_KEY, SUPABASE_URL } from './supabase';
import { normalizePhone, sendPhoneOtp } from './phoneOtp';
import { uploadMediaToR2 } from './mediaUrl';

// ---------------- Personal ID (uses main AvSocial session) ----------------

export interface PersonalIdProfile {
  username: string;
  avatar_url?: string;
}

export interface PersonalIdConversation {
  conversation_id: string;
  peer_username: string;
  peer_avatar?: string;
  last_message?: string;
  unread_count?: number;
  updated_at?: string;
}

export interface PersonalIdMessage {
  id: string;
  conversation_id: string;
  sender_username: string;
  message_text: string;
  media_url?: string;
  media_type?: string;
  created_at?: string;
}

export function normalizePersonalIdUsername(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  return /^[a-z][a-z0-9_]{2,19}$/.test(clean) ? clean : null;
}

export async function pnMe(): Promise<PersonalIdProfile | null> {
  const { data, error } = await supabase.rpc('pn_me', {});
  if (error) return null;
  const o = (data ?? {}) as { username?: string; avatar_url?: string };
  return o.username ? { username: o.username, avatar_url: o.avatar_url } : null;
}

export async function pnCreate(rawUsername: string): Promise<PersonalIdProfile> {
  const clean = normalizePersonalIdUsername(rawUsername);
  if (!clean) {
    throw new Error('Username must be 3-20 chars, start with a letter, and use a-z, 0-9, _.');
  }
  const { data, error } = await supabase.rpc('pn_create', { p_username: clean });
  if (error) throw error;
  const o = (data ?? {}) as { username?: string; avatar_url?: string; message?: string };
  if (!o.username) throw new Error(o.message || 'Could not create Personal ID.');
  return { username: o.username, avatar_url: o.avatar_url };
}

export async function pnSearch(query: string): Promise<PersonalIdProfile[]> {
  const { data, error } = await supabase.rpc('pn_search', { p_query: query.trim() });
  if (error || !Array.isArray(data)) return [];
  return data as PersonalIdProfile[];
}

export async function pnInbox(): Promise<PersonalIdConversation[]> {
  const { data, error } = await supabase.rpc('pn_inbox', {});
  if (error || !Array.isArray(data)) return [];
  return data as PersonalIdConversation[];
}

export async function pnOpenConversation(username: string): Promise<string> {
  const { data, error } = await supabase.rpc('pn_open_conversation', { p_username: username });
  if (error) throw error;
  const o = (data ?? {}) as { conversation_id?: string };
  if (!o.conversation_id) throw new Error('Could not open Personal ID conversation.');
  return o.conversation_id;
}

export async function pnMessages(conversationId: string): Promise<PersonalIdMessage[]> {
  const { data, error } = await supabase.rpc('pn_messages', {
    p_conversation_id: conversationId,
  });
  if (error || !Array.isArray(data)) return [];
  return data as PersonalIdMessage[];
}

export async function pnSendMessage(params: {
  conversationId: string;
  text: string;
  file?: File | null;
  accessToken?: string;
  userName?: string;
}): Promise<void> {
  let mediaUrl = '';
  let mediaType = '';
  let mediaName = '';

  if (params.file && params.accessToken) {
    const up = await uploadMediaToR2(params.file, 'personal_id', params.accessToken, {
      userName: params.userName,
    });
    mediaUrl = up.key || up.path;
    mediaType = params.file.type.startsWith('video/')
      ? 'video'
      : params.file.type.startsWith('audio/')
        ? 'audio'
        : 'image';
    mediaName = params.file.name;
  }

  const { error } = await supabase.rpc('pn_send_message_v2', {
    p_conversation_id: params.conversationId,
    p_message_text: params.text.trim(),
    p_reply_to_id: null,
    p_media_url: mediaUrl,
    p_media_type: mediaType,
    p_media_name: mediaName,
  });
  if (error) throw error;
}

// ---------------- Advance Number (Isolated Supabase Client!) ----------------

const AN_STORAGE_KEY = 'avsocial_advance_number_auth';

let isolatedAnClient: SupabaseClient | null = null;

export function getAdvanceNumberClient(): SupabaseClient {
  if (!isolatedAnClient) {
    isolatedAnClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        storageKey: AN_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return isolatedAnClient;
}

function anPseudoEmail(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, '');
  return `avsocial.${digits}@avsocial-number.app`;
}

export async function anSignInOrCreateWithPassword(
  rawPhone: string,
  password: string,
  isSignUp: boolean
): Promise<string> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new Error('Enter a valid phone number (e.g. +8801XXXXXXXXX).');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  const client = getAdvanceNumberClient();
  const email = anPseudoEmail(phone);

  if (isSignUp) {
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) {
      if (error.message.toLowerCase().includes('already')) {
        const signIn = await client.auth.signInWithPassword({ email, password });
        if (signIn.error) throw signIn.error;
      } else {
        throw error;
      }
    } else if (!data.session) {
      const signIn = await client.auth.signInWithPassword({ email, password });
      if (signIn.error) throw signIn.error;
    }
  } else {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  await client.rpc('avsocial_activate_identity', { p_phone: phone });
  return phone;
}

export async function anSendOtp(rawPhone: string): Promise<string> {
  return sendPhoneOtp(rawPhone, 'advance_number');
}

export async function anVerifyOtp(rawPhone: string, code: string): Promise<string> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new Error('Invalid phone number.');

  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-sms-otp`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: 'verify_advance_number',
      phone,
      code: code.trim(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok === false) {
    throw new Error(String(data.message || data.error || 'Invalid or expired OTP.'));
  }

  const sess = (data.session as Record<string, unknown> | undefined) ?? data;
  const access_token = String(sess.access_token || '');
  const refresh_token = String(sess.refresh_token || '');
  if (!access_token || !refresh_token) {
    throw new Error('Advance Number OTP verified, but session tokens were missing.');
  }

  const client = getAdvanceNumberClient();
  const { error } = await client.auth.setSession({ access_token, refresh_token });
  if (error) throw error;

  await client.rpc('avsocial_activate_identity', { p_phone: phone });
  return phone;
}

export async function anInbox(): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await getAdvanceNumberClient().rpc('avsocial_inbox', {});
  if (error || !Array.isArray(data)) return [];
  return data as Array<Record<string, unknown>>;
}

export async function anSearchNumber(rawPhone: string): Promise<Record<string, unknown>> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new Error('Enter a valid phone number.');
  const { data, error } = await getAdvanceNumberClient().rpc('avsocial_search_number', {
    p_phone: phone,
  });
  if (error) throw error;
  return (data ?? {}) as Record<string, unknown>;
}

export async function anOpenConversation(rawPhone: string): Promise<string> {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new Error('Enter a valid phone number.');
  const { data, error } = await getAdvanceNumberClient().rpc('avsocial_open_conversation', {
    p_peer_phone: phone,
  });
  if (error) throw error;
  const o = (data ?? {}) as { conversation_id?: string };
  if (!o.conversation_id) throw new Error('Could not open conversation.');
  return o.conversation_id;
}

export async function anMessages(conversationId: string): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await getAdvanceNumberClient().rpc('avsocial_messages', {
    p_conversation_id: conversationId,
  });
  if (error || !Array.isArray(data)) return [];
  return data as Array<Record<string, unknown>>;
}

export async function anSendMessage(params: {
  conversationId: string;
  text: string;
  file?: File | null;
}): Promise<void> {
  const client = getAdvanceNumberClient();
  const {
    data: { session },
  } = await client.auth.getSession();
  const token = session?.access_token;

  let mediaUrl = '';
  let mediaType = '';
  if (params.file && token) {
    const up = await uploadMediaToR2(params.file, 'advance_number', token);
    mediaUrl = up.key || up.path;
    mediaType = params.file.type.startsWith('video/')
      ? 'video'
      : params.file.type.startsWith('audio/')
        ? 'audio'
        : 'image';
  }

  const { error } = await client.rpc('avsocial_send_message', {
    p_conversation_id: params.conversationId,
    p_message_text: params.text.trim(),
    p_media_url: mediaUrl,
    p_media_type: mediaType,
    p_audio_duration_sec: 0,
  });
  if (error) throw error;
}
