# AvSocial-Website — Phased Migration Plan

**Stack:** React 18 + TypeScript (`strict: true`) + Vite + Tailwind CSS + `@supabase/supabase-js` + `react-router-dom` + `lucide-react` (matches `AvSocial-Admin` architecture).

**Golden Rule (Zero-Bug Discipline):**
Every phase must pass `npx tsc --noEmit`, `npm run build`, and manual end-to-end verification against Supabase before moving to the next phase.

---

## Phase 1: Foundation, Auth, Ban Gate & Private Media Layer
**Android Equivalents:** `AuthScreen.kt`, `BannedScreen.kt`, `AuthRepository.kt`, `PhoneOtpGateway.kt`, `MediaStorageResolver.kt`, `AppConfigManager.kt`, `AvSocialApplication.kt`

- [x] Install dependencies (`npm install`) and configure `.env.local` from `.env.example`.
- [x] Build Auth context & session persistence (`supabase.auth.onAuthStateChange`).
- [x] Implement Login / Sign Up / Forgot Password:
  - Email + Password login/signup
  - Phone + Password login (`resolve_login_identity_by_phone` RPC)
  - Phone OTP signup & password reset (`phone_otp_challenges` / OTP Edge Function flow)
- [x] Implement `BannedScreen` gate & Ban Appeal submission flow when `app_users` status is banned.
- [x] Implement **Authenticated R2 Media Hook & Components** (`<PrivateImage />`, `<PrivateVideo />`):
  - Fetches `r2-download` with `Authorization: Bearer <access_token>` + `apikey`, caches Object URLs cleanly, and revokes on unmount (prevents 401 broken images & memory leaks).
  - R2 upload helper calling `r2-upload` Edge Function (`r2-delete` for cleanup).
- [x] Build App Shell & Responsive Navigation (Desktop Sidebar including **Dashboard**, Mobile Bottom Nav, Top Header with Wallet chip & search, and Deep-link routes `/@username`, `/post/:id`, `/video/:id`, `/reel/:id`, `/join`, `/dashboard`).
- [x] Build **Dashboard Hub (`/dashboard` — `DashboardMenuScreen` parity):** Profile card, Page switcher (`Your Pages`), Quick shortcuts grid (Pages, Groups, Live Streams, Badge, Saved, Reels, Friends, Wallet, Rewards, Monetization, Messages, Notifications, Reposts, Story Archive, Explore, Create, Settings, Legal/Support synced with `website_settings`).

---

## Phase 2: Core Social Feed, Stories & Content Creation
**Android Equivalents:** `HomeScreen.kt`, `CreatePostSheet.kt`, `CreateStoryScreen.kt`, `ExploreScreen.kt`, `FeedRepository.kt`, `FeedContentMixer.kt`, `BadWordsFilter.kt`

- [x] **Home Feed (`HomeScreen`):** Paginated feed, reactions/likes, comments, replies, share links, save/bookmark, post boost indicators, and bad-word filtering.
- [x] **Create Post (`CreatePostSheet`):** Text, photo/video upload via `r2-upload`, privacy/audience selector, edit & delete post.
- [x] **Stories (`CreateStoryScreen` & Story Viewer):** Story bar on Home, story creation (image/text/video), story viewer with progress bar & delete.
- [x] **Explore (`ExploreScreen`):** Search users, posts, pages & groups, trending content, and `/post/:id` + `/video/:id` detail views.

---

## Phase 3: Reels & Short Video Experience
**Android Equivalents:** `ReelsScreen.kt`, `ReelsRepository.kt`, `ReelFeedDeduplicator.kt`

- [x] Vertical snap-scrolling Reels player for desktop & mobile browsers (`/reels` & `/reel/:id`).
- [x] Deduplicated feed (`ReelFeedDeduplicator` logic), autoplay/mute toggle, keyboard navigation (Up/Down).
- [x] Reels upload flow (`r2-upload`), 7 reactions, comments (`reel_id`), repost, share (`/reel/:id`), save, report, and audio/moderation metadata display.

---

## Phase 4: User Profiles, Follow Graph & Notifications
**Android Equivalents:** `ProfileScreen.kt`, `ProfileSettingsScreen.kt`, `PhotoManagementDialogs.kt`, `NotificationScreen.kt`, `SocialGraph.kt`, `PushDiagnostics.kt`

- [x] **Profile (`/@username` & `/profile/:section`):** Avatar, cover photo, bio, follower/following counts & lists, posts/reels/photos/reposts tabs, saved/friends/story-archive views, follow/unfollow, block/report user.
- [x] **Profile & Photo Management (`ProfileSettingsScreen`, `PhotoManagementDialogs`):** Edit profile fields, upload/remove avatar & cover via `r2-upload` / `r2-delete`.
- [x] **Notifications (`NotificationScreen`):** Real-time notification feed via Supabase Realtime, mark as read, mark all read, deep-link jump to post/reel/chat/profile.

