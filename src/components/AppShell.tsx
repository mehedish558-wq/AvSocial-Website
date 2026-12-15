import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Coins,
  Compass,
  Film,
  Flag,
  Gem,
  Home,
  LogOut,
  Megaphone,
  MessageCircle,
  Moon,
  Plus,
  Radio,
  Search,
  Settings,
  Sun,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserAvatar, VerifiedBadge } from './PrivateMedia';
import { RightDiscoveryRail } from './RightDiscoveryRail';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  hidden?: boolean;
}

const HalfLinesDashboardIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="4" y1="6.5" x2="13" y2="6.5" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="17.5" x2="13" y2="17.5" />
  </svg>
);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, activePage, wallet, config, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isMessagesRoute = location.pathname.startsWith('/messages');
  const [searchQuery, setSearchQuery] = useState('');
  const [dismissedPopupId, setDismissedPopupId] = useState<string | null>(null);

  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingHandle = activePage
    ? activePage.handle || activePage.id
    : user?.handle || 'user';
  const actingAvatar = activePage ? activePage.avatar_url : user?.avatar_type;
  const actingVerified = activePage
    ? Boolean(activePage.is_verified)
    : Boolean(user?.verification_badge || user?.is_verified);
  const actingBadgeType = activePage ? activePage.badge_type : user?.badge_type;

  const coinBalance = wallet?.withdrawable_credits ?? wallet?.total_credits ?? 0;

  const bannerAnnouncement = config.announcements.find((a) => a.is_active && !a.is_popup_modal);
  const popupAnnouncement = config.announcements.find(
    (a) => a.is_active && a.is_popup_modal && a.id !== dismissedPopupId
  );

  const navItems: NavItem[] = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Explore', to: '/explore', icon: Compass },
    { label: 'Reels', to: '/reels', icon: Film, hidden: !config.app.enable_reels },
    { label: 'Messages', to: '/messages', icon: MessageCircle, hidden: !config.app.enable_chat },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'Pages', to: '/pages', icon: Flag },
    { label: 'Groups', to: '/groups', icon: Users },
    { label: 'Live Streams', to: '/live', icon: Radio, hidden: !config.app.enable_live_streaming },
    { label: 'Wallet', to: '/wallet', icon: Wallet, hidden: !config.app.enable_monetization },
    { label: 'Monetization', to: '/monetization', icon: Gem, hidden: !config.app.enable_monetization },
    { label: 'Profile', to: `/@${actingHandle}`, icon: User },
    { label: 'Settings', to: '/settings', icon: Settings },
  ].filter((item) => !item.hidden);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#111827] dark:bg-[#0F1014] dark:text-gray-100 flex flex-col">
      {/* Admin System Announcement Banner */}
      {bannerAnnouncement && (
        <div className="bg-gradient-to-r from-[#7000FF]/15 via-[#833AB4]/15 to-[#E1306C]/15 dark:from-[#7000FF]/25 dark:via-[#833AB4]/25 dark:to-[#E1306C]/25 border-b border-purple-300 dark:border-purple-500/30 px-4 py-2 text-xs flex items-center justify-center gap-2 text-purple-950 dark:text-purple-100">
          <Megaphone className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 shrink-0" />
          <span className="font-medium truncate">{bannerAnnouncement.message}</span>
          {bannerAnnouncement.action_url && (
            <a
              href={bannerAnnouncement.action_url}
              target="_blank"
              rel="noreferrer"
              className="underline font-bold shrink-0"
            >
              View
            </a>
          )}
        </div>
      )}

      {/* Popup Modal Announcement */}
      {popupAnnouncement && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-bold text-sm">
                <Megaphone className="w-4 h-4" />
                <span>{popupAnnouncement.title || 'Announcement'}</span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedPopupId(popupAnnouncement.id)}
                className="text-gray-400 hover:text-gray-700 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-gray-700 dark:text-zinc-200 leading-relaxed">
              {popupAnnouncement.message}
            </p>
            <div className="flex justify-end gap-2">
              {popupAnnouncement.action_url && (
                <a
                  href={popupAnnouncement.action_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
                >
                  Open Link
                </a>
              )}
              <button
                type="button"
                onClick={() => setDismissedPopupId(popupAnnouncement.id)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-zinc-200 hover:bg-gray-200 dark:hover:bg-zinc-700"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex w-full min-w-0">
        {/* Left Navigation Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-[#0F1014] border-r border-gray-200 dark:border-[#2D303A] py-4 sticky top-0 h-screen justify-between transition-all duration-200 ${
            isMessagesRoute
              ? 'w-20 px-2.5 items-center'
              : 'w-64 xl:w-[272px] 2xl:w-[290px] px-4'
          }`}
        >
          <div className="space-y-3 overflow-y-auto w-full">
            {/* Top Header: Half-cut 3-line Dashboard Icon + Bold Italic A + Script vSocial */}
            <div className={`px-1 ${isMessagesRoute ? 'flex flex-col items-center' : ''}`}>
              <div
                className={`flex items-center gap-2.5 ${
                  isMessagesRoute ? 'justify-center px-0' : ''
                }`}
              >
                <Link
                  to="/dashboard"
                  title="Open Dashboard"
                  className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] flex items-center justify-center text-gray-900 dark:text-white hover:border-[#7000FF] shrink-0"
                >
                  <HalfLinesDashboardIcon className="w-5 h-5" />
                </Link>
                {!isMessagesRoute && (
                  <Link
                    to="/"
                    title="AvSocial Home"
                    className="inline-flex items-baseline text-gray-900 dark:text-white pr-1 whitespace-nowrap"
                  >
                    <span className="font-sans italic font-black text-[27px] leading-none -mr-0.5 tracking-tight">
                      A
                    </span>
                    <span className="font-brand-script text-[26px] leading-snug">vSocial</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Compact Menu List with Larger Icons */}
            <nav className="space-y-0.5 pt-1 border-t border-gray-100 dark:border-[#2D303A]/70">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={item.label}
                    className={({ isActive }) =>
                      `flex items-center rounded-xl font-semibold transition-colors ${
                        isMessagesRoute
                          ? 'justify-center p-2.5'
                          : 'gap-3 px-2.5 py-1.5 text-[13px]'
                      } ${
                        isActive
                          ? 'bg-purple-50 text-[#7000FF] border border-purple-200 dark:bg-[#23252E] dark:text-white dark:border-[#2D303A]'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.04]'
                      }`
                    }
                  >
                    <Icon
                      className={`${
                        isMessagesRoute ? 'w-6 h-6' : 'w-5 h-5'
                      } shrink-0`}
                    />
                    {!isMessagesRoute && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Short Logout Button at Bottom */}
          <div className="pt-2 border-t border-gray-100 dark:border-[#2D303A]/70 w-full flex justify-start">
            <button
              type="button"
              onClick={() => void signOut()}
              title="Logout"
              className={`font-bold text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 inline-flex items-center justify-center transition-colors ${
                isMessagesRoute ? 'w-11 h-11 rounded-xl' : 'px-3.5 py-2 rounded-xl gap-2'
              }`}
            >
              <LogOut className={isMessagesRoute ? 'w-5 h-5' : 'w-4 h-4'} />
              {!isMessagesRoute && <span>Logout</span>}
            </button>
          </div>
        </aside>

        {/* Center Column */}
        <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
          {/* Top Header */}
          <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0F1014]/90 backdrop-blur-md border-b border-gray-200 dark:border-[#2D303A] px-4 lg:px-6 py-2.5 flex items-center gap-3">
            <Link to="/" className="md:hidden flex items-center shrink-0 text-gray-900 dark:text-white">
              <span className="inline-flex items-baseline whitespace-nowrap">
                <span className="font-sans italic font-black text-[23px] leading-none -mr-0.5">A</span>
                <span className="font-brand-script text-[22px] leading-snug">vSocial</span>
              </span>
            </Link>

            <form onSubmit={handleSearch} className="flex-1 max-w-xl relative">
              <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search AvSocial..."
                className="w-full pl-9 pr-4 py-2 bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-full text-xs text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
              />
            </form>

            {/* Right-aligned Topbar Actions & Elongated Profile Pill */}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white text-xs font-extrabold inline-flex items-center justify-center shadow-sm hover:opacity-95 shrink-0"
              >
                +Create
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                className="p-2 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              {config.app.enable_chat && (
                <button
                  type="button"
                  onClick={() => navigate('/messages')}
                  title="Messages"
                  className="p-2 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
                >
                  <MessageCircle className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                title="Notifications"
                className="p-2 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
              >
                <Bell className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                title="Dashboard"
                className="md:hidden p-2 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white"
              >
                <HalfLinesDashboardIcon className="w-4 h-4" />
              </button>
              {config.app.enable_monetization && (
                <button
                  type="button"
                  onClick={() => navigate('/wallet')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-900 dark:text-white hover:border-[#FFB800]/60"
                >
                  <Coins className="w-3.5 h-3.5 text-[#FFB800]" />
                  <span>{coinBalance.toLocaleString()}</span>
                </button>
              )}

              {/* Elongated Profile Chip in Topbar */}
              <button
                type="button"
                onClick={() => navigate(`/@${actingHandle}`)}
                title={`@${actingHandle}`}
                className="flex items-center gap-2 sm:pl-1.5 sm:pr-3.5 sm:py-1 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 transition-colors"
              >
                <UserAvatar name={actingName} avatarPath={actingAvatar} size="sm" />
                <div className="hidden lg:flex flex-col items-start min-w-0 max-w-[140px]">
                  <div className="flex items-center gap-1 max-w-full">
                    <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                      {actingName}
                    </span>
                    <VerifiedBadge
                      verified={actingVerified}
                      badgeType={actingBadgeType}
                      className="w-3 h-3 shrink-0"
                    />
                  </div>
                  <span className="text-[10px] text-gray-500 dark:text-zinc-400 truncate max-w-full">
                    @{actingHandle}
                  </span>
                </div>
              </button>
            </div>
          </header>

          {/* Body: Center Content + Right Discovery Rail underneath full-width Topbar */}
          <div className="flex-1 flex min-w-0">
            {/* Center Feed / Page Area */}
            <main
              className={
                isMessagesRoute
                  ? 'flex-1 w-full min-w-0 px-2 sm:px-3 lg:px-4 py-3'
                  : 'flex-1 w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5'
              }
            >
              {children}
            </main>

            {/* Right Discovery Rail (Flush Right, sitting cleanly below the top-right bar) */}
            <RightDiscoveryRail />
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0F1014]/95 backdrop-blur-md border-t border-gray-200 dark:border-[#2D303A] flex items-center justify-around py-2 px-1">
        {[
          { label: 'Home', to: '/', icon: Home },
          { label: 'Explore', to: '/explore', icon: Compass },
          { label: 'Create', to: '/create', icon: Plus },
          { label: 'Reels', to: '/reels', icon: Film },
          { label: 'Dashboard', to: '/dashboard', icon: HalfLinesDashboardIcon },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
                  isActive ? 'text-[#7000FF] dark:text-white' : 'text-gray-500 dark:text-zinc-500'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
