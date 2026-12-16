import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_KEY, SUPABASE_URL } from '../lib/supabase';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_WEBSITE_SETTINGS,
  fetchRemoteConfig,
} from '../lib/remoteConfig';
import {
  isPhoneInput,
  normalizePhone,
  sendPhoneOtp,
  verifyResetPasswordOtp,
  verifySignupOtp,
} from '../lib/phoneOtp';
import type {
  AppUser,
  PageGroupSummary,
  RemoteConfigState,
  WalletSummary,
} from '../types/avsocial';

interface AuthContextValue {
  session: Session | null;
  user: AppUser | null;
  ownedPages: PageGroupSummary[];
  activePage: PageGroupSummary | null;
  setActivePage: (page: PageGroupSummary | null) => void;
  wallet: WalletSummary | null;
  config: RemoteConfigState;
  loading: boolean;
  refreshUser: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  signInWithEmailOrPhone: (identifier: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<{ useDirectGmail: boolean }>;
  signInWithDirectGmail: (rawEmail: string, customName?: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<{ needsEmailConfirm: boolean }>;
  sendOtp: (rawPhone: string, purpose: 'signup' | 'reset_password') => Promise<string>;
  completePhoneSignup: (params: {
    name: string;
    rawPhone: string;
    dateOfBirth: string;
    password: string;
    otpCode: string;
    referralCode?: string;
  }) => Promise<void>;
  resetPasswordEmail: (email: string) => Promise<void>;
  resetPasswordPhone: (rawPhone: string, otpCode: string, newPassword: string) => Promise<string>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_CONFIG: RemoteConfigState = {
  app: DEFAULT_APP_SETTINGS,
  website: DEFAULT_WEBSITE_SETTINGS,
  announcements: [],
};

export function formatHandleFromEmail(email: string): string {
  const localPart = email.trim().split('@')[0]?.toLowerCase() ?? '';
  const cleaned = localPart.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || `user_${Date.now().toString().slice(-5)}`;
}

export function formatDisplayNameFromEmail(email: string): string {
  const localPart = email.trim().split('@')[0] ?? '';
  if (!localPart) return 'AvSocial User';
  const withoutTrailingDigits = localPart.replace(/(?<=[a-zA-Z])[0-9]+$/, '');
  const base = withoutTrailingDigits || localPart;
  const words = base
    .split(/[._-]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
  return words.join(' ') || localPart.charAt(0).toUpperCase() + localPart.slice(1);
}

async function deriveDirectGmailPassword(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const payload = `avsocial_direct_gmail_v1::${normalized}`;
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(payload);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `Av$${hex.slice(0, 28)}9!`;
  }
  return `Av$${btoa(payload).slice(0, 24)}9!`;
}

function sanitizeHandle(raw: string, uid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `user_${uid.slice(0, 6)}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [ownedPages, setOwnedPages] = useState<PageGroupSummary[]>([]);
  const [activePage, setActivePage] = useState<PageGroupSummary | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [config, setConfig] = useState<RemoteConfigState>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);

  const refreshConfig = useCallback(async () => {
    try {
      const next = await fetchRemoteConfig();
      setConfig(next);
      if (next.website.site_title) {
        document.title = next.website.site_title;
      }
    } catch (err) {
      console.warn('Failed to sync remote config:', err);
    }
  }, []);

  const loadUserProfile = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.user) {
      setUser(null);
      setOwnedPages([]);
      setActivePage(null);
      setWallet(null);
      return;
    }

    const authUser = activeSession.user;
    const uid = authUser.id;
    const { data: existingRow } = await supabase
      .from('app_users')
      .select('*')
      .eq('uid', uid)
      .maybeSingle();

    let resolvedUser = existingRow as AppUser | null;

    if (!resolvedUser) {
      const metaName = String(
        authUser.user_metadata?.full_name || authUser.user_metadata?.name || ''
      ).trim();
      const metaHandle = String(authUser.user_metadata?.preferred_handle || '').trim();
      const metaAvatar = String(
        authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || ''
      ).trim();
      const emailPrefix = (authUser.email || '').split('@')[0] || '';
      const fallbackName =
        metaName || (authUser.email ? formatDisplayNameFromEmail(authUser.email) : `User ${uid.slice(0, 6)}`);
      let resolvedHandle = sanitizeHandle(metaHandle || emailPrefix || fallbackName, uid);

      const buildRow = (handleVal: string) => ({
        uid,
        name: fallbackName,
        handle: handleVal,
        email: authUser.email || '',
        phone: authUser.phone || '',
        role: 'USER',
        avatar_type: metaAvatar || 'default',
        cover_type: 'default',
        is_banned: false,
        registered_at: Date.now(),
      });

      const { error: insertErr } = await supabase.from('app_users').insert(buildRow(resolvedHandle));
      if (insertErr) {
        if (insertErr.code === '23505') {
          resolvedHandle = `${resolvedHandle}_${uid.slice(0, 4).toLowerCase()}`;
          await supabase.from('app_users').insert(buildRow(resolvedHandle));
        }
      }

      const { data: createdRow } = await supabase
        .from('app_users')
        .select('*')
        .eq('uid', uid)
        .maybeSingle();

      resolvedUser = (createdRow as AppUser | null) ?? {
        uid,
        name: fallbackName,
        handle: resolvedHandle,
        email: authUser.email || '',
        phone: authUser.phone || '',
        role: 'USER',
        avatar_type: metaAvatar || 'default',
        cover_type: 'default',
        is_banned: false,
      };
    }

    setUser(resolvedUser);

    if (resolvedUser.handle) {
      const [pagesRes, walletRes] = await Promise.all([
        supabase
          .from('pages_groups')
          .select('*')
          .eq('type', 'PAGE')
          .or(`creator_uid.eq.${uid},owner_handle.ilike.${resolvedUser.handle},admin_handle.ilike.${resolvedUser.handle}`)
          .limit(10),
        supabase.rpc('wallet_summary', { p_user_handle: resolvedUser.handle.toLowerCase() }),
      ]);

      if (!pagesRes.error && Array.isArray(pagesRes.data)) {
        setOwnedPages(pagesRes.data as PageGroupSummary[]);
      }

      if (!walletRes.error && walletRes.data && typeof walletRes.data === 'object') {
        const w = walletRes.data as Record<string, unknown>;
        setWallet({
          user_handle: String(w.user_handle || resolvedUser.handle),
          withdrawable_credits: Number(w.withdrawable_credits || 0),
          withdrawable_usd: Number(w.withdrawable_usd || 0),
          withdrawable_bdt: Number(w.withdrawable_bdt || 0),
          total_credits: Number(w.total_credits || 0),
          credits_per_dollar: Number(w.credits_per_dollar || 2000),
          usd_to_bdt: Number(w.usd_to_bdt || 120),
        });
      }
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession();
    setSession(currentSession);
    await loadUserProfile(currentSession);
  }, [loadUserProfile]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      setLoading(true);
      await refreshConfig();
      const {
        data: { session: initialSession },
      } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(initialSession);
      await loadUserProfile(initialSession);
      if (mounted) setLoading(false);
    };

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void loadUserProfile(nextSession);
    });

    // Live sync with AvSocial-Admin configuration tables
    const configChannel = supabase
      .channel('avsocial_web_remote_config')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => {
        void refreshConfig();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'website_settings' }, () => {
        void refreshConfig();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'system_announcements' }, () => {
        void refreshConfig();
      })
      .subscribe();

    return () => {
      mounted = false;
      subscription.unsubscribe();
      void supabase.removeChannel(configChannel);
    };
  }, [loadUserProfile, refreshConfig]);

  // Live sync of current user's app_users row (ban/unban, verification badge, role)
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;

    const userChannel = supabase
      .channel(`avsocial_web_user_${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_users', filter: `uid=eq.${uid}` },
        () => {
          void loadUserProfile(session);
        }
      )
      .subscribe();

    const updatePresence = async () => {
      await supabase
        .from('app_users')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('uid', uid);
    };
    void updatePresence();
    const presenceTimer = window.setInterval(() => {
      void updatePresence();
    }, 45_000);

    return () => {
      window.clearInterval(presenceTimer);
      void supabase.removeChannel(userChannel);
    };
  }, [session, loadUserProfile]);

  const signInWithEmailOrPhone = useCallback(async (identifier: string, password: string) => {
    const clean = identifier.trim();
    if (!clean || !password) {
      throw new Error('Enter your email or phone number and password.');
    }

    if (!isPhoneInput(clean)) {
      const { error } = await supabase.auth.signInWithPassword({ email: clean, password });
      if (error) throw error;
      return;
    }

    const phone = normalizePhone(clean);
    if (!phone) {
      throw new Error('Enter a valid email or phone number.');
    }
    const digits = phone.replace(/\D/g, '');

    // 1. Resolve linked email via resolve_login_identity_by_phone RPC
    const { data: rpcRows } = await supabase.rpc('resolve_login_identity_by_phone', {
      p_phone: phone,
    });
    const resolvedEmail = Array.isArray(rpcRows)
      ? String((rpcRows[0] as { email?: string } | undefined)?.email || '').trim()
      : '';

    if (resolvedEmail) {
      const { error } = await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });
      if (error) throw error;
      return;
    }

    // 2. Fallback: deterministic phone auth pseudo-email
    const pseudoAttempt = await supabase.auth.signInWithPassword({
      email: `phone.${digits}@avsocial-auth.app`,
      password,
    });
    if (!pseudoAttempt.error) return;

    // 3. Fallback: direct phone signIn
    const { error: phoneErr } = await supabase.auth.signInWithPassword({
      phone,
      password,
    });
    if (phoneErr) throw phoneErr;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<{ useDirectGmail: boolean }> => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_KEY },
      });
      if (res.ok) {
        const settings = (await res.json()) as { external?: { google?: boolean } };
        if (settings.external?.google !== true) {
          return { useDirectGmail: true };
        }
      }
    } catch {
      return { useDirectGmail: true };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) throw error;
    return { useDirectGmail: false };
  }, []);

  const signInWithDirectGmail = useCallback(
    async (rawEmail: string, customName?: string) => {
      const normalized = rawEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('একটি সঠিক Gmail বা ইমেইল ঠিকানা দিন।');
      }

      const displayName = (customName || '').trim() || formatDisplayNameFromEmail(normalized);
      const handle = formatHandleFromEmail(normalized);
      const derivedPass = await deriveDirectGmailPassword(normalized);

      // 1. Try signing in directly if user already signed in with Direct Gmail before
      const loginRes = await supabase.auth.signInWithPassword({
        email: normalized,
        password: derivedPass,
      });
      if (!loginRes.error && loginRes.data.session) {
        return;
      }

      // 2. Otherwise auto-create account (mailer_autoconfirm=true returns active session immediately)
      if (!config.app.registration_enabled || config.app.kill_signups) {
        throw new Error('New registrations are temporarily paused by administrator.');
      }

      const signupRes = await supabase.auth.signUp({
        email: normalized,
        password: derivedPass,
        options: {
          data: {
            full_name: displayName,
            preferred_handle: handle,
          },
        },
      });

      if (signupRes.error) {
        const msg = signupRes.error.message.toLowerCase();
        if (msg.includes('already registered') || msg.includes('already exists')) {
          throw new Error(
            'এই ইমেইল দিয়ে আগেই পাসওয়ার্ডসহ একাউন্ট খোলা আছে — অনুগ্রহ করে উপরে আপনার পাসওয়ার্ড দিয়ে Sign In করুন।'
          );
        }
        throw signupRes.error;
      }

      if (!signupRes.data.session) {
        // Retry login if session wasn't attached directly
        const retry = await supabase.auth.signInWithPassword({
          email: normalized,
          password: derivedPass,
        });
        if (retry.error) {
          throw new Error(retry.error.message || 'Check your email inbox to confirm sign in.');
        }
      }
    },
    [config.app.kill_signups, config.app.registration_enabled]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      if (!config.app.registration_enabled || config.app.kill_signups) {
        throw new Error('New registrations are temporarily paused by administrator.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
        },
      });
      if (error) throw error;
      return { needsEmailConfirm: !data.session };
    },
    [config.app.kill_signups, config.app.registration_enabled]
  );

  const sendOtp = useCallback(async (rawPhone: string, purpose: 'signup' | 'reset_password') => {
    return sendPhoneOtp(rawPhone, purpose);
  }, []);

  const completePhoneSignup = useCallback(
    async (params: {
      name: string;
      rawPhone: string;
      dateOfBirth: string;
      password: string;
      otpCode: string;
      referralCode?: string;
    }) => {
      if (!config.app.registration_enabled || config.app.kill_signups) {
        throw new Error('New registrations are temporarily paused by administrator.');
      }
      const res = await verifySignupOtp(params);
      const sessionObj = (res.session as Record<string, unknown> | undefined) ?? res;
      const accessToken = String(sessionObj.access_token || '');
      const refreshToken = String(sessionObj.refresh_token || '');
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) throw error;
      } else {
        // Fallback login using normalized phone
        await signInWithEmailOrPhone(params.rawPhone, params.password);
      }
    },
    [config.app.kill_signups, config.app.registration_enabled, signInWithEmailOrPhone]
  );

  const resetPasswordEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) throw error;
  }, []);

  const resetPasswordPhone = useCallback(
    async (rawPhone: string, otpCode: string, newPassword: string) => {
      return verifyResetPasswordOtp({ rawPhone, otpCode, newPassword });
    },
    []
  );

  const signOut = useCallback(async () => {
    setActivePage(null);
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        ownedPages,
        activePage,
        setActivePage,
        wallet,
        config,
        loading,
        refreshUser,
        refreshConfig,
        signInWithEmailOrPhone,
        signInWithGoogle,
        signInWithDirectGmail,
        signUpWithEmail,
        sendOtp,
        completePhoneSignup,
        resetPasswordEmail,
        resetPasswordPhone,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
