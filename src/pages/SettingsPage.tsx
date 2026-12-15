import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Bell,
  Check,
  Download,
  FileText,
  Globe,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  MonitorOff,
  Moon,
  Shield,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { fetchBlockedUsers, unblockUser } from '../lib/profileService';
import {
  signOutOtherSessions,
  updateAccountPrivacy,
  updateUserPassword,
} from '../lib/moderationService';
import { supabase } from '../lib/supabase';
import { UserAvatar, VerifiedBadge } from '../components/PrivateMedia';
import { BlockedUserItem } from '../types/avsocial';

const BROWSER_PIN_KEY = 'avsocial_browser_lock_pin';

export const SettingsPage: React.FC = () => {
  const { user, config, signOut, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();

  const [isPublic, setIsPublic] = useState<boolean>(user?.is_public ?? true);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [savedPin, setSavedPin] = useState<string>(
    () => window.localStorage.getItem(BROWSER_PIN_KEY) || ''
  );
  const [pinInput, setPinInput] = useState('');

  const [allowStorySharing, setAllowStorySharing] = useState<boolean>(
    user?.allow_story_sharing ?? true
  );
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    likes: user?.notification_settings?.likes ?? true,
    comments: user?.notification_settings?.comments ?? true,
    follows: user?.notification_settings?.follows ?? true,
    messages: user?.notification_settings?.messages ?? true,
  });
  const [dataRequests, setDataRequests] = useState<
    Array<{ id: string; request_type: string; status: string; created_at: string }>
  >([]);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsPublic(user?.is_public ?? true);
    setAllowStorySharing(user?.allow_story_sharing ?? true);
    setNotifPrefs({
      likes: user?.notification_settings?.likes ?? true,
      comments: user?.notification_settings?.comments ?? true,
      follows: user?.notification_settings?.follows ?? true,
      messages: user?.notification_settings?.messages ?? true,
    });
  }, [user?.allow_story_sharing, user?.is_public, user?.notification_settings]);

  const loadBlocked = useCallback(async () => {
    if (!user?.handle) return;
    setLoadingBlocked(true);
    try {
      const [list, reqRes] = await Promise.all([
        fetchBlockedUsers(user.handle),
        user.uid
          ? supabase
              .from('user_data_requests')
              .select('id, request_type, status, created_at')
              .eq('user_id', user.uid)
              .order('created_at', { ascending: false })
              .limit(10)
          : Promise.resolve({ data: [], error: null }),
      ]);
      setBlockedUsers(list);
      setDataRequests(
        (reqRes.data ?? []) as Array<{
          id: string;
          request_type: string;
          status: string;
          created_at: string;
        }>
      );
    } catch {
      // ignore non-fatal
    } finally {
      setLoadingBlocked(false);
    }
  }, [user?.handle, user?.uid]);

  useEffect(() => {
    void loadBlocked();
  }, [loadBlocked]);

  const handleToggleStorySharing = async () => {
    if (!user?.uid) return;
    const next = !allowStorySharing;
    setAllowStorySharing(next);
    try {
      const { error: err } = await supabase
        .from('app_users')
        .update({ allow_story_sharing: next })
        .eq('uid', user.uid);
      if (err) throw err;
      await refreshUser();
      setNotice(next ? 'Story sharing enabled.' : 'Story sharing disabled.');
    } catch (e) {
      setAllowStorySharing(!next);
      setError(e instanceof Error ? e.message : 'Failed to update story sharing.');
    }
  };

  const handleToggleNotifPref = async (key: 'likes' | 'comments' | 'follows' | 'messages') => {
    if (!user?.uid) return;
    const nextPrefs = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(nextPrefs);
    try {
      const { error: err } = await supabase
        .from('app_users')
        .update({ notification_settings: nextPrefs })
        .eq('uid', user.uid);
      if (err) throw err;
      await refreshUser();
      setNotice('Notification preferences updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update notification preferences.');
    }
  };

  const handleSubmitDataRequest = async (reqType: 'export_data' | 'delete_account') => {
    if (!user?.uid || !user?.handle) return;
    if (
      reqType === 'delete_account' &&
      !window.confirm(
        'Are you sure you want to submit an Account Deletion request? Admin will review and process your request.'
      )
    ) {
      return;
    }
    setSubmittingRequest(true);
    setError(null);
    setNotice(null);
    try {
      const { data, error: err } = await supabase
        .from('user_data_requests')
        .insert({
          user_id: user.uid,
          user_handle: user.handle,
          request_type: reqType,
          status: 'pending',
        })
        .select('id, request_type, status, created_at')
        .single();
      if (err) throw err;
      if (data) {
        setDataRequests((prev) => [
          data as { id: string; request_type: string; status: string; created_at: string },
          ...prev,
        ]);
      }
      setNotice(
        reqType === 'export_data'
          ? 'Data export request submitted!'
          : 'Account deletion request submitted.'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleTogglePrivacy = async () => {
    if (!user?.uid) return;
    const nextPublic = !isPublic;
    setSavingPrivacy(true);
    setError(null);
    setNotice(null);
    try {
      await updateAccountPrivacy(user.uid, nextPublic);
      setIsPublic(nextPublic);
      await refreshUser();
      setNotice(
        nextPublic
          ? 'Your profile is now Public.'
          : 'Your profile is now Private.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update privacy setting.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleUnblock = async (entry: BlockedUserItem) => {
    if (!user?.handle) return;
    setError(null);
    setNotice(null);
    try {
      await unblockUser({
        blockerHandle: user.handle,
        targetHandle: entry.targetHandle,
      });
      setBlockedUsers((prev) => prev.filter((item) => item.id !== entry.id));
      setNotice(`Unblocked @${entry.targetHandle}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unblock user.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await updateUserPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Account password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOutOthers = async () => {
    setError(null);
    setNotice(null);
    try {
      await signOutOtherSessions();
      setNotice('Signed out from all other devices and browsers.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out other sessions.');
    }
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      setError('Security PIN must be 4 to 6 digits.');
      return;
    }
    window.localStorage.setItem(BROWSER_PIN_KEY, cleaned);
    setSavedPin(cleaned);
    setPinInput('');
    setError(null);
    setNotice('Browser security PIN saved locally.');
  };

  const handleClearPin = () => {
    window.localStorage.removeItem(BROWSER_PIN_KEY);
    setSavedPin('');
    setNotice('Browser security PIN removed.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-gray-900 dark:text-white">
          Settings, Privacy &amp; Security
        </h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
          Manage appearance, privacy visibility, blocked users, password, sessions, and safety center.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Appearance / Theme Switcher */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Appearance</h2>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Choose your preferred AvSocial Web theme. Saved automatically on this browser.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`text-left p-4 rounded-2xl border-2 transition-all flex items-start justify-between gap-3 ${
              theme === 'light'
                ? 'border-[#7000FF] bg-purple-50/70 dark:bg-purple-500/10'
                : 'border-gray-200 dark:border-[#2D303A] bg-gray-50 dark:bg-[#0F1014] hover:border-gray-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">Light Mode</div>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  Clean bright background (Default)
                </p>
              </div>
            </div>
            {theme === 'light' && (
              <span className="w-5 h-5 rounded-full bg-[#7000FF] text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`text-left p-4 rounded-2xl border-2 transition-all flex items-start justify-between gap-3 ${
              theme === 'dark'
                ? 'border-[#7000FF] bg-purple-50/70 dark:bg-purple-500/10'
                : 'border-gray-200 dark:border-[#2D303A] bg-gray-50 dark:bg-[#0F1014] hover:border-gray-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-zinc-800 text-purple-300 flex items-center justify-center shrink-0">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-gray-900 dark:text-white">Dark Mode</div>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  Low-light sleek dark interface
                </p>
              </div>
            </div>
            {theme === 'dark' && (
              <span className="w-5 h-5 rounded-full bg-[#7000FF] text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" />
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Account Summary */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Account</h2>
        <div className="flex flex-wrap items-center gap-3.5">
          <UserAvatar name={user?.name} avatarPath={user?.avatar_type} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold text-gray-900 dark:text-white truncate">
                {user?.name || 'AvSocial User'}
              </span>
              <VerifiedBadge
                verified={Boolean(user?.verification_badge || user?.is_verified)}
                badgeType={user?.badge_type}
              />
            </div>
            <p className="text-xs text-gray-500 dark:text-zinc-400">@{user?.handle}</p>
            {(user?.email || user?.phone) && (
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                {user?.email || user?.phone}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/moderation"
              className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white hover:bg-gray-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Safety Center
            </Link>
            <Link
              to="/dashboard"
              className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white hover:bg-gray-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Dashboard
            </Link>
          </div>
        </div>
      </div>

      {/* Privacy & Account Visibility */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            {isPublic ? <Globe className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">
              {isPublic ? 'Public Account' : 'Private Account'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
              {isPublic
                ? 'Anyone on AvSocial can discover your profile and public posts.'
                : 'Limit profile discovery; synced across Android and Web.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={savingPrivacy}
          onClick={() => void handleTogglePrivacy()}
          className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 ${
            isPublic
              ? 'bg-gray-100 dark:bg-[#23252E] text-gray-800 dark:text-white'
              : 'bg-[#7000FF] text-white'
          }`}
        >
          {savingPrivacy ? 'Saving...' : isPublic ? 'Switch to Private' : 'Switch to Public'}
        </button>
      </div>

      {/* Story Sharing & Notification Preferences */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-[#2D303A]">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">
              Story Resharing
            </h2>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              Allow people to mention or share your stories in chats.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleStorySharing()}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
              allowStorySharing
                ? 'bg-[#7000FF] text-white'
                : 'bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-300'
            }`}
          >
            {allowStorySharing ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-purple-600 dark:text-purple-400" /> Notification Preferences
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { key: 'likes', label: 'Likes & Reactions' },
                { key: 'comments', label: 'Comments' },
                { key: 'follows', label: 'New Followers' },
                { key: 'messages', label: 'Direct Messages' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => void handleToggleNotifPref(item.key)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  notifPrefs[item.key]
                    ? 'bg-purple-50 dark:bg-purple-500/15 border-purple-300 dark:border-purple-500/40 text-purple-900 dark:text-purple-200'
                    : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-500 dark:text-zinc-400'
                }`}
              >
                <div className="text-xs font-bold">{item.label}</div>
                <div className="text-[10px] font-semibold mt-0.5">
                  {notifPrefs[item.key] ? 'ON' : 'OFF'}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Blocked Accounts */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-500" />
            Blocked Accounts ({blockedUsers.length})
          </h2>
          {loadingBlocked && <span className="text-[11px] text-gray-400">Syncing...</span>}
        </div>

        {blockedUsers.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            You haven&apos;t blocked anyone. Blocked accounts from Android &amp; Web appear here.
          </p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-[#2D303A]">
            {blockedUsers.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar name={b.targetName} avatarPath={b.targetAvatar} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
                      {b.targetName || b.targetHandle}
                    </div>
                    <div className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                      @{b.targetHandle} · {b.blockType}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUnblock(b)}
                  className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white hover:bg-gray-200 dark:hover:bg-zinc-700"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Password & Security */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-5 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          Password &amp; Session Security
        </h2>

        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
              Confirm Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2 rounded-xl bg-[#7000FF] text-white text-xs font-bold disabled:opacity-50"
          >
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        <div className="pt-3 border-t border-gray-200 dark:border-[#2D303A] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-gray-900 dark:text-white">
              Local Browser PIN {savedPin ? '(Enabled)' : '(Off)'}
            </div>
            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
              Optional 4-6 digit PIN saved in this browser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <form onSubmit={handleSavePin} className="flex items-center gap-2">
              <input
                type="password"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="4-6 digits"
                className="w-28 px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white"
              >
                Save PIN
              </button>
            </form>
            {savedPin && (
              <button
                type="button"
                onClick={handleClearPin}
                className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 text-xs font-bold text-red-600 dark:text-red-300"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-gray-200 dark:border-[#2D303A] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-gray-900 dark:text-white">
              Active Sessions
            </div>
            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
              Sign out from all other devices except this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOutOthers()}
            className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
          >
            <MonitorOff className="w-3.5 h-3.5" /> Sign Out Other Devices
          </button>
        </div>
      </div>

      {/* Data Export & Account Deletion */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">
            Your Data &amp; Account Ownership
          </h2>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Download an archive of your AvSocial activity or request permanent account deletion.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={submittingRequest}
            onClick={() => void handleSubmitDataRequest('export_data')}
            className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-sky-500" /> Request Data Export
          </button>
          <button
            type="button"
            disabled={submittingRequest}
            onClick={() => void handleSubmitDataRequest('delete_account')}
            className="px-4 py-2 rounded-xl bg-red-50 dark:bg-red-500/10 text-xs font-bold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Request Account Deletion
          </button>
        </div>
        {dataRequests.length > 0 && (
          <div className="pt-2 border-t border-gray-100 dark:border-[#2D303A] space-y-1.5">
            <p className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase">
              Recent Privacy Requests
            </p>
            {dataRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between text-xs py-1 text-gray-700 dark:text-zinc-300"
              >
                <span>
                  {req.request_type === 'export_data' ? 'Data Export Archive' : 'Account Deletion'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold uppercase">
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Legal & Session */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
        <Link
          to="/legal/privacy"
          className="px-5 py-3.5 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-white/[0.03]"
        >
          <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span className="text-sm font-semibold text-gray-900 dark:text-white">Privacy Policy</span>
        </Link>
        <Link
          to="/legal/terms"
          className="px-5 py-3.5 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-white/[0.03]"
        >
          <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span className="text-sm font-semibold text-gray-900 dark:text-white">Terms of Service</span>
        </Link>
        <Link
          to="/support"
          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50 dark:hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3">
            <HelpCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-sm font-semibold text-gray-900 dark:text-white">Help &amp; Support</span>
          </span>
          <span className="text-xs text-gray-500 dark:text-zinc-400">
            {config.website.support_email}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full px-5 py-3.5 flex items-center gap-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 text-left"
        >
          <LogOut className="w-4 h-4" />
          <span className="text-sm font-bold">Sign Out</span>
        </button>
      </div>
    </div>
  );
};
