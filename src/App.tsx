import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CallProvider } from './contexts/CallContext';
import { RightRailPanelProvider } from './contexts/RightRailPanelContext';
import { AppShell } from './components/AppShell';
import { CallOverlay } from './components/CallOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicSharedShell } from './components/PublicSharedShell';

const AdvanceNumberPage = lazy(() =>
  import('./pages/AdvanceNumberPage').then((m) => ({ default: m.AdvanceNumberPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const BannedPage = lazy(() =>
  import('./pages/BannedPage').then((m) => ({ default: m.BannedPage }))
);
const CommunityPage = lazy(() =>
  import('./pages/CommunityPage').then((m) => ({ default: m.CommunityPage }))
);
const CreatePage = lazy(() =>
  import('./pages/CreatePage').then((m) => ({ default: m.CreatePage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const JoinInvitePage = lazy(() =>
  import('./pages/JoinInvitePage').then((m) => ({ default: m.JoinInvitePage }))
);
const LegalSupportPage = lazy(() =>
  import('./pages/LegalSupportPage').then((m) => ({ default: m.LegalSupportPage }))
);
const LiveStreamsPage = lazy(() =>
  import('./pages/LiveStreamsPage').then((m) => ({ default: m.LiveStreamsPage }))
);
const MaintenancePage = lazy(() =>
  import('./pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage }))
);
const MessagesPage = lazy(() =>
  import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage }))
);
const ModerationPage = lazy(() =>
  import('./pages/ModerationPage').then((m) => ({ default: m.ModerationPage }))
);
const MonetizationPage = lazy(() =>
  import('./pages/MonetizationPage').then((m) => ({ default: m.MonetizationPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const PersonalIdPage = lazy(() =>
  import('./pages/PersonalIdPage').then((m) => ({ default: m.PersonalIdPage }))
);
const PostDetailPage = lazy(() =>
  import('./pages/PostDetailPage').then((m) => ({ default: m.PostDetailPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const ProfileSectionPage = lazy(() =>
  import('./pages/ProfileSectionPage').then((m) => ({ default: m.ProfileSectionPage }))
);
const ReelsPage = lazy(() =>
  import('./pages/ReelsPage').then((m) => ({ default: m.ReelsPage }))
);
const RewardsPage = lazy(() =>
  import('./pages/RewardsPage').then((m) => ({ default: m.RewardsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SharedGroupPage = lazy(() =>
  import('./pages/SharedGroupPage').then((m) => ({ default: m.SharedGroupPage }))
);
const VerificationPage = lazy(() =>
  import('./pages/VerificationPage').then((m) => ({ default: m.VerificationPage }))
);
const WalletPage = lazy(() =>
  import('./pages/WalletPage').then((m) => ({ default: m.WalletPage }))
);

const PageFallback: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center text-xs font-semibold text-gray-500 dark:text-zinc-400">
    Loading page...
  </div>
);

const AuthRedirectAfterSignIn: React.FC = () => {
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect');
  const safeTarget = redirect && redirect.startsWith('/') ? redirect : '/';
  return <Navigate to={safeTarget} replace />;
};

const PublicHandleOrAuthGate: React.FC = () => {
  const location = useLocation();
  if (location.pathname.startsWith('/@')) {
    return (
      <PublicSharedShell>
        <ProfilePage />
      </PublicSharedShell>
    );
  }
  return <Navigate to="/auth" replace />;
};

const AuthenticatedApp: React.FC = () => {
  const { session, user, config, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F9FAFB] text-gray-500 dark:bg-[#0F1014] dark:text-zinc-400 flex items-center justify-center text-sm">
        Connecting to AvSocial...
      </div>
    );
  }

  const isPrivileged = ['ADMIN', 'SUPER_ADMIN'].includes(String(user?.role || '').toUpperCase());
  if (config.app.maintenance_mode && !isPrivileged) {
    return (
      <Suspense fallback={<PageFallback />}>
        <MaintenancePage />
      </Suspense>
    );
  }

  return (
    <ErrorBoundary>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Public Legal & Support routes synced with AvSocial Admin */}
          <Route path="/legal/privacy" element={<LegalSupportPage section="privacy" />} />
          <Route path="/legal/terms" element={<LegalSupportPage section="terms" />} />
          <Route path="/support" element={<LegalSupportPage section="support" />} />

          {!session ? (
            <>
              <Route path="/auth" element={<AuthPage />} />
              {/* Public Shared Deep-Link Pages */}
              <Route
                path="/post/:id"
                element={
                  <PublicSharedShell>
                    <PostDetailPage />
                  </PublicSharedShell>
                }
              />
              <Route
                path="/video/:id"
                element={
                  <PublicSharedShell>
                    <PostDetailPage />
                  </PublicSharedShell>
                }
              />
              <Route
                path="/reel/:id"
                element={
                  <PublicSharedShell>
                    <ReelsPage />
                  </PublicSharedShell>
                }
              />
              <Route
                path="/group/:id"
                element={
                  <PublicSharedShell>
                    <SharedGroupPage />
                  </PublicSharedShell>
                }
              />
              <Route
                path="/live/:id"
                element={
                  <PublicSharedShell>
                    <LiveStreamsPage />
                  </PublicSharedShell>
                }
              />
              <Route
                path="/join"
                element={
                  <PublicSharedShell>
                    <JoinInvitePage />
                  </PublicSharedShell>
                }
              />
              <Route path="/:handle" element={<PublicHandleOrAuthGate />} />
              <Route path="*" element={<Navigate to="/auth" replace />} />
            </>
          ) : user?.is_banned ? (
            <>
              <Route path="*" element={<BannedPage />} />
            </>
          ) : (
            <Route
              path="*"
              element={
                <CallProvider>
                  <RightRailPanelProvider>
                    <AppShell>
                      <ErrorBoundary>
                        <Suspense fallback={<PageFallback />}>
                          <Routes>
                            <Route path="/auth" element={<AuthRedirectAfterSignIn />} />
                            <Route path="/dashboard" element={<DashboardPage />} />

                            {/* Phase 2: Feed, Stories, Create & Explore */}
                            <Route path="/" element={<HomePage />} />
                            <Route path="/explore" element={<ExplorePage />} />
                            <Route path="/create" element={<CreatePage />} />

                            {/* Phase 3: Reels */}
                            <Route path="/reels" element={<ReelsPage />} />

                            {/* Phase 4: Profile & Notifications */}
                            <Route path="/profile/:section" element={<ProfileSectionPage />} />
                            <Route path="/notifications" element={<NotificationsPage />} />

                            {/* Phase 5: Real-Time Chat */}
                            <Route path="/messages" element={<MessagesPage />} />

                            {/* Phase 6: Pages & Groups */}
                            <Route path="/pages" element={<CommunityPage type="PAGE" />} />
                            <Route path="/groups" element={<CommunityPage type="GROUP" />} />
                            <Route path="/group/:id" element={<SharedGroupPage />} />

                            {/* Phase 7: Wallet, Monetization, Rewards & Identity */}
                            <Route path="/wallet" element={<WalletPage />} />
                            <Route path="/monetization" element={<MonetizationPage />} />
                            <Route path="/rewards" element={<RewardsPage />} />
                            <Route path="/verification" element={<VerificationPage />} />
                            <Route path="/personal-id" element={<PersonalIdPage />} />
                            <Route path="/advance-number" element={<AdvanceNumberPage />} />

                            {/* Phase 8: Live Streams, Calls, Settings & Moderation */}
                            <Route path="/live" element={<LiveStreamsPage />} />
                            <Route path="/live/:id" element={<LiveStreamsPage />} />
                            <Route path="/settings" element={<SettingsPage />} />
                            <Route path="/moderation" element={<ModerationPage />} />

                            {/* Deep-link routes matching Android App Links */}
                            <Route path="/post/:id" element={<PostDetailPage />} />
                            <Route path="/video/:id" element={<PostDetailPage />} />
                            <Route path="/reel/:id" element={<ReelsPage />} />
                            <Route path="/join" element={<JoinInvitePage />} />
                            <Route path="/:handle" element={<ProfilePage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                          </Routes>
                        </Suspense>
                      </ErrorBoundary>
                    </AppShell>
                    <CallOverlay />
                  </RightRailPanelProvider>
                </CallProvider>
              }
            />
          )}
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </BrowserRouter>
  );
};
