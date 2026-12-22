import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Wrench } from 'lucide-react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { DownloadProvider } from './contexts/DownloadContext';
import { ShareProvider } from './contexts/ShareContext';
import { usePresenceTracker } from './hooks/useChat';
import { Navbar } from './components/navigation/Navbar';
import { Footer } from './components/navigation/Footer';
import { AdminRoute, ProtectedRoute } from './components/common/RouteGuards';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { usePlatformSettings } from './hooks/useCatalog';
import { HomePage } from './pages/HomePage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { CategoriesPage, MoviesPage, SeriesListPage, TrendingPage } from './pages/CatalogPages';
import { MovieDetailPage } from './pages/MovieDetailPage';
import { SeriesDetailPage } from './pages/SeriesDetailPage';
import { WatchPage } from './pages/WatchPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { SearchPage } from './pages/SearchPage';
import { HistoryPage, MyListPage, ProfilePage } from './pages/UserPages';
import { RequestMoviePage } from './pages/RequestMoviePage';
import { MyRequestsPage } from './pages/MyRequestsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PremiumPage } from './pages/PremiumPage';
import { ChatPage } from './pages/ChatPage';
import { AdminPage } from './pages/AdminPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { TermsPage } from './pages/TermsPage';
import { CopyrightPolicyPage } from './pages/CopyrightPolicyPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { isAdmin } = useAuth();
  const { data: settings } = usePlatformSettings();
  usePresenceTracker();

  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isAdminRoute = pathname.startsWith('/admin');
  const hideChrome = isAuthPage || isAdminRoute;

  const allowAdminBypass = settings?.allowAdminDuringMaintenance !== false;
  const showMaintenance =
    Boolean(settings?.maintenanceMode) &&
    !isAuthPage &&
    !isAdminRoute &&
    !(isAdmin && allowAdminBypass);

  if (showMaintenance) {
    return (
      <div className="min-h-screen bg-[#09090F] text-[#F5F5FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#11111A] border border-white/[0.08] p-8 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-[#E50914]/15 flex items-center justify-center">
            <Wrench className="h-7 w-7 text-[#E50914]" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {settings?.siteName || 'OTT HUB'} is under maintenance
          </h1>
          <p className="text-sm text-[#A1A1B5] leading-relaxed">
            {settings?.maintenanceMessage ||
              'We are performing scheduled improvements to bring you a smoother streaming experience. Please check back shortly.'}
          </p>
          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white"
            >
              Admin Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#080A10] text-white">
      <ScrollToTop />
      {!hideChrome && <Navbar />}
      <main className="flex-1">{children}</main>
      {!hideChrome && <Footer />}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <DownloadProvider>
              <BrowserRouter>
                <ShareProvider>
                  <AppLayout>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/movies" element={<MoviesPage />} />
                    <Route path="/movies/:id" element={<MovieDetailPage />} />
                    <Route path="/series" element={<SeriesListPage />} />
                    <Route path="/series/:id" element={<SeriesDetailPage />} />
                    <Route path="/categories" element={<CategoriesPage />} />
                    <Route path="/trending" element={<TrendingPage />} />
                    <Route path="/search" element={<SearchPage />} />
                    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="/copyright" element={<CopyrightPolicyPage />} />
                    <Route path="/dmca" element={<Navigate to="/copyright" replace />} />
                    <Route
                      path="/watch/movie/:id"
                      element={
                        <ProtectedRoute>
                          <WatchPage mode="movie" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/watch/episode/:id"
                      element={
                        <ProtectedRoute>
                          <WatchPage mode="episode" />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/my-list"
                      element={
                        <ProtectedRoute>
                          <MyListPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/history"
                      element={
                        <ProtectedRoute>
                          <HistoryPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute>
                          <ProfilePage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/downloads"
                      element={
                        <ProtectedRoute>
                          <DownloadsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/request"
                      element={
                        <ProtectedRoute>
                          <RequestMoviePage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/my-requests"
                      element={
                        <ProtectedRoute>
                          <MyRequestsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/notifications"
                      element={
                        <ProtectedRoute>
                          <NotificationsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/premium"
                      element={
                        <ProtectedRoute>
                          <PremiumPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/chat"
                      element={
                        <ProtectedRoute>
                          <ChatPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <AdminRoute>
                          <AdminPage />
                        </AdminRoute>
                      }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                  </AppLayout>
                </ShareProvider>
              </BrowserRouter>
            </DownloadProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
