import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Flag,
  MessageCircle,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useRightRailPanel } from '../contexts/RightRailPanelContext';
import { supabase } from '../lib/supabase';
import { UserAvatar, VerifiedBadge } from './PrivateMedia';
import type { PageGroupSummary } from '../types/avsocial';

interface ActiveUserItem {
  uid: string;
  name: string;
  handle: string;
  avatar_type?: string | null;
  verification_badge?: boolean;
  is_verified?: boolean;
  badge_type?: string | null;
  last_seen_at?: string | null;
}

const ONLINE_WINDOW_MS = 90_000;

function formatPresenceLabel(lastSeenIso?: string | null): { online: boolean; label: string } {
  if (!lastSeenIso) return { online: false, label: 'Offline' };
  const ts = Date.parse(lastSeenIso);
  if (Number.isNaN(ts)) return { online: false, label: 'Offline' };
  const delta = Date.now() - ts;
  if (delta <= ONLINE_WINDOW_MS) return { online: true, label: 'Active now' };
  if (delta < 3_600_000) return { online: false, label: `${Math.max(1, Math.floor(delta / 60_000))}m ago` };
  if (delta < 86_400_000) return { online: false, label: `${Math.floor(delta / 3_600_000)}h ago` };
  return { online: false, label: `${Math.floor(delta / 86_400_000)}d ago` };
}

