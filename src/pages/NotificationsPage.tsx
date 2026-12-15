import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resolveNotificationRoute,
} from '../lib/notificationsService';
import { supabase } from '../lib/supabase';
import type { NotificationItem } from '../types/avsocial';
import { UserAvatar } from '../components/PrivateMedia';

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.handle) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchNotifications(user.handle);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [user?.handle]);

  useEffect(() => {
    void load();
  }, [load]);

  // Real-time subscription on notifications table
  useEffect(() => {
    if (!user?.handle) return;
    const channel = supabase
      .channel(`avsocial_web_notif_${user.handle.toLowerCase()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, user?.handle]);

  const handleOpenNotification = async (n: NotificationItem) => {
    if (!n.isRead && n.id) {
      setItems((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)));
      await markNotificationRead(n.id).catch(() => undefined);
    }
    navigate(resolveNotificationRoute(n));
  };

  const handleMarkAllRead = async () => {
    if (!user?.handle) return;
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    await markAllNotificationsRead(user.handle).catch(() => undefined);
  };

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            Notifications
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white">
                {unreadCount} new
              </span>
            )}
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Real-time likes, comments, follows, and system alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1.5 shadow-sm"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-300 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading notifications...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-10 text-center space-y-2 shadow-sm">
          <Bell className="w-8 h-8 text-purple-500 mx-auto" />
          <p className="text-sm font-bold text-gray-900 dark:text-white">No notifications yet</p>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Likes, comments, and follows will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void handleOpenNotification(n)}
              className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-white/[0.03] ${
                !n.isRead ? 'bg-purple-50/60 dark:bg-purple-500/10' : ''
              }`}
            >
              <UserAvatar
                name={n.username}
                avatarPath={n.avatarPath || n.avatarType}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-900 dark:text-zinc-100">
                  <span className="font-bold">{n.username}</span>{' '}
                  <span className="text-gray-600 dark:text-zinc-300">{n.actionText}</span>
                </p>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5">{n.timeAgo}</p>
              </div>
              {!n.isRead && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#7000FF] shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
