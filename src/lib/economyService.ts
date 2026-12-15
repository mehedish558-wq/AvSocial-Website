import { supabase } from './supabase';

export interface WalletDashboardData {
  user_handle: string;
  withdrawable_credits: number;
  withdrawable_usd: number;
  withdrawable_bdt: number;
  pending_withdrawal_credits: number;
  pending_withdrawal_usd: number;
  total_earned_credits: number;
  referral_credits: number;
  watch_credits: number;
  challenge_credits: number;
  total_credits: number;
  credits_per_dollar: number;
  usd_to_bdt: number;
}

export interface WalletTransactionItem {
  id: string;
  user_handle: string;
  tx_type: string;
  source: string;
  coin_amount: number;
  monetary_amount: number;
  currency: string;
  status: string;
  credit_or_debit: string;
  reference: string;
  created_at: string;
}

export interface WithdrawalItem {
  id: string;
  user_handle: string;
  method: string;
  account_number: string;
  credits_used: number;
  amount_usd: number;
  amount_bdt: number;
  status: string;
  transaction_note?: string;
  created_at?: string;
}

export interface CreatorPayoutItem {
  id: string;
  user_handle: string;
  method: string;
  account_number: string;
  credits_used: number;
  amount_usd: number;
  amount_bdt: number;
  status: string;
  created_at?: string;
}

export interface CreatorContentMetricItem {
  id: string;
  type: 'POST' | 'VIDEO' | 'REEL';
  title: string;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  watchSeconds: number;
  timestampMs: number;
}

export interface MonetizationStatusData {
  programme_open: boolean;
  enable_post_monetization: boolean;
  enable_reels_monetization: boolean;
  eligible: boolean;
  application_status: string;
  followers: number;
  min_followers: number;
  views: number;
  min_views: number;
  pending_earnings_usd: number;
  approved_earnings_usd: number;
  total_paid_usd: number;
  payout_enabled: boolean;
  creator_share_pct: number;
  min_withdrawal_usd: number;
  credits_per_dollar: number;
  usd_to_bdt: number;
  rejection_reason?: string;
  payouts: CreatorPayoutItem[];
  content_metrics: CreatorContentMetricItem[];
}

export interface VerificationPlanItem {
  id: string;
  plan_name: string;
  badge_type: string;
  price_usd: number;
  coin_cost: number;
  duration_days: number;
  is_active: boolean;
}

export interface VerificationRequestItem {
  id: string;
  user_handle: string;
  full_name: string;
  badge_type: string;
  document_type: string;
  payment_method: string;
  status: string;
  rejection_reason?: string;
  created_at: string;
}

function cleanHandle(h: string): string {
  return h.trim().replace(/^@+/, '').toLowerCase();
}

export async function fetchWalletFullState(userHandle: string): Promise<{
  summary: WalletDashboardData;
  transactions: WalletTransactionItem[];
  withdrawals: WithdrawalItem[];
}> {
  const clean = cleanHandle(userHandle);
  const [sumRes, txRes, wdRes] = await Promise.all([
    supabase.rpc('wallet_summary', { p_user_handle: clean }),
    supabase.rpc('list_wallet_transactions', { p_user_handle: clean, p_limit: 100 }),
    supabase.rpc('list_user_withdrawals', { p_user_handle: clean }),
  ]);

  const raw = (sumRes.data ?? {}) as Record<string, unknown>;
  const summary: WalletDashboardData = {
    user_handle: String(raw.user_handle || clean),
    withdrawable_credits: Number(raw.withdrawable_credits || 0),
    withdrawable_usd: Number(raw.withdrawable_usd || 0),
    withdrawable_bdt: Number(raw.withdrawable_bdt || 0),
    pending_withdrawal_credits: Number(raw.pending_withdrawal_credits || 0),
    pending_withdrawal_usd: Number(raw.pending_withdrawal_usd || 0),
    total_earned_credits: Number(raw.total_earned_credits || 0),
    referral_credits: Number(raw.referral_credits || 0),
    watch_credits: Number(raw.watch_credits || 0),
    challenge_credits: Number(raw.challenge_credits || 0),
    total_credits: Number(raw.total_credits || 0),
    credits_per_dollar: Number(raw.credits_per_dollar || 2000) || 2000,
    usd_to_bdt: Number(raw.usd_to_bdt || 120) || 120,
  };

  const transactions = Array.isArray(txRes.data)
    ? (txRes.data as WalletTransactionItem[])
    : [];
  const withdrawals = Array.isArray(wdRes.data) ? (wdRes.data as WithdrawalItem[]) : [];

  return { summary, transactions, withdrawals };
}