---

## Phase 5: Real-Time Chat & Translation
**Android Equivalents:** `ChatScreen.kt`, `ChatViewModel.kt`, `ChatTranslationEngine.kt`, `VanishModeHelper.kt`, `SupabaseRealtimeClient.kt`

- [x] Conversation list + unread counts + online/last-seen presence (`Presence.kt`) + New Chat contact picker.
- [x] Real-time 1:1 messaging via Supabase Postgres Changes & Broadcast (`primary:room:*` parity).
- [x] Private R2 media attachments (images, audio/voice notes, video) via authenticated Blob URLs.
- [x] Typing indicators, read receipts (`✓` / `✓✓`), reactions, delete message, vanish mode (`OFF`, `INSTANT`, `1_HOUR`, `24_HOURS`, `7_DAYS`, `1_MONTH`), and Banglish/Bangla ↔ English translation.

---

## Phase 6: Communities — Pages & Groups
**Android Equivalents:** `PagesScreen.kt`, `GroupsScreen.kt`, `PageGroupUtils.kt`

- [x] **Pages (`PagesScreen`):** Browse, create (5 max/account), follow/unfollow, switch acting identity to Page, and view page feed.
- [x] **Groups (`GroupsScreen`):** Browse, create (5 max/account), join/leave (public/private join requests), approve/decline member requests, remove/ban members, group feed & `/join` invite links.

---

## Phase 7: Wallet, Monetization, Rewards & Identity Services
**Android Equivalents:** `WalletScreen.kt`, `WalletViewModel.kt`, `MonetizationScreen.kt`, `MonetizationRepository.kt`, `RewardScreen.kt`, `RewardRepository.kt`, `VerificationBadgeScreen.kt`, `PersonalIdScreens.kt`, `PersonalIdViewModel.kt`, `AdvanceNumberScreens.kt`, `AdvanceNumberViewModel.kt`

- [x] **Wallet (`WalletScreen`):** Coin/balance overview (`wallet_summary`), transaction ledger, withdrawal/payout requests (`request_wallet_withdrawal`), respecting `kill_withdrawals`.
- [x] **Creator Monetization (`MonetizationScreen`):** Eligibility check (`creator_monetization_status` / `page_creator_monetization_status`), earnings dashboard, apply & payout requests, transfer to wallet.
- [x] **Rewards (`RewardScreen`):** Daily quest check-in (`claim_daily_quest_reward`), referral/watch/challenge credit redemption, transfer to wallet & referral invite link.
- [x] **Verification Badge (`VerificationBadgeScreen`):** Active plans (`verification_plans`), Blue/Gold badge application with ID/selfie uploads (`submit_verification_request`), and status tracking.
- [x] **Personal ID & Advance Number (`PersonalIdScreens`, `AdvanceNumberScreens`):** Privacy-isolated Personal ID (`pn_*` RPCs) and isolated-session Advance Number (`avsocial_*` RPCs + SMS OTP).

---

## Phase 8: Live Streaming, Audio/Video Calls, Settings & Safety
**Android Equivalents:** `LiveStreamsScreen.kt`, `IncomingCallActivity.kt`, `AgoraCallManager.kt`, `AgoraLiveManager.kt`, `AgoraTokenService.kt`, `SettingsScreen.kt`, `ModerationCenter.kt`, `DashboardMenuScreen.kt`

- [x] **Agora Web SDK (`agora-rtc-sdk-ng`):**
  - Token generation via existing `generate-agora-token` Supabase Edge Function.
  - 1:1 Audio & Video calls inside active browser sessions + in-app incoming call overlay.
  - Live Streams (`LiveStreamsScreen`): Host broadcast + viewer join + live chat/reactions.
- [x] **Settings, Moderation & Legal (`SettingsScreen`, `ModerationCenter`, `DashboardMenuScreen`):**
  - Privacy, blocked users, security PIN (web equivalent for `BiometricHelper`), session & password management.
  - Help & Support, Privacy Policy & Terms of Service synced live from Supabase `website_settings` table.
  - User-facing moderation/report center & staff moderation queue + creator dashboard menu.

---

## Phase 9: Hardening, Performance & Deployment
- [x] Route-based code splitting (`React.lazy` + `Suspense`) so initial bundle stays small.
- [x] Cross-browser & mobile responsive QA (Chrome, Edge, Safari, mobile viewports).
- [x] Production hosting setup (Cloudflare Pages / Vercel / Nginx SPA fallback) + `.well-known/assetlinks.json` check for `avsocial.app`.
