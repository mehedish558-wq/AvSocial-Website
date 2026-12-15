import { supabase } from './supabase';
import {
  AiModerationLogItem,
  ModerationActivityItem,
  ModerationReportItem,
  ModerationWarningItem,
} from '../types/avsocial';

const parseTimeMs = (value: unknown, fallback = Date.now()): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return ms;
  }
  return fallback;
};

const mapReport = (row: Record<string, unknown>): ModerationReportItem => ({
  id: String(row.id || ''),
  contentType: String(row.content_type || 'POST'),
  contentId: String(row.content_id || ''),
  contentPreview: String(row.content_preview || row.details || ''),
  targetHandle: String(row.target_handle || ''),
  targetUid: String(row.target_uid || ''),
  reporterHandle: String(row.reporter_handle || ''),
  reason: String(row.reason || ''),
  details: String(row.details || ''),
  status: String(row.status || 'PENDING'),
  reportCount: Number(row.report_count || 1),
  createdAt: parseTimeMs(row.created_at),
  reviewedBy: String(row.reviewed_by || ''),
  resolvedAt: row.resolved_at ? parseTimeMs(row.resolved_at, 0) : 0,
});

const mapWarning = (row: Record<string, unknown>): ModerationWarningItem => ({
  id: String(row.id || ''),
  userId: String(row.user_id || ''),
  userHandle: String(row.user_handle || ''),
  reason: String(row.reason || ''),
  warnedBy: String(row.warned_by || 'moderation'),
  contentType: String(row.content_type || ''),
  contentId: String(row.content_id || ''),
  reportId: String(row.report_id || ''),
  status: String(row.status || 'ACTIVE'),
  createdAt: parseTimeMs(row.created_at),
  removedBy: String(row.removed_by || ''),
  removedAt: row.removed_at ? parseTimeMs(row.removed_at, 0) : 0,
});

