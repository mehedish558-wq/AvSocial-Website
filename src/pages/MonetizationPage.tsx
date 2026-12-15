import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  FileText,
  Film,
  Gem,
  Lock,
  RefreshCw,
  Send,
  TrendingUp,
  Video,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  applyForMonetization,
  fetchMonetizationStatus,
  requestCreatorPayout,
  transferMonetizationToWallet,
  type MonetizationStatusData,
} from '../lib/economyService';

type TimeWindow = '24H' | '7D' | '1M' | '12M' | 'ALL';

const TIME_WINDOWS: Array<{ id: TimeWindow; label: string; ms: number | null }> = [
  { id: '24H', label: 'Last 24 Hours', ms: 24 * 60 * 60 * 1000 },
  { id: '7D', label: 'Last 7 Days', ms: 7 * 24 * 60 * 60 * 1000 },
  { id: '1M', label: 'Last 1 Month', ms: 30 * 24 * 60 * 60 * 1000 },
  { id: '12M', label: 'Last 12 Months', ms: 365 * 24 * 60 * 60 * 1000 },
  { id: 'ALL', label: 'All Time', ms: null },
];

function formatWatchTime(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0m';
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const MonetizationPage: React.FC = () => {
  const { user, activePage, config, refreshUser } = useAuth();
  const [status, setStatus] = useState<MonetizationStatusData | null>(null);
  const [loading, setLoading] = useState(true);

  const [timeWindow, setTimeWindow] = useState<TimeWindow>('7D');
  const [contentFilter, setContentFilter] = useState<'ALL' | 'POST' | 'VIDEO' | 'REEL'>('ALL');
  const [showApplyForm, setShowApplyForm] = useState(false);

  const [channel, setChannel] = useState('');
  const [note, setNote] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('bKash');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutCredits, setPayoutCredits] = useState('2000');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const targetPageHandle = activePage?.handle || undefined;
  const effectiveHandle = targetPageHandle || user?.handle || '';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMonetizationStatus(targetPageHandle, user?.handle);
      setStatus(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load monetization status.',
      });
    } finally {
      setLoading(false);
    }
  }, [targetPageHandle, user?.handle]);

  useEffect(() => {
    void load();
  }, [load]);

  const insights = useMemo(() => {
    const allItems = status?.content_metrics ?? [];
    const windowDef = TIME_WINDOWS.find((w) => w.id === timeWindow);
    const cutoff = windowDef?.ms ? Date.now() - windowDef.ms : 0;

    const timeFiltered = cutoff
      ? allItems.filter((item) => item.timestampMs >= cutoff)
      : allItems;

    const typeFiltered =
      contentFilter === 'ALL'
        ? timeFiltered
        : timeFiltered.filter((item) => item.type === contentFilter);

    const totalReach = typeFiltered.reduce((acc, i) => acc + i.reach, 0);
    const totalViews = typeFiltered.reduce((acc, i) => acc + i.views, 0);
    const totalWatchSeconds = typeFiltered.reduce((acc, i) => acc + i.watchSeconds, 0);
    const totalLikes = typeFiltered.reduce((acc, i) => acc + i.likes, 0);
    const totalComments = typeFiltered.reduce((acc, i) => acc + i.comments, 0);
    const totalShares = typeFiltered.reduce((acc, i) => acc + i.shares, 0);
    const engagementSum = totalLikes + totalComments + totalShares;
    const engagementRate =
      totalReach > 0 ? Number(((engagementSum / totalReach) * 100).toFixed(2)) : 0;

    const postsCount = timeFiltered.filter((i) => i.type === 'POST').length;
    const videosCount = timeFiltered.filter((i) => i.type === 'VIDEO').length;
    const reelsCount = timeFiltered.filter((i) => i.type === 'REEL').length;

    return {
      items: typeFiltered,
      totalReach,
      totalViews,
      totalWatchSeconds,
      totalLikes,
      totalComments,
      totalShares,
      engagementSum,
      engagementRate,
      postsCount,
      videosCount,
      reelsCount,
    };
  }, [contentFilter, status?.content_metrics, timeWindow]);

  if (!config.app.enable_monetization) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
        <Gem className="w-8 h-8 text-cyan-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Monetization Paused</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Creator monetization is currently disabled by administrator.
        </p>
      </div>
    );
  }

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!status || !effectiveHandle || !status.eligible) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const msg = await applyForMonetization({
        userHandle: effectiveHandle,
        followers: status.followers,
        views: status.views,
        channel: channel || (activePage ? activePage.name : user?.name || ''),
        note,
      });
      setFeedback({ type: 'success', text: msg });
      setShowApplyForm(false);
      await load();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Application failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferToWallet = async () => {
    if (!user?.handle) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const msg = await transferMonetizationToWallet(user.handle);
      setFeedback({ type: 'success', text: msg });
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Transfer failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveHandle || !status) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const msg = await requestCreatorPayout({
        userHandle: effectiveHandle,
        method: payoutMethod,
        accountNumber: payoutAccount,
        credits: Number(payoutCredits) || 0,
        creditsPerDollar: status.credits_per_dollar,
        usdToBdt: status.usd_to_bdt,
      });
      setFeedback({ type: 'success', text: msg });
      setPayoutAccount('');
      await load();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Payout request failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const followersPct = status
    ? Math.min(100, Math.round((status.followers / Math.max(1, status.min_followers)) * 100))
    : 0;
  const viewsPct = status
    ? Math.min(100, Math.round((status.views / Math.max(1, status.min_views)) * 100))
    : 0;
  const isApproved = status?.application_status === 'APPROVED';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <Gem className="w-6 h-6 text-cyan-500" /> Creator Monetization &amp; Insights
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            {activePage
              ? `Managing monetization for Page: ${activePage.name}`
              : `Reach, views, watch time & monetization for @${user?.handle}`}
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

      {loading && !status ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading monetization &amp; creator analytics...
        </div>
      ) : status ? (
        <>
          {/* 1. Earnings Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                label: 'Available Balance',
                val: `$${status.approved_earnings_usd.toFixed(2)}`,
                sub: `৳${(status.approved_earnings_usd * status.usd_to_bdt).toFixed(0)} BDT`,
                tint: 'text-emerald-600 dark:text-emerald-400',
              },
              {
                label: 'Pending Payouts',
                val: `$${status.pending_earnings_usd.toFixed(2)}`,
                sub: `${status.creator_share_pct}% creator revenue share`,
                tint: 'text-amber-600 dark:text-amber-400',
              },
              {
                label: 'Total Paid Out',
                val: `$${status.total_paid_usd.toFixed(2)}`,
                sub: `Min payout $${status.min_withdrawal_usd}`,
                tint: 'text-purple-600 dark:text-purple-400',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 shadow-sm"
              >
                <p className="text-xs text-gray-500 dark:text-zinc-400">{card.label}</p>
                <p className={`text-2xl font-black mt-1 ${card.tint}`}>{card.val}</p>
                <p className="text-[11px] text-gray-400 dark:text-zinc-500 mt-0.5">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* 2. Creator Insights: Reach, Views, Watch Time, Engagement with Time Filters */}
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  Creator Reach &amp; Engagement Insights
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5">
                  Track reach, views, watch time &amp; engagement by date range.
                </p>
              </div>

              {/* Time Window Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {TIME_WINDOWS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setTimeWindow(w.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      timeWindow === w.id
                        ? 'bg-[#7000FF] text-white border-[#7000FF]'
                        : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-300'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Key Insight Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A]">
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400">
                  <span>Reach</span>
                  <TrendingUp className="w-3.5 h-3.5 text-sky-500" />
                </div>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-1">
                  {insights.totalReach.toLocaleString()}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A]">
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400">
                  <span>Views</span>
                  <Eye className="w-3.5 h-3.5 text-purple-500" />
                </div>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-1">
                  {insights.totalViews.toLocaleString()}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A]">
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400">
                  <span>Watch Time</span>
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <p className="text-xl font-black text-gray-900 dark:text-white mt-1">
                  {formatWatchTime(insights.totalWatchSeconds)}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A]">
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-zinc-400">
                  <span>Engagement</span>
                  <Activity className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {insights.engagementRate}%{' '}
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-zinc-400">
                    ({insights.engagementSum})
                  </span>
                </p>
              </div>
            </div>

            {/* Content Format Summary + Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-[#2D303A]">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'ALL', label: `All Content (${insights.postsCount + insights.videosCount + insights.reelsCount})`, icon: BarChart3 },
                    { id: 'POST', label: `Posts (${insights.postsCount})`, icon: FileText },
                    { id: 'VIDEO', label: `Videos (${insights.videosCount})`, icon: Video },
                    { id: 'REEL', label: `Reels (${insights.reelsCount})`, icon: Film },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setContentFilter(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border ${
                        contentFilter === t.id
                          ? 'bg-gray-900 text-white border-gray-900 dark:bg-[#23252E]'
                          : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-gray-500 dark:text-zinc-400">
                {insights.totalLikes} likes · {insights.totalComments} comments ·{' '}
                {insights.totalShares} shares
              </span>
            </div>

            {/* Per-Content Breakdown List */}
            {insights.items.length > 0 ? (
              <div className="divide-y divide-gray-100 dark:divide-[#2D303A] max-h-60 overflow-y-auto">
                {insights.items.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold text-gray-700 dark:text-zinc-300">
                          {item.type}
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white truncate">
                          {item.title}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 text-[11px] text-gray-600 dark:text-zinc-300 font-semibold">
                      <span>{item.reach} reach</span>
                      <span>{item.views} views</span>
                      <span>{formatWatchTime(item.watchSeconds)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400 text-center py-3">
                No posts or reels published in this selected time period.
              </p>
            )}
          </div>

          {/* 3. Eligibility Criteria & Monetization Programs (Criteria MUST be completed before Apply) */}
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-900 dark:text-white">
                Monetization Criteria &amp; Eligibility
              </h2>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                  status.application_status === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : status.application_status === 'PENDING'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                      : status.eligible
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300'
                        : 'bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {status.application_status === 'NONE'
                  ? status.eligible
                    ? 'ELIGIBLE TO APPLY'
                    : 'CRITERIA NOT MET'
                  : status.application_status}
              </span>
            </div>

            {/* Criteria Progress Bars */}
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-2">
                <div className="flex justify-between font-bold">
                  <span className="text-gray-600 dark:text-zinc-300">Followers Requirement</span>
                  <span className="text-gray-900 dark:text-white">
                    {status.followers.toLocaleString()} / {status.min_followers.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      status.followers >= status.min_followers
                        ? 'bg-emerald-500'
                        : 'bg-[#7000FF]'
                    }`}
                    style={{ width: `${followersPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                  {status.followers >= status.min_followers
                    ? 'Followers criteria completed ✓'
                    : `Need ${(status.min_followers - status.followers).toLocaleString()} more followers`}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-2">
                <div className="flex justify-between font-bold">
                  <span className="text-gray-600 dark:text-zinc-300">Total Views Requirement</span>
                  <span className="text-gray-900 dark:text-white">
                    {status.views.toLocaleString()} / {status.min_views.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      status.views >= status.min_views ? 'bg-emerald-500' : 'bg-[#E1306C]'
                    }`}
                    style={{ width: `${viewsPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                  {status.views >= status.min_views
                    ? 'Views criteria completed ✓'
                    : `Need ${(status.min_views - status.views).toLocaleString()} more views`}
                </p>
              </div>
            </div>

            {/* Monetization Programs Status List (matching Android) */}
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-[#2D303A] flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-gray-900 dark:text-white">
                    Post &amp; Article Revenue
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    Earn from post reach &amp; engagement
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-[#23252E] text-[11px] font-bold text-gray-700 dark:text-zinc-200 inline-flex items-center gap-1">
                  {isApproved ? (
                    status.enable_post_monetization ? (
                      'Active ✓'
                    ) : (
                      'Paused'
                    )
                  ) : (
                    <>
                      <Lock className="w-3 h-3" /> Locked
                    </>
                  )}
                </span>
              </div>

              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-[#2D303A] flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-gray-900 dark:text-white">Reels Revenue</p>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    Earn from short video views &amp; watch time
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-[#23252E] text-[11px] font-bold text-gray-700 dark:text-zinc-200 inline-flex items-center gap-1">
                  {isApproved ? (
                    status.enable_reels_monetization ? (
                      'Active ✓'
                    ) : (
                      'Paused'
                    )
                  ) : (
                    <>
                      <Lock className="w-3 h-3" /> Locked
                    </>
                  )}
                </span>
              </div>
            </div>

            {status.rejection_reason && status.application_status === 'REJECTED' && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
                <strong>Admin Note:</strong> {status.rejection_reason}
              </div>
            )}

            {/* Approved -> Payout Form | Pending -> Review Banner | Eligible -> Unlock Apply | Not Eligible -> Locked */}
            {isApproved ? (
              <div className="space-y-4 pt-2 border-t border-gray-200 dark:border-[#2D303A]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Creator Monetization Active
                  </span>
                  {!activePage && status.approved_earnings_usd > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleTransferToWallet()}
                      disabled={submitting}
                      className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white"
                    >
                      Transfer to Wallet
                    </button>
                  )}
                </div>

                <form onSubmit={handleRequestPayout} className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                    Request Creator Payout
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value)}
                      className="px-3 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                    >
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                      <option value="Bank">Bank</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={payoutAccount}
                      onChange={(e) => setPayoutAccount(e.target.value)}
                      placeholder="Account Number"
                      className="px-3 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={100}
                      required
                      value={payoutCredits}
                      onChange={(e) => setPayoutCredits(e.target.value)}
                      placeholder="Credits"
                      className="px-3 py-2 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !status.payout_enabled}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <DollarSign className="w-4 h-4" />
                    <span>{submitting ? 'Submitting...' : 'Request Payout'}</span>
                  </button>
                </form>
              </div>
            ) : status.application_status === 'PENDING' ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 font-semibold">
                Your monetization application has been submitted and is currently under review by Admin.
              </div>
            ) : !status.eligible ? (
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-600 dark:text-zinc-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-gray-400" />
                  Complete both Followers and Total Views criteria above before applying for monetization.
                </span>
                <button
                  type="button"
                  disabled
                  className="px-4 py-2 rounded-xl bg-gray-200 dark:bg-[#23252E] text-gray-500 dark:text-zinc-500 font-bold cursor-not-allowed"
                >
                  Criteria Not Met Yet
                </button>
              </div>
            ) : !showApplyForm ? (
              <button
                type="button"
                onClick={() => setShowApplyForm(true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
              >
                Eligibility Criteria Met — Apply for Monetization
              </button>
            ) : (
              <form
                onSubmit={handleApply}
                className="space-y-3 pt-2 border-t border-gray-200 dark:border-[#2D303A]"
              >
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                  Submit Monetization Application
                </h3>
                <input
                  type="text"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="Creator / Channel Name"
                  className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe your content category..."
                  className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowApplyForm(false)}
                    className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 4. Payout History */}
          {status.payouts.length > 0 && (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                Creator Payout History
              </h2>
              <div className="divide-y divide-gray-100 dark:divide-[#2D303A]">
                {status.payouts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-gray-900 dark:text-white">
                        {p.method} · {p.account_number}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                        {p.credits_used.toLocaleString()} coins · ${p.amount_usd.toFixed(2)} (৳
                        {p.amount_bdt.toFixed(0)})
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold uppercase text-gray-700 dark:text-zinc-200">
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