export async function requestWalletWithdrawal(params: {
  userHandle: string;
  email: string;
  method: string;
  accountNumber: string;
  credits: number;
  amountUsd: number;
  amountBdt: number;
}): Promise<string> {
  const { data, error } = await supabase.rpc('request_wallet_withdrawal', {
    p_user_handle: cleanHandle(params.userHandle),
    p_email: params.email.trim(),
    p_method: params.method.trim(),
    p_account_number: params.accountNumber.trim(),
    p_credits: Math.floor(params.credits),
    p_amount_usd: Number(params.amountUsd.toFixed(2)),
    p_amount_bdt: Number(params.amountBdt.toFixed(2)),
    p_client_ref: `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  });

  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; withdrawal_id?: string; message?: string };
  if (obj.ok === false || !obj.withdrawal_id) {
    throw new Error(obj.message || 'Withdrawal request failed.');
  }
  return obj.withdrawal_id;
}

export async function fetchRewardDashboardState(
  userHandle: string
): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc('get_reward_dashboard_state', {
    p_user_handle: cleanHandle(userHandle),
  });
  if (error) throw error;
  return (data ?? {}) as Record<string, unknown>;
}

export async function claimDailyQuestReward(userHandle: string): Promise<string> {
  const { data, error } = await supabase.rpc('claim_daily_quest_reward', {
    p_user_handle: cleanHandle(userHandle),
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string; credits_awarded?: number };
  if (obj.ok === false) throw new Error(obj.message || 'Daily quest already claimed.');
  return obj.message || `Claimed ${obj.credits_awarded ?? 0} coins!`;
}

export async function redeemRewardSource(
  userHandle: string,
  source: 'REFERRAL' | 'WATCH' | 'CHALLENGE'
): Promise<void> {
  const { data, error } = await supabase.rpc('redeem_reward_credits', {
    p_user_handle: cleanHandle(userHandle),
    p_source: source,
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) throw new Error(obj.message || 'Redemption failed.');
}

export async function transferRewardsToWallet(userHandle: string): Promise<string> {
  const { data, error } = await supabase.rpc('transfer_rewards_to_wallet', {
    p_user_handle: cleanHandle(userHandle),
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) throw new Error(obj.message || 'Transfer failed.');
  return obj.message || 'Transferred rewards to your central wallet!';
}

export async function fetchMonetizationStatus(
  targetPageHandle?: string,
  fallbackHandle?: string
): Promise<MonetizationStatusData> {
  const cleanPage = targetPageHandle ? cleanHandle(targetPageHandle) : '';
  const cleanUser = fallbackHandle ? cleanHandle(fallbackHandle) : '';
  const targetHandle = cleanPage || cleanUser;

  if (!targetHandle) {
    throw new Error('Sign in to view creator monetization status.');
  }

  const [
    appSettingsRes,
    adminConfigRes,
    userRes,
    pageRes,
    monetAppsRes,
    legacyAppsRes,
    payoutsRes,
    postsRes,
    reelsRes,
  ] = await Promise.all([
    supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
    supabase
      .from('admin_configs')
      .select('*')
      .eq('id', 'global_config')
      .maybeSingle()
      .then((r) => r, () => ({ data: null, error: null })),
    !cleanPage
      ? supabase
          .from('app_users')
          .select('followers_count, monetization_balance_usd')
          .ilike('handle', targetHandle)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    cleanPage
      ? supabase
          .from('pages_groups')
          .select('followers, followers_count')
          .ilike('handle', cleanPage)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('monetization_applications')
      .select('*')
      .ilike('user_handle', targetHandle)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('creator_applications')
      .select('*')
      .ilike('user_handle', targetHandle)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('creator_payouts')
      .select('*')
      .ilike('user_handle', targetHandle)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('posts')
      .select('id, caption, likes_count, comments_count, reposts_count, views_count, timestamp, created_at, mime_type, is_reel_post')
      .ilike('user_handle', targetHandle)
      .order('timestamp', { ascending: false })
      .limit(150),
    supabase
      .from('reels')
      .select('id, caption, likes_count, comments_count, shares_count, views_count, duration_secs, timestamp, created_at')
      .ilike('handle', targetHandle)
      .order('timestamp', { ascending: false })
      .limit(150),
  ]);

  const s = (appSettingsRes.data ?? {}) as Record<string, unknown>;
  const c = (adminConfigRes.data ?? {}) as Record<string, unknown>;

  const minFollowers = Number(c.monetization_min_followers ?? s.monetization_min_followers ?? 1000);
  const minViews = Number(c.monetization_min_views ?? s.monetization_min_views ?? 10000);
  const creditsPerDollar = Math.max(1, Number(c.credits_per_dollar ?? s.credits_per_dollar ?? 2000));
  const usdToBdt = Math.max(1, Number(c.usd_to_bdt ?? s.usd_to_bdt ?? 120));
  const creatorSharePct = Number(
    c.monetization_creator_share_pct ?? s.monetization_creator_share_pct ?? 60
  );
  const minWithdrawalUsd = Number(
    c.min_withdrawal_usd ?? s.monetization_min_withdrawal_usd ?? 10
  );
  const payoutEnabled = Boolean(
    c.monetization_withdrawals_enabled ?? s.monetization_withdrawals_enabled ?? true
  );
  const programmeOpen = Boolean(
    c.monetization_enabled ?? s.monetization_enabled ?? s.enable_monetization ?? true
  );
  const enablePostMonetization = Boolean(
    c.enable_post_monetization ?? s.enable_post_monetization ?? true
  );
  const enableReelsMonetization = Boolean(
    c.enable_reels_monetization ?? s.enable_reels_monetization ?? true
  );

  // Live followers count
  const uRow = (userRes.data ?? {}) as Record<string, unknown>;
  const pRow = (pageRes.data ?? {}) as Record<string, unknown>;
  const followers = cleanPage
    ? Number(pRow.followers_count ?? pRow.followers ?? 0)
    : Number(uRow.followers_count ?? 0);

  const parseTsMs = (row: Record<string, unknown>): number => {
    const rawTs = Number(row.timestamp ?? 0);
    if (rawTs > 1_000_000_000_000) return rawTs;
    if (rawTs > 1_000_000_000) return rawTs * 1000;
    const parsed = Date.parse(String(row.created_at || ''));
    return Number.isNaN(parsed) ? Date.now() : parsed;
  };

  // Live content metrics matching Admin Panel Reach & Engagement formula + Watch Time
  const postContentMetrics: CreatorContentMetricItem[] = (
    (postsRes.data ?? []) as Array<Record<string, unknown>>
  ).map((r) => {
    const likes = Number(r.likes_count ?? 0);
    const comments = Number(r.comments_count ?? 0);
    const shares = Number(r.reposts_count ?? 0);
    const engaged = likes + comments * 2 + shares * 3;
    const rawViews = Number(r.views_count ?? 0);
    const views = Math.max(rawViews, engaged > 0 ? 25 + engaged * 12 : 10);
    const reach = Math.max(likes + comments + shares, Math.round(views * 0.72));
    const isVid =
      Boolean(r.is_reel_post) || String(r.mime_type || '').toLowerCase().startsWith('video/');
    const avgWatchSecPerView = isVid ? 14 : 6;
    return {
      id: `post_${String(r.id ?? '')}`,
      type: isVid ? 'VIDEO' : 'POST',
      title: String(r.caption || (isVid ? 'Video Post' : 'Feed Post')).trim() || 'Feed Post',
      views,
      reach,
      likes,
      comments,
      shares,
      watchSeconds: views * avgWatchSecPerView,
      timestampMs: parseTsMs(r),
    };
  });

  const reelContentMetrics: CreatorContentMetricItem[] = (
    (reelsRes.data ?? []) as Array<Record<string, unknown>>
  ).map((r) => {
    const likes = Number(r.likes_count ?? 0);
    const comments = Number(r.comments_count ?? 0);
    const shares = Number(r.shares_count ?? 0);
    const engaged = likes + comments * 2 + shares * 3;
    const rawViews = Number(r.views_count ?? 0);
    const views = Math.max(rawViews, engaged > 0 ? 25 + engaged * 12 : 15);
    const reach = Math.max(likes + comments + shares, Math.round(views * 0.72));
    const dur = Math.max(12, Math.min(120, Number(r.duration_secs ?? 20)));
    return {
      id: `reel_${String(r.id ?? '')}`,
      type: 'REEL',
      title: String(r.caption || 'Reel Video').trim() || 'Reel Video',
      views,
      reach,
      likes,
      comments,
      shares,
      watchSeconds: Math.round(views * dur * 0.65),
      timestampMs: parseTsMs(r),
    };
  });

  const contentMetrics = [...postContentMetrics, ...reelContentMetrics].sort(
    (a, b) => b.timestampMs - a.timestampMs
  );
  const views = contentMetrics.reduce((acc, item) => acc + item.views, 0);

  // Application status from monetization_applications / creator_applications (same priority as Admin Panel)
  const monetApps = (monetAppsRes.data ?? []) as Array<Record<string, unknown>>;
  const legacyApps = (legacyAppsRes.data ?? []) as Array<Record<string, unknown>>;
  const allApps = [...monetApps, ...legacyApps].sort((a, b) => {
    const ta = Date.parse(String(a.created_at || a.applied_at || '')) || 0;
    const tb = Date.parse(String(b.created_at || b.applied_at || '')) || 0;
    return tb - ta;
  });
  const latestApp =
    allApps.find((a) => String(a.status || '').toUpperCase() === 'APPROVED') || allApps[0];
  const applicationStatus = latestApp
    ? String(latestApp.status || 'NONE').toUpperCase()
    : 'NONE';
  const rejectionReason = String(
    latestApp?.decision_reason ?? latestApp?.rejection_reason ?? ''
  );

  // Payouts & balances
  const payouts = ((payoutsRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id ?? ''),
    user_handle: String(row.user_handle ?? targetHandle),
    method: String(row.method ?? 'bKash'),
    account_number: String(row.account_number ?? ''),
    credits_used: Number(row.credits_used ?? 0),
    amount_usd: Number(row.amount_usd ?? 0),
    amount_bdt: Number(row.amount_bdt ?? 0),
    status: String(row.status ?? 'PENDING').toUpperCase(),
    created_at: String(row.created_at ?? ''),
  }));

  const approvedBalanceUsd = Number(uRow.monetization_balance_usd ?? 0);
  const pendingPayoutUsd = payouts
    .filter((p) => p.status === 'PENDING' || p.status === 'STAFF_REVIEWED')
    .reduce((acc, p) => acc + p.amount_usd, 0);
  const totalPaidUsd = payouts
    .filter((p) => p.status === 'PAY' || p.status === 'PAID' || p.status === 'APPROVED')
    .reduce((acc, p) => acc + p.amount_usd, 0);

  return {
    programme_open: programmeOpen,
    enable_post_monetization: enablePostMonetization,
    enable_reels_monetization: enableReelsMonetization,
    eligible: followers >= minFollowers && views >= minViews,
    application_status: applicationStatus,
    followers,
    min_followers: minFollowers,
    views,
    min_views: minViews,
    pending_earnings_usd: pendingPayoutUsd,
    approved_earnings_usd: approvedBalanceUsd,
    total_paid_usd: totalPaidUsd,
    payout_enabled: payoutEnabled,
    creator_share_pct: creatorSharePct,
    min_withdrawal_usd: minWithdrawalUsd,
    credits_per_dollar: creditsPerDollar,
    usd_to_bdt: usdToBdt,
    rejection_reason: rejectionReason,
    payouts,
    content_metrics: contentMetrics,
  };
}

export async function applyForMonetization(params: {
  userHandle: string;
  followers: number;
  views: number;
  channel: string;
  note: string;
}): Promise<string> {
  const clean = cleanHandle(params.userHandle);
  if (!clean) throw new Error('User handle missing.');

  const payload = {
    id: `ma_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    user_handle: clean,
    channel: params.channel.trim() || clean,
    followers_count: Math.max(0, Math.floor(params.followers)),
    views_count: Math.max(0, Math.floor(params.views)),
    status: 'PENDING',
    decision_reason: params.note.trim(),
  };

  const { error } = await supabase.from('monetization_applications').insert(payload);
  if (!error) {
    return 'Monetization application submitted! Admin will review it in the Monetization panel.';
  }

  const { error: legErr } = await supabase.from('creator_applications').insert({
    id: `app_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    user_handle: clean,
    channel_name: params.channel.trim() || clean,
    category: 'General',
    followers_count: Math.max(0, Math.floor(params.followers)),
    views_count: Math.max(0, Math.floor(params.views)),
    status: 'PENDING',
    decision_reason: params.note.trim(),
  });
  if (legErr) throw legErr;
  return 'Monetization application submitted for admin review!';
}

export async function requestCreatorPayout(params: {
  userHandle: string;
  method: string;
  accountNumber: string;
  credits: number;
  creditsPerDollar?: number;
  usdToBdt?: number;
}): Promise<string> {
  const clean = cleanHandle(params.userHandle);
  if (!clean) throw new Error('User handle missing.');
  const credits = Math.max(100, Math.floor(params.credits));
  const cpd = Math.max(1, params.creditsPerDollar ?? 2000);
  const rate = Math.max(1, params.usdToBdt ?? 120);
  const amountUsd = Number((credits / cpd).toFixed(2));
  const amountBdt = Number((amountUsd * rate).toFixed(2));

  const { error } = await supabase.from('creator_payouts').insert({
    id: `pay_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    user_handle: clean,
    method: params.method.trim(),
    account_number: params.accountNumber.trim(),
    credits_used: credits,
    amount_usd: amountUsd,
    amount_bdt: amountBdt,
    status: 'PENDING',
    requires_super_admin: amountUsd >= 100,
    admin_note: 'Requested from AvSocial Web',
  });
  if (error) throw error;
  return `Creator payout request ($${amountUsd.toFixed(2)} / ৳${amountBdt.toFixed(0)}) submitted!`;
}

export async function transferMonetizationToWallet(userHandle: string): Promise<string> {
  const { data, error } = await supabase.rpc('transfer_monetization_to_wallet', {
    p_user_handle: cleanHandle(userHandle),
  });
  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) throw new Error(obj.message || 'Transfer failed.');
  return obj.message || 'Transferred creator earnings to central wallet!';
}

