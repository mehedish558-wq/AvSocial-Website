import { supabase } from './supabase';
import type {
  AppSettings,
  RemoteConfigState,
  SystemAnnouncement,
  WebsiteSettings,
} from '../types/avsocial';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenance_mode: false,
  maintenance_msg: 'AvSocial is undergoing scheduled maintenance. Please check back shortly.',
  registration_enabled: true,
  kill_post_uploads: false,
  kill_withdrawals: false,
  kill_signups: false,
  kill_reels_upload: false,
  enable_stories: true,
  enable_reels: true,
  enable_calls: true,
  enable_live_streaming: true,
  enable_chat: true,
  enable_monetization: true,
  usd_to_bdt: 120,
  credits_per_dollar: 2000,
  privacy_url: 'https://avsocial.app/legal/privacy',
  terms_url: 'https://avsocial.app/legal/terms',
  announcement_text: '',
  announcement_active: false,
};

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  id: 'config',
  site_title: 'AvSocial',
  meta_description: 'AvSocial — Connect, Watch Reels, Chat, Go Live & Earn.',
  support_email: 'support@avsocial.app',
  privacy_policy: '',
  terms_of_service: '',
};

export async function fetchRemoteConfig(): Promise<RemoteConfigState> {
  const [appRes, webRes, annRes] = await Promise.all([
    supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
    supabase
      .from('website_settings')
      .select('id, site_title, meta_description, support_email, privacy_policy, terms_of_service, updated_at')
      .eq('id', 'config')
      .maybeSingle(),
    supabase
      .from('system_announcements')
      .select('id, title, message, action_url, is_popup_modal, is_active')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
  ]);

  const rawApp = (appRes.data ?? {}) as Partial<AppSettings>;
  const app: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    ...rawApp,
    maintenance_mode: Boolean(rawApp.maintenance_mode ?? false),
    registration_enabled: rawApp.registration_enabled ?? true,
    enable_stories: rawApp.enable_stories ?? true,
    enable_reels: rawApp.enable_reels ?? true,
    enable_calls: rawApp.enable_calls ?? true,
    enable_live_streaming: rawApp.enable_live_streaming ?? true,
    enable_chat: rawApp.enable_chat ?? true,
    enable_monetization: rawApp.enable_monetization ?? true,
  };

  const rawWeb = (webRes.data ?? {}) as Partial<WebsiteSettings>;
  const website: WebsiteSettings = {
    ...DEFAULT_WEBSITE_SETTINGS,
    ...rawWeb,
    site_title: rawWeb.site_title?.trim() || DEFAULT_WEBSITE_SETTINGS.site_title,
    support_email: rawWeb.support_email?.trim() || DEFAULT_WEBSITE_SETTINGS.support_email,
  };

  const announcements: SystemAnnouncement[] = Array.isArray(annRes.data)
    ? (annRes.data as SystemAnnouncement[]).filter((a) => Boolean(a.message?.trim()))
    : [];

  const hasActiveBanner = announcements.some((a) => a.is_active && !a.is_popup_modal);
  if (!hasActiveBanner && app.announcement_active && app.announcement_text?.trim()) {
    announcements.unshift({
      id: 'app_settings_banner',
      title: 'Announcement',
      message: app.announcement_text.trim(),
      action_url: '',
      is_popup_modal: false,
      is_active: true,
    });
  }

  return { app, website, announcements };
}
