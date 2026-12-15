import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Flag,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAiModerationLogs,
  fetchMyModerationWarnings,
  fetchMySubmittedReports,
  fetchStaffActivity,
  fetchStaffModerationReports,
  fetchStaffWarnings,
  isModerationStaff,
  issueModerationWarning,
  moderationDeleteContent,
  removeModerationWarning,
  reviewAiModerationLog,
  reviewModerationReport,
} from '../lib/moderationService';
import {
  AiModerationLogItem,
  ModerationActivityItem,
  ModerationReportItem,
  ModerationWarningItem,
} from '../types/avsocial';

type ModTab = 'MY_STANDING' | 'REPORTS_QUEUE' | 'WARNINGS_LOG' | 'AI_FLAGS' | 'ACTIVITY';

const formatTime = (ms: number): string => {
  if (!ms) return '';
  return new Date(ms).toLocaleString();
};

export const ModerationPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = isModerationStaff(user?.role);

  const [tab, setTab] = useState<ModTab>(isStaff ? 'REPORTS_QUEUE' : 'MY_STANDING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // User safety data
  const [myWarnings, setMyWarnings] = useState<ModerationWarningItem[]>([]);
  const [myReports, setMyReports] = useState<ModerationReportItem[]>([]);

  // Staff moderation data
  const [reportFilter, setReportFilter] = useState('PENDING');
  const [reportSearch, setReportSearch] = useState('');
  const [staffReports, setStaffReports] = useState<ModerationReportItem[]>([]);
  const [staffWarnings, setStaffWarnings] = useState<ModerationWarningItem[]>([]);
  const [aiLogs, setAiLogs] = useState<AiModerationLogItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ModerationActivityItem[]>([]);

  const loadData = useCallback(async () => {
    if (!user?.uid || !user.handle) return;
    setLoading(true);
    setError(null);
    try {
      const [warnings, reports] = await Promise.all([
        fetchMyModerationWarnings(user.uid, user.handle),
        fetchMySubmittedReports(user.handle),
      ]);
      setMyWarnings(warnings);
      setMyReports(reports);

      if (isStaff) {
        const [sReports, sWarnings, sAi, sAct] = await Promise.all([
          fetchStaffModerationReports(reportFilter, reportSearch),
          fetchStaffWarnings(),
          fetchAiModerationLogs(),
          fetchStaffActivity(),
        ]);
        setStaffReports(sReports);
        setStaffWarnings(sWarnings);
        setAiLogs(sAi);
        setActivityLogs(sAct);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load moderation records.');
    } finally {
      setLoading(false);
    }
  }, [isStaff, reportFilter, reportSearch, user?.handle, user?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleReviewReport = async (
    report: ModerationReportItem,
    status: 'RESOLVED' | 'DISMISSED'
  ) => {
    setError(null);
    setNotice(null);
    try {
      await reviewModerationReport(report.id, status, `Marked ${status.toLowerCase()} from Web`);
      setNotice(`Report marked as ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleDeleteReportedContent = async (report: ModerationReportItem) => {
    if (!report.contentId) return;
    if (!window.confirm(`Delete reported ${report.contentType} (#${report.contentId})?`)) return;
    setError(null);
    setNotice(null);
    try {
      await moderationDeleteContent({
        contentType: report.contentType,
        remoteId: report.contentId,
        reason: report.reason || 'Policy violation',
        reportId: report.id,
      });
      setNotice('Reported content deleted.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete content.');
    }
  };

  const handleWarnFromReport = async (report: ModerationReportItem) => {
    if (!report.targetUid && !report.targetHandle) return;
    const reason = window.prompt(
      `Warning reason for @${report.targetHandle}:`,
      report.reason || 'Community guideline violation'
    );
    if (!reason?.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await issueModerationWarning({
        userId: report.targetUid,
        userHandle: report.targetHandle,
        reason: reason.trim(),
        contentType: report.contentType,
        contentId: report.contentId,
        reportId: report.id,
      });
      setNotice(`Warning issued to @${report.targetHandle}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue warning.');
    }
  };

  const handleRemoveWarning = async (w: ModerationWarningItem) => {
    if (!window.confirm(`Remove warning for @${w.userHandle}?`)) return;
    setError(null);
    setNotice(null);
    try {
      await removeModerationWarning(w.id, 'Cleared by moderator');
      setNotice('Warning removed.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove warning.');
    }
  };

  const handleReviewAiLog = async (log: AiModerationLogItem, status: 'approved' | 'removed') => {
    setError(null);
    setNotice(null);
    try {
      await reviewAiModerationLog(log.id, status);
      setNotice(`AI flag updated to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update AI flag.');
    }
  };

  const activeWarningCount = myWarnings.filter(
    (w) => w.status.toUpperCase() === 'ACTIVE'
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            Moderation &amp; Safety Center
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
            {isStaff
              ? `Role: ${user?.role} · Manage reports, warnings, AI safety flags, and account standing.`
              : 'Track your account safety standing, active warnings, and submitted content reports.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('MY_STANDING')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
            tab === 'MY_STANDING'
              ? 'bg-[#7000FF] text-white'
              : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
          }`}
        >
          My Standing &amp; Reports
        </button>

        {isStaff && (
          <>
            <button
              type="button"
              onClick={() => setTab('REPORTS_QUEUE')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === 'REPORTS_QUEUE'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
              }`}
            >
              Reports Queue ({staffReports.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('WARNINGS_LOG')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === 'WARNINGS_LOG'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
              }`}
            >
              Warnings ({staffWarnings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('AI_FLAGS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === 'AI_FLAGS'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
              }`}
            >
              AI Flags ({aiLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ACTIVITY')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === 'ACTIVITY'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
              }`}
            >
              Audit Log
            </button>
          </>
        )}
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

      {/* MY STANDING TAB */}
      {tab === 'MY_STANDING' && (
        <div className="space-y-5">
          {/* Standing Summary */}
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                {activeWarningCount === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                )}
                Account Standing
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  activeWarningCount === 0
                    ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {activeWarningCount === 0
                  ? 'Good Standing'
                  : `${activeWarningCount} Active Warning${activeWarningCount > 1 ? 's' : ''}`}
              </span>
            </div>

            {myWarnings.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-zinc-400">
                You have no moderation warnings on your account.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myWarnings.map((w) => (
                  <div
                    key={w.id}
                    className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-900 dark:text-white">
                        {w.reason || 'Policy Warning'}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                        Issued by @{w.warnedBy || 'moderation'} · {formatTime(w.createdAt)}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
                      {w.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Submitted Reports */}
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-3 shadow-sm">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              My Submitted Reports ({myReports.length})
            </h2>

            {myReports.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-zinc-400">
                You haven&apos;t submitted any reports yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myReports.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-bold text-gray-900 dark:text-white">
                        {r.contentType} · {r.reason || 'Report'}
                      </div>
                      {r.targetHandle && (
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                          Target: @{r.targetHandle}
                        </p>
                      )}
                      {r.contentPreview && (
                        <p className="text-[11px] text-gray-600 dark:text-zinc-300 truncate">
                          {r.contentPreview}
                        </p>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase shrink-0">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAFF: REPORTS QUEUE */}
      {isStaff && tab === 'REPORTS_QUEUE' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 flex flex-wrap items-center gap-3 shadow-sm">
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-semibold text-gray-900 dark:text-white"
            >
              <option value="PENDING">Pending</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
              <option value="ALL">All Statuses</option>
            </select>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Search target, reporter, or preview..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {staffReports.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No matching moderation reports.
            </div>
          ) : (
            <div className="space-y-3">
              {staffReports.map((r) => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-black uppercase">
                          {r.contentType}
                        </span>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">
                          {r.reason}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                        Target: @{r.targetHandle || 'unknown'} · Reporter: @{r.reporterHandle || 'anon'} · {formatTime(r.createdAt)}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-[#23252E] text-[10px] font-bold uppercase text-gray-700 dark:text-zinc-300">
                      {r.status}
                    </span>
                  </div>

                  {r.contentPreview && (
                    <p className="text-xs text-gray-700 dark:text-zinc-300 bg-gray-50 dark:bg-[#0F1014] p-3 rounded-xl border border-gray-200 dark:border-[#2D303A]">
                      {r.contentPreview}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {['POST', 'REEL', 'VIDEO'].includes(r.contentType.toUpperCase()) && r.contentId && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteReportedContent(r)}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Content
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleWarnFromReport(r)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold"
                    >
                      Warn User
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewReport(r, 'RESOLVED')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewReport(r, 'DISMISSED')}
                      className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-[#23252E] text-gray-800 dark:text-zinc-200 text-xs font-bold"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STAFF: WARNINGS LOG */}
      {isStaff && tab === 'WARNINGS_LOG' && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] shadow-sm">
          {staffWarnings.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No moderation warnings recorded.
            </div>
          ) : (
            staffWarnings.map((w) => (
              <div key={w.id} className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-gray-900 dark:text-white">
                    @{w.userHandle} — {w.reason}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    Status: {w.status} · Warned by @{w.warnedBy} · {formatTime(w.createdAt)}
                  </p>
                </div>
                {w.status.toUpperCase() === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveWarning(w)}
                    className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white"
                  >
                    Remove Warning
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* STAFF: AI MODERATION FLAGS */}
      {isStaff && tab === 'AI_FLAGS' && (
        <div className="space-y-3">
          {aiLogs.length === 0 ? (
            <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No AI auto-moderation flags found.
            </div>
          ) : (
            aiLogs.map((log) => (
              <div
                key={log.id}
                className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-900 dark:text-white">
                    <Bot className="w-4 h-4 text-purple-500" />
                    {log.contentType} #{log.contentId} (@{log.userHandle || 'user'})
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    NSFW: {(log.nsfwScore * 100).toFixed(0)}% · Violence:{' '}
                    {(log.violenceScore * 100).toFixed(0)}% · Hate:{' '}
                    {(log.hateScore * 100).toFixed(0)}% · Status: {log.status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleReviewAiLog(log, 'approved')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewAiLog(log, 'removed')}
                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold"
                  >
                    Flag / Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* STAFF: AUDIT LOG */}
      {isStaff && tab === 'ACTIVITY' && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] shadow-sm">
          {activityLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
              No moderation activity logged yet.
            </div>
          ) : (
            activityLogs.map((a) => (
              <div key={a.id} className="p-4 flex items-start gap-3">
                <Activity className="w-4 h-4 text-purple-500 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-gray-900 dark:text-white">
                    @{a.actorHandle} · {a.action} {a.targetHandle ? `(@${a.targetHandle})` : ''}
                  </p>
                  {a.reason && (
                    <p className="text-[11px] text-gray-600 dark:text-zinc-300">{a.reason}</p>
                  )}
                  <p className="text-[10px] text-gray-400">{formatTime(a.createdAt)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
