import React, { useCallback, useEffect, useState } from 'react';
import { Check, Coins, Copy, Flame, Gift, RefreshCw, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  claimDailyQuestReward,
  fetchRewardDashboardState,
  fetchWalletFullState,
  redeemRewardSource,
  transferRewardsToWallet,
  type WalletDashboardData,
} from '../lib/economyService';

export const RewardsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [summary, setSummary] = useState<WalletDashboardData | null>(null);
  const [dashboardState, setDashboardState] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user?.handle) return;
    setLoading(true);
    try {
      const [walletRes, rewardState] = await Promise.all([
        fetchWalletFullState(user.handle),
        fetchRewardDashboardState(user.handle).catch(() => ({})),
      ]);
      setSummary(walletRes.summary);
      setDashboardState(rewardState);
    } finally {
      setLoading(false);
    }
  }, [user?.handle]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDailyQuest = async () => {
    if (!user?.handle) return;
    setBusy(true);
    setFeedback(null);
    try {
      const msg = await claimDailyQuestReward(user.handle);
      setFeedback({ type: 'success', text: msg });
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not claim daily reward.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRedeem = async (source: 'REFERRAL' | 'WATCH' | 'CHALLENGE') => {
    if (!user?.handle) return;
    setBusy(true);
    setFeedback(null);
    try {
      await redeemRewardSource(user.handle, source);
      setFeedback({ type: 'success', text: `Redeemed ${source.toLowerCase()} credits!` });
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Redemption failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransferAll = async () => {
    if (!user?.handle) return;
    setBusy(true);
    setFeedback(null);
    try {
      const msg = await transferRewardsToWallet(user.handle);
      setFeedback({ type: 'success', text: msg });
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Transfer failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const referralCode = String(dashboardState.referral_code || user?.handle || 'avsocial');
  const inviteLink = `${window.location.origin}/join?code=${encodeURIComponent(referralCode)}`;

  const copyInvite = async () => {
    await navigator.clipboard.writeText(inviteLink).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <Gift className="w-6 h-6 text-orange-500" /> Rewards &amp; Streaks
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Claim daily check-ins, redeem watch &amp; referral coins, and transfer to your wallet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="p-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-300 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Daily Quest Card */}
      <div className="bg-gradient-to-r from-[#7000FF] to-[#E1306C] rounded-3xl p-6 text-white flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-purple-100">
            <Flame className="w-4 h-4 text-amber-300" /> Daily Check-In Quest
          </div>
          <h2 className="text-xl font-black">
            Total Earned: {(summary?.total_earned_credits ?? 0).toLocaleString()} Coins
          </h2>
          <p className="text-xs text-purple-100">
            Streak: {Number(dashboardState.streak_days ?? 0)} days
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDailyQuest()}
          className="px-5 py-2.5 rounded-xl bg-white text-[#7000FF] text-xs font-black hover:bg-purple-50 disabled:opacity-50"
        >
          Claim Daily Reward
        </button>
      </div>

      {/* Reward Buckets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(
          [
            { label: 'Referral Coins', key: 'REFERRAL', amount: summary?.referral_credits ?? 0 },
            { label: 'Watch Coins', key: 'WATCH', amount: summary?.watch_credits ?? 0 },
            { label: 'Challenge Coins', key: 'CHALLENGE', amount: summary?.challenge_credits ?? 0 },
          ] as Array<{ label: string; key: 'REFERRAL' | 'WATCH' | 'CHALLENGE'; amount: number }>
        ).map((bucket) => (
          <div
            key={bucket.key}
            className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm"
          >
            <div>
              <p className="text-xs text-gray-500 dark:text-zinc-400">{bucket.label}</p>
              <p className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-1.5 mt-1">
                <Coins className="w-4 h-4 text-[#FFB800]" />
                {bucket.amount.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              disabled={busy || bucket.amount <= 0}
              onClick={() => void handleRedeem(bucket.key)}
              className="w-full py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white disabled:opacity-40"
            >
              Redeem
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <p className="text-sm font-bold text-gray-900 dark:text-white">
            Transfer Rewards to Central Wallet
          </p>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Sync redeemed reward credits into your withdrawable wallet balance.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleTransferAll()}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" /> Transfer Now
        </button>
      </div>

      {/* Referral Invite Box */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Invite Friends</h2>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Share your invite link or referral code <span className="font-mono font-bold">{referralCode}</span>:
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={inviteLink}
            className="flex-1 px-3.5 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs font-mono text-gray-700 dark:text-zinc-300"
          />
          <button
            type="button"
            onClick={() => void copyInvite()}
            className="px-4 py-2 rounded-xl bg-gray-900 dark:bg-[#23252E] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