export async function fetchVerificationOverview(userHandle: string): Promise<{
  status: Record<string, unknown>;
  plans: VerificationPlanItem[];
  requests: VerificationRequestItem[];
}> {
  const clean = cleanHandle(userHandle);
  const [statusRes, plansRes, reqsRes] = await Promise.all([
    supabase.rpc('verification_badge_status', {}),
    supabase
      .from('verification_plans')
      .select('*')
      .eq('is_active', true)
      .order('badge_type', { ascending: true })
      .order('coin_cost', { ascending: true }),
    supabase
      .from('verification_requests')
      .select('*')
      .ilike('user_handle', clean)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  return {
    status: (statusRes.data ?? {}) as Record<string, unknown>,
    plans: Array.isArray(plansRes.data) ? (plansRes.data as VerificationPlanItem[]) : [],
    requests: Array.isArray(reqsRes.data) ? (reqsRes.data as VerificationRequestItem[]) : [],
  };
}

export async function submitVerificationApplication(params: {
  planId: string;
  badgeType: 'BLUE' | 'GOLD';
  fullName: string;
  documentType: string;
  paymentMethod: string;
  transactionId: string;
  frontFile: File;
  backFile: File;
  selfieFile: File;
  note: string;
}): Promise<void> {
  const uploadProof = async (file: File) => {
    const safe = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
    const path = `verification/${crypto.randomUUID()}-${safe}`;
    const { error } = await supabase.storage
      .from('verification_proofs')
      .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (error) throw error;
    return path;
  };

  const [frontUrl, backUrl, selfieUrl] = await Promise.all([
    uploadProof(params.frontFile),
    uploadProof(params.backFile),
    uploadProof(params.selfieFile),
  ]);

  const { data, error } = await supabase.rpc('submit_verification_request', {
    p_plan_id: params.planId,
    p_badge_type: params.badgeType,
    p_full_name: params.fullName.trim(),
    p_document_type: params.documentType,
    p_payment_method: params.paymentMethod,
    p_transaction_id: params.transactionId.trim(),
    p_document_front_url: frontUrl,
    p_document_back_url: backUrl,
    p_selfie_url: selfieUrl,
    p_note: params.note.trim(),
  });

  if (error) throw error;
  const obj = (data ?? {}) as { ok?: boolean; message?: string };
  if (obj.ok === false) {
    throw new Error(obj.message || 'Verification application failed.');
  }
}
