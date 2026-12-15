import { supabase } from './supabase';
import { formatRelativeTime, resolveTimestampMs } from './feedService';
import type { NotificationItem } from '../types/avsocial';

function cleanText(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t === 'null' ? fallback : t;
}

export async function fetchNotifications(recipientHandle: string): Promise<NotificationItem[]> {
  if (!recipientHandle) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .ilike('recipient_handle', recipientHandle)
    .order('timestamp', { ascending: false })
    .limit(60);

  if (error) throw error;

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const ts = resolveTimestampMs(row);
    const actor = cleanText(row.actor_handle) || cleanText(row.username, 'AvSocial User');
    const contentIdStr = cleanText(row.content_id);
    const parsedPostId = Number(contentIdStr || row.post_id || 0);
    return {
      id: Number(row.id ?? 0),
      username: cleanText(row.username, actor),
      recipientHandle: cleanText(row.recipient_handle),
      actorHandle: actor,
      avatarType: cleanText(row.avatar_type, 'default'),
      avatarPath: cleanText(row.avatar_path) || null,
      actionText: cleanText(row.action_text),
      timeAgo: formatRelativeTime(ts),
      isRead: Boolean(row.is_read),
      timestamp: ts,
      notificationType: cleanText(row.type) || cleanText(row.notification_type),
      postId: Number.isFinite(parsedPostId) ? parsedPostId : 0,
      groupId: cleanText(row.group_id),
    };
  });
}

export async function markNotificationRead(id: number): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id);
  if (error) throw error;
}

export async function markAllNotificationsRead(recipientHandle: string): Promise<void> {
  if (!recipientHandle) return;
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .ilike('recipient_handle', recipientHandle)
    .eq('is_read', false);
  if (error) throw error;
}

export function resolveNotificationRoute(n: NotificationItem): string {
  const t = n.notificationType.toLowerCase();
  if (t.includes('reel') && n.postId > 0) return `/reel/${n.postId}`;
  if ((t.includes('post') || t.includes('comment') || t.includes('like')) && n.postId > 0) {
    return `/post/${n.postId}`;
  }
  if (t.includes('message') || t.includes('chat')) return '/messages';
  if (t.includes('group') || n.groupId) return '/groups';
  if (n.actorHandle && !n.actorHandle.includes(' ')) return `/@${n.actorHandle}`;
  return '/';
}