export const RightDiscoveryRail: React.FC = () => {
  const { user, config } = useAuth();
  const { panelContent } = useRightRailPanel();
  const navigate = useNavigate();

  const [activeUsers, setActiveUsers] = useState<ActiveUserItem[]>([]);
  const [discoverPages, setDiscoverPages] = useState<PageGroupSummary[]>([]);
  const [discoverGroups, setDiscoverGroups] = useState<PageGroupSummary[]>([]);
  const [discoverPeople, setDiscoverPeople] = useState<ActiveUserItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDiscoveryData = async () => {
    setLoading(true);
    try {
      const [activeRes, pagesRes, groupsRes, peopleRes] = await Promise.all([
        supabase
          .from('app_users')
          .select('uid, name, handle, avatar_type, verification_badge, is_verified, badge_type, last_seen_at')
          .eq('is_banned', false)
          .order('last_seen_at', { ascending: false, nullsFirst: false })
          .limit(8),
        supabase
          .from('pages_groups')
          .select('*')
          .eq('type', 'PAGE')
          .or('is_suspended.is.null,is_suspended.eq.false')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('pages_groups')
          .select('*')
          .eq('type', 'GROUP')
          .or('is_suspended.is.null,is_suspended.eq.false')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('app_users')
          .select('uid, name, handle, avatar_type, verification_badge, is_verified, badge_type, last_seen_at')
          .eq('is_banned', false)
          .order('registered_at', { ascending: false, nullsFirst: false })
          .limit(6),
      ]);

      const selfUid = user?.uid;
      if (!activeRes.error && Array.isArray(activeRes.data)) {
        setActiveUsers(
          (activeRes.data as ActiveUserItem[]).filter((u) => u.uid !== selfUid).slice(0, 6)
        );
      }
      if (!pagesRes.error && Array.isArray(pagesRes.data)) {
        setDiscoverPages(pagesRes.data as PageGroupSummary[]);
      }
      if (!groupsRes.error && Array.isArray(groupsRes.data)) {
        setDiscoverGroups(groupsRes.data as PageGroupSummary[]);
      }
      if (!peopleRes.error && Array.isArray(peopleRes.data)) {
        setDiscoverPeople(
          (peopleRes.data as ActiveUserItem[]).filter((u) => u.uid !== selfUid).slice(0, 5)
        );
      }
    } catch (err) {
      console.warn('Discovery rail load warning:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDiscoveryData();
    const timer = window.setInterval(() => {
      void loadDiscoveryData();
    }, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  if (panelContent) {
    return (
      <aside className="hidden lg:flex flex-col w-72 xl:w-[320px] 2xl:w-[340px] shrink-0 border-l border-gray-200 dark:border-[#2D303A] bg-white dark:bg-[#0F1014] sticky top-[58px] h-[calc(100vh-58px)] overflow-y-auto overflow-x-hidden">
        {panelContent}
      </aside>
    );
  }

  return (
    <aside className="hidden lg:flex flex-col w-72 xl:w-[320px] 2xl:w-[340px] shrink-0 border-l border-gray-200 dark:border-[#2D303A] bg-white dark:bg-[#0F1014] px-3.5 py-4 sticky top-[58px] h-[calc(100vh-58px)] overflow-y-auto overflow-x-hidden gap-4">
      {/* Active Users */}
      <div className="bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-300 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Active Users
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDiscoveryData()}
              title="Refresh lists"
              className="p-1 rounded-lg text-gray-400 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link to="/messages" className="text-[11px] font-semibold text-[#7000FF] dark:text-purple-400 hover:underline">
              Chats
            </Link>
          </div>
        </div>

        {activeUsers.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-zinc-500 py-1">
            {loading ? 'Loading active users...' : 'No active users right now.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {activeUsers.map((u) => {
              const presence = formatPresenceLabel(u.last_seen_at);
              return (
                <div
                  key={u.uid}
                  className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white dark:hover:bg-white/[0.04] transition-colors"
                >
                  <Link to={`/@${u.handle}`} className="relative shrink-0">
                    <UserAvatar name={u.name} avatarPath={u.avatar_type} size="sm" />
                    <span
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#17181E] ${
                        presence.online ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-zinc-500'
                      }`}
                    />
                  </Link>
                  <Link to={`/@${u.handle}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                        {u.name}
                      </span>
                      <VerifiedBadge
                        verified={Boolean(u.verification_badge || u.is_verified)}
                        badgeType={u.badge_type}
                        className="w-3.5 h-3.5"
                      />
                    </div>
                    <p
                      className={`text-[11px] truncate ${
                        presence.online
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-gray-500 dark:text-zinc-500'
                      }`}
                    >
                      {presence.label}
                    </p>
                  </Link>
                  {config.app.enable_chat && (
                    <button
                      type="button"
                      onClick={() => navigate(`/messages?to=${encodeURIComponent(u.handle)}`)}
                      title={`Message @${u.handle}`}
                      className="p-1.5 rounded-lg bg-white dark:bg-[#23252E] border border-gray-200 dark:border-transparent text-gray-600 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Discover Pages */}
      <div className="bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-300 flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
            Discover Pages
          </h3>
          <Link to="/pages" className="text-[11px] font-semibold text-[#7000FF] dark:text-purple-400 hover:underline">
            See all
          </Link>
        </div>

        {discoverPages.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-zinc-500 py-1">
            {loading ? 'Loading pages...' : 'No pages found yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {discoverPages.map((pg) => {
              const avatar = pg.avatar_path || pg.avatar_type || pg.avatar_url;
              const followers = Number(pg.followers ?? pg.followers_count ?? 0);
              return (
              <div
                key={pg.id}
                onClick={() => navigate(`/pages?id=${encodeURIComponent(pg.id)}`)}
                className="cursor-pointer flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white dark:hover:bg-white/[0.04] transition-colors"
              >
                <UserAvatar name={pg.name} avatarPath={avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                      {pg.name}
                    </span>
                    <VerifiedBadge
                      verified={Boolean(pg.is_verified)}
                      badgeType={pg.badge_type}
                      className="w-3.5 h-3.5"
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                    {pg.category || 'Page'} · {followers.toLocaleString()} followers
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-[#60A5FA] text-[11px] font-bold">
                  View
                </span>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Discover Groups */}
      <div className="bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-300 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Discover Groups
          </h3>
          <Link to="/groups" className="text-[11px] font-semibold text-[#7000FF] dark:text-purple-400 hover:underline">
            See all
          </Link>
        </div>

        {discoverGroups.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-zinc-500 py-1">
            {loading ? 'Loading groups...' : 'No groups found yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {discoverGroups.map((grp) => {
              const avatar = grp.avatar_path || grp.avatar_type || grp.avatar_url;
              const members = Number(grp.members_count ?? grp.members ?? 0);
              return (
              <div
                key={grp.id}
                onClick={() => navigate(`/groups?id=${encodeURIComponent(grp.id)}`)}
                className="cursor-pointer flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white dark:hover:bg-white/[0.04] transition-colors"
              >
                <UserAvatar name={grp.name} avatarPath={avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                      {grp.name}
                    </span>
                    <VerifiedBadge
                      verified={Boolean(grp.is_verified)}
                      badgeType={grp.badge_type}
                      className="w-3.5 h-3.5"
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                    {grp.category || 'Community'} · {members.toLocaleString()} members
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                  Join
                </span>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Discover People */}
      <div className="bg-gray-50 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
            Discover People
          </h3>
          <Link to="/explore" className="text-[11px] font-semibold text-[#7000FF] dark:text-purple-400 hover:underline inline-flex items-center gap-1">
            <Compass className="w-3 h-3" /> Explore
          </Link>
        </div>

        {discoverPeople.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-zinc-500 py-1">
            {loading ? 'Loading suggestions...' : 'No suggested users yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {discoverPeople.map((person) => (
              <div
                key={person.uid}
                className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white dark:hover:bg-white/[0.04] transition-colors"
              >
                <UserAvatar name={person.name} avatarPath={person.avatar_type} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                      {person.name}
                    </span>
                    <VerifiedBadge
                      verified={Boolean(person.verification_badge || person.is_verified)}
                      badgeType={person.badge_type}
                      className="w-3.5 h-3.5"
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                    @{person.handle}
                  </p>
                </div>
                <Link
                  to={`/@${person.handle}`}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#23252E] border border-gray-200 dark:border-transparent hover:bg-gray-100 dark:hover:bg-zinc-700 text-[11px] font-bold text-gray-800 dark:text-white"
                >
                  Profile
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Sync & Legal Links */}
      <div className="px-2 pb-2 text-[11px] text-gray-500 dark:text-zinc-500 flex flex-wrap items-center gap-2">
        <Link to="/legal/privacy" className="hover:text-gray-800 dark:hover:text-zinc-300">
          Privacy
        </Link>
        <span>·</span>
        <Link to="/legal/terms" className="hover:text-gray-800 dark:hover:text-zinc-300">
          Terms
        </Link>
        <span>·</span>
        <Link to="/support" className="hover:text-gray-800 dark:hover:text-zinc-300">
          Support
        </Link>
        <span>·</span>
        <span>AvSocial Web</span>
      </div>
    </aside>
  );
};
