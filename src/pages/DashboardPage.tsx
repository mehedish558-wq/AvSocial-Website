import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bell,
  Bookmark,
  ChevronRight,
  Coins,
  Compass,
  CreditCard,
  FileText,
  Film,
  Flag,
  Gem,
  HelpCircle,
  History,
  LogOut,
  MessageCircle,
  Moon,
  Phone,
  PlusCircle,
  Radio,
  Repeat,
  Settings,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserAvatar, VerifiedBadge } from '../components/PrivateMedia';

interface ShortcutItem {
  title: string;
  subtitle: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  badgeText?: string;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, ownedPages, activePage, setActivePage, wallet, config, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const coinBalance = wallet?.withdrawable_credits ?? wallet?.total_credits ?? 0;

  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingHandle = activePage
    ? activePage.handle || activePage.id
    : user?.handle || 'user';
  const actingAvatar = activePage ? activePage.avatar_url : user?.avatar_type;
  const actingVerified = activePage
    ? Boolean(activePage.is_verified)
    : Boolean(user?.verification_badge || user?.is_verified);
  const actingBadgeType = activePage ? activePage.badge_type : user?.badge_type;

  const shortcuts: ShortcutItem[] = [
    {
      title: 'Pages',
      subtitle: 'Explore & create',
      to: '/pages',
      icon: Flag,
      colorClass: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    },
    {
      title: 'Groups',
      subtitle: 'Communities',
      to: '/groups',
      icon: Users,
      colorClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    },
    {
      title: 'Live Streams',
      subtitle: config.app.enable_live_streaming ? 'Watch & go live' : 'Paused by admin',
      to: '/live',
      icon: Radio,
      colorClass: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
    },
    ...(!activePage
      ? [
          {
            title: 'Badge',
            subtitle: actingVerified ? 'Verified active' : 'Get verified',
            to: '/verification',
            icon: BadgeCheck,
            colorClass: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
            badgeText: actingVerified ? 'ACTIVE' : undefined,
          },
        ]
      : []),
    {
      title: 'Saved',
      subtitle: 'Bookmarked posts',
      to: '/profile/saved',
      icon: Bookmark,
      colorClass: 'bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400',
    },
    {
      title: 'Reels',
      subtitle: config.app.enable_reels ? 'Short videos' : 'Paused by admin',
      to: '/reels',
      icon: Film,
      colorClass: 'bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400',
    },
    ...(!activePage
      ? [
          {
            title: 'Friends',
            subtitle: 'Connections',
            to: '/profile/friends',
            icon: Users,
            colorClass: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
          },
          {
            title: 'Wallet',
            subtitle: `${coinBalance.toLocaleString()} coins`,
            to: '/wallet',
            icon: Coins,
            colorClass: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-[#FFB800]',
          },
          {
            title: 'Rewards',
            subtitle: 'Daily streaks',
            to: '/rewards',
            icon: Coins,
            colorClass: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
          },
        ]
      : []),
    {
      title: 'Monetization',
      subtitle: activePage ? `Page: ${activePage.name}` : 'Creator payouts',
      to: '/monetization',
      icon: Gem,
      colorClass: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400',
      badgeText: activePage ? 'PAGE' : undefined,
    },
    {
      title: 'Messages',
      subtitle: config.app.enable_chat ? 'Direct inbox' : 'Paused by admin',
      to: '/messages',
      icon: MessageCircle,
      colorClass: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
    },
    {
      title: 'Notifications',
      subtitle: 'Activity & alerts',
      to: '/notifications',
      icon: Bell,
      colorClass: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400',
    },
    {
      title: 'Reposts',
      subtitle: 'Shared posts',
      to: '/profile/reposts',
      icon: Repeat,
      colorClass: 'bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400',
    },
    {
      title: 'Story Archive',
      subtitle: 'Past moments',
      to: '/profile/story-archive',
      icon: History,
      colorClass: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
    },
    {
      title: 'Activity Log',
      subtitle: 'Posts, reels & history',
      to: '/profile/activity-log',
      icon: History,
      colorClass: 'bg-teal-100 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400',
    },
    {
      title: 'Explore',
      subtitle: 'Trending & search',
      to: '/explore',
      icon: Compass,
      colorClass: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
    },
    {
      title: 'Create',
      subtitle: 'Post, Story, Reel',
      to: '/create',
      icon: PlusCircle,
      colorClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    },
  ];

  const accountLinks = [
    { title: 'Personal ID', subtitle: 'Digital identity card & verification', to: '/personal-id', icon: CreditCard },
    { title: 'Advance Number', subtitle: 'Virtual phone & OTP number service', to: '/advance-number', icon: Phone },
    { title: 'Settings & Privacy', subtitle: 'Theme, account, password & blocked users', to: '/settings', icon: Settings },
    { title: 'Moderation Center', subtitle: 'Safety status & reports', to: '/moderation', icon: Shield },
    {
      title: 'Help & Support',
      subtitle: config.website.support_email,
      to: '/support',
      icon: HelpCircle,
    },
    {
      title: 'Privacy Policy & Terms',
      subtitle: 'Synced live from AvSocial Admin',
      to: '/legal/privacy',
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
            Quick access to all AvSocial features, creator tools, pages, wallet &amp; settings.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-2 shadow-sm"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-3.5 h-3.5 text-purple-600" /> Dark Mode
            </>
          ) : (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" /> Light Mode
            </>
          )}
        </button>
      </div>

      {/* Acting Profile / Page Card */}
      <div
        onClick={() => navigate(activePage ? `/pages` : `/@${actingHandle}`)}
        className="cursor-pointer bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 dark:hover:border-purple-500/50 rounded-2xl p-4 flex items-center gap-4 transition-colors shadow-sm"
      >
        <UserAvatar name={actingName} avatarPath={actingAvatar} size="lg" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-gray-900 dark:text-white truncate">
              {actingName}
            </span>
            <VerifiedBadge verified={actingVerified} badgeType={actingBadgeType} />
            {activePage && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300">
                PAGE
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-zinc-400 truncate">
            See {activePage ? 'page' : 'your'} profile · @{actingHandle}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-400 dark:text-zinc-500" />
      </div>

      {/* Owned Pages Switcher */}
      {ownedPages.length > 0 && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
              Switch Identity ({ownedPages.length} Pages)
            </h2>
            {activePage && (
              <button
                type="button"
                onClick={() => setActivePage(null)}
                className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
              >
                Switch back to @{user?.handle}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActivePage(null)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                !activePage
                  ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white border-transparent'
                  : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:border-gray-300 dark:hover:border-zinc-500'
              }`}
            >
              Personal (@{user?.handle})
            </button>
            {ownedPages.map((pg) => {
              const selected = activePage?.id === pg.id;
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => setActivePage(pg)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    selected
                      ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white border-transparent'
                      : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:border-gray-300 dark:hover:border-zinc-500'
                  }`}
                >
                  {pg.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Shortcuts Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => navigate(item.to)}
              className="text-left bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 dark:hover:border-purple-500/40 rounded-2xl p-4 space-y-2.5 transition-all hover:-translate-y-0.5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.colorClass}`}>
                  <Icon className="w-5 h-5" />
                </div>
                {item.badgeText && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300">
                    {item.badgeText}
                  </span>
                )}
              </div>
              <div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">{item.title}</div>
                <div className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                  {item.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Identity, Settings, Legal & Logout */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
        {accountLinks.map((link) => {
          const Icon = link.icon;
          return (
            <button
              key={link.title}
              type="button"
              onClick={() => navigate(link.to)}
              className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-gray-50 dark:hover:bg-white/[0.03] transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] flex items-center justify-center text-gray-700 dark:text-zinc-300">
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-gray-900 dark:text-white">
                  {link.title}
                </div>
                <div className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                  {link.subtitle}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-400 dark:text-zinc-500" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors text-left text-red-600 dark:text-red-400"
        >
          <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 flex items-center justify-center">
            <LogOut className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-bold">Sign Out</div>
            <div className="text-xs text-red-500/80 dark:text-red-400/80">
              Log out of your AvSocial Web session
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