export function isModerationStaff(role?: string | null): boolean {
  const normalized = (role || '').trim().toUpperCase();
  return ['MODERATOR', 'MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(normalized);
}

export async function fetchMySubmittedReports(handle: string): Promise<ModerationReportItem[]> {
  const clean = handle.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return [];

  const [modReportsRes, legacyReportsRes] = await Promise.all([
    supabase
      .from('moderation_reports')
      .select('*')
      .ilike('reporter_handle', clean)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('reported_content')
      .select('*')
      .ilike('reporter_handle', clean)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const combined = new Map<string, ModerationReportItem>();
  for (const r of (modReportsRes.data || []) as Record<string, unknown>[]) {
    const item = mapReport(r);
    combined.set(`m_${item.id}`, item);
  }
  for (const r of (legacyReportsRes.data || []) as Record<string, unknown>[]) {
    const item = mapReport(r);
    const key = `${item.contentType}_${item.contentId}_${item.reason}`;
    if (![...combined.values()].some((x) => `${x.contentType}_${x.contentId}_${x.reason}` === key)) {
      combined.set(`l_${item.id}`, item);
    }
  }
  return [...combined.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export async function fetchMyModerationWarnings(
  uid: string,
  handle: string
): Promise<ModerationWarningItem[]> {
  const cleanHandle = handle.trim().replace(/^@+/, '').toLowerCase();
  const cleanUid = uid.trim();
  if (!cleanHandle && !cleanUid) return [];

  const filters: string[] = [];
  if (cleanUid) filters.push(`user_id.eq.${cleanUid}`);
  if (cleanHandle) filters.push(`user_handle.ilike.${cleanHandle}`);

  const { data, error } = await supabase
    .from('moderation_warnings')
    .select('*')
    .or(filters.join(','))
    .order('created_at', { ascending: false })
    .limit(100);

  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(mapWarning);
}

export async function fetchStaffModerationReports(
  statusFilter = '',
  search = ''
): Promise<ModerationReportItem[]> {
  let query = supabase
    .from('moderation_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(150);

  if (statusFilter && statusFilter !== 'ALL') {
    query = query.eq('status', statusFilter);
  }
  const cleanSearch = search.trim();
  if (cleanSearch) {
    query = query.or(
      `target_handle.ilike.%${cleanSearch}%,reporter_handle.ilike.%${cleanSearch}%,content_preview.ilike.%${cleanSearch}%`
    );
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(mapReport);
}

export async function fetchStaffWarnings(): Promise<ModerationWarningItem[]> {
  const { data, error } = await supabase
    .from('moderation_warnings')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(150);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(mapWarning);
}

export async function fetchStaffActivity(): Promise<ModerationActivityItem[]> {
  const { data, error } = await supabase
    .from('moderation_activity')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    id: String(row.id || ''),
    actorHandle: String(row.actor_handle || ''),
    action: String(row.action || ''),
    targetHandle: String(row.target_handle || ''),
    targetType: String(row.target_type || ''),
    contentId: String(row.content_id || ''),
    reportId: String(row.report_id || ''),
    reason: String(row.reason || ''),
    createdAt: parseTimeMs(row.created_at),
  }));
}

export async function fetchAiModerationLogs(): Promise<AiModerationLogItem[]> {
  const { data, error } = await supabase
    .from('ai_moderation_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    id: String(row.id || ''),
    contentType: String(row.content_type || 'POST'),
    contentId: String(row.content_id || ''),
    userId: String(row.user_id || ''),
    userHandle: String(row.user_handle || ''),
    status: String(row.status || 'pending_review'),
    nsfwScore: Number(row.nsfw_score || 0),
    violenceScore: Number(row.violence_score || 0),
    hateScore: Number(row.hate_speech_score ?? row.hate_score ?? 0),
    flaggedLabels: Array.isArray(row.flagged_labels)
      ? row.flagged_labels.map((x) => String(x)).filter(Boolean)
      : [],
    createdAt: parseTimeMs(row.created_at),
  }));
}

async function runModRpc(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(name, args);
  if (error) {
    throw new Error(error.message || 'Moderation action failed.');
  }
}

export async function reviewModerationReport(
  reportId: string,
  status: string,
  reason = ''
): Promise<void> {
  await runModRpc('mod_review_report', {
    p_report_id: reportId,
    p_status: status,
    p_reason: reason,
  });
}

export async function issueModerationWarning(params: {
  userId: string;
  userHandle: string;
  reason: string;
  contentType?: string;
  contentId?: string;
  reportId?: string;
}): Promise<void> {
  await runModRpc('mod_issue_warning', {
    p_user_id: params.userId,
    p_user_handle: params.userHandle,
    p_reason: params.reason,
    p_content_type: params.contentType || '',
    p_content_id: params.contentId || '',
    p_report_id: params.reportId?.trim() ? params.reportId.trim() : null,
  });
}

export async function removeModerationWarning(warningId: string, reason = ''): Promise<void> {
  await runModRpc('mod_remove_warning', {
    p_warning_id: warningId,
    p_reason: reason,
  });
}

export async function moderationDeleteContent(params: {
  contentType: string;
  remoteId: string;
  reason?: string;
  reportId?: string;
}): Promise<void> {
  const t = params.contentType.toUpperCase();
  const rpcName =
    t === 'REEL'
      ? 'mod_delete_reel'
      : t === 'VIDEO'
        ? 'mod_delete_video'
        : 'mod_delete_post';
  await runModRpc(rpcName, {
    p_remote_id: params.remoteId,
    p_reason: params.reason || 'Removed by moderation',
    p_report_id: params.reportId?.trim() ? params.reportId.trim() : null,
  });
}

export async function reviewAiModerationLog(logId: string, status: string): Promise<void> {
  const { error } = await supabase.rpc('admin_review_ai_moderation_log', {
    p_log_id: logId,
    p_status: status,
    p_reason: 'Reviewed in Web Moderation Center',
  });
  if (error) {
    const { error: patchErr } = await supabase
      .from('ai_moderation_logs')
      .update({ status })
      .eq('id', logId);
    if (patchErr) throw new Error(patchErr.message);
  }
}

export async function updateAccountPrivacy(uid: string, isPublic: boolean): Promise<void> {
  const { error } = await supabase
    .from('app_users')
    .update({ is_public: isPublic })
    .eq('uid', uid);
  if (error) {
    throw new Error(error.message);
  }
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(error.message);
  }
}

export async function signOutOtherSessions(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) {
    throw new Error(error.message);
  }
}
