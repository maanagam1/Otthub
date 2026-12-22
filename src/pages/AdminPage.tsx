import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  Film,
  Flag,
  Gift,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Plus,
  Radio,
  ReceiptIndianRupee,
  Scale,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminLogs,
  fetchAllBannersAdmin,
  fetchAllEpisodesAdmin,
  fetchAllMoviesAdmin,
  fetchAllSeriesAdmin,
  fetchAllUsersAdmin,
  fetchCategories,
  saveMovie,
  savePlatformSettings,
  seedStarterCatalog,
} from '../services/firestore';
import { fetchAllMovieRequestsAdmin } from '../services/requests';
import {
  fetchAdminRoles,
  fetchAllDownloadLogsAdmin,
  fetchAllHomepageSectionsAdmin,
  fetchAllNotificationsAdmin,
  fetchAllReportsAdmin,
  fetchAllReviewsAdmin,
  fetchAllStreamingSourcesAdmin,
  fetchAllWatchProgressAdmin,
  fetchAnalyticsEventsAdmin,
  fetchBackupRecords,
  logSuperAdminAction,
} from '../services/admin';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { usePlatformSettings } from '../hooks/useCatalog';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { ADMIN_ROLE_META, hasAdminPermission, type AdminPermission } from '../lib/permissions';
import { UserAvatar } from '../components/common/UserAvatar';
import { MovieFormModal } from '../components/admin/MovieFormModal';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminContentTab } from '../components/admin/AdminContentTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { AdminRequestsTab } from '../components/admin/AdminRequestsTab';
import { AdminHomepageEditorTab } from '../components/admin/AdminHomepageEditorTab';
import { AdminStreamingSourcesTab } from '../components/admin/AdminStreamingSourcesTab';
import { AdminReviewsTab } from '../components/admin/AdminReviewsTab';
import { AdminNotificationsTab } from '../components/admin/AdminNotificationsTab';
import { AdminAnalyticsTab } from '../components/admin/AdminAnalyticsTab';
import { AdminRolesTab } from '../components/admin/AdminRolesTab';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import { AdminSecurityBackupTab } from '../components/admin/AdminSecurityBackupTab';
import { AdminAuditLogsTab } from '../components/admin/AdminAuditLogsTab';
import { AdminMonetizationOverviewTab } from '../components/admin/AdminMonetizationOverviewTab';
import { AdminTimerSettingsTab } from '../components/admin/AdminTimerSettingsTab';
import { AdminPlansUpiTab } from '../components/admin/AdminPlansUpiTab';
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab';
import { AdminGrantPremiumTab } from '../components/admin/AdminGrantPremiumTab';
import {
  DEFAULT_FREE_PREVIEW_SETTINGS,
  DEFAULT_PREMIUM_PLAN,
  DEFAULT_UPI_SETTINGS,
  fetchAllMembershipsAdmin,
  fetchAllPaymentRequestsAdmin,
  fetchContentPreviewOverrides,
  fetchFreePreviewSettings,
  fetchFreePreviewUsageAllAdmin,
  fetchMembershipPlans,
  fetchMonetizationLogsAdmin,
  fetchUpiPaymentSettings,
} from '../services/monetization';
import {
  DEFAULT_CHAT_SETTINGS,
  fetchChatModerationLogsAdmin,
  fetchChatSettings,
  fetchUserReportsAdmin,
} from '../services/chat';
import { AdminChatModerationTab } from '../components/admin/AdminChatModerationTab';
import {
  fetchAllCopyrightComplaintsAdmin,
  fetchLegalAuditLogsAdmin,
} from '../services/legal';
import { AdminCopyrightTab } from '../components/admin/AdminCopyrightTab';
import type { Movie, MovieRequest } from '../types';

type AdminTab =
  | 'overview'
  | 'content'
  | 'users'
  | 'requests'
  | 'homepage'
  | 'sources'
  | 'moderation'
  | 'notifications'
  | 'analytics'
  | 'roles'
  | 'settings'
  | 'security'
  | 'logs'
  | 'monetization'
  | 'preview_timer'
  | 'plans_upi'
  | 'payments'
  | 'free_grants'
  | 'chat_moderation'
  | 'copyright';

interface NavItemConfig {
  id: AdminTab;
  label: string;
  permission: AdminPermission;
  group: 'Core' | 'Monetization' | 'Engagement' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Dashboard', permission: 'dashboard', group: 'Core', icon: LayoutDashboard },
  { id: 'content', label: 'Movies & Series', permission: 'content', group: 'Core', icon: Film },
  { id: 'homepage', label: 'Homepage Editor', permission: 'homepage', group: 'Core', icon: LayoutTemplate },
  { id: 'sources', label: 'Streaming Sources', permission: 'sources', group: 'Core', icon: Radio },
  { id: 'monetization', label: 'Monetization', permission: 'monetization', group: 'Monetization', icon: Crown },
  { id: 'preview_timer', label: 'Preview Timer', permission: 'monetization', group: 'Monetization', icon: Clock },
  { id: 'plans_upi', label: 'Plans & UPI', permission: 'monetization', group: 'Monetization', icon: CreditCard },
  { id: 'payments', label: 'Payments', permission: 'payments', group: 'Monetization', icon: ReceiptIndianRupee },
  { id: 'free_grants', label: 'Free Grants', permission: 'monetization', group: 'Monetization', icon: Gift },
  { id: 'users', label: 'Users', permission: 'users', group: 'Engagement', icon: Users },
  { id: 'requests', label: 'Movie Requests', permission: 'requests', group: 'Engagement', icon: MessageSquarePlus },
  { id: 'moderation', label: 'Reviews & Reports', permission: 'moderation', group: 'Engagement', icon: Flag },
  { id: 'chat_moderation', label: 'Chat & Moderation', permission: 'chat_moderation', group: 'Engagement', icon: MessageSquare },
  { id: 'copyright', label: 'Copyright & Legal', permission: 'copyright', group: 'System', icon: Scale },
  { id: 'notifications', label: 'Notifications', permission: 'notifications', group: 'Engagement', icon: Bell },
  { id: 'analytics', label: 'Analytics & Reports', permission: 'analytics', group: 'Engagement', icon: BarChart3 },
  { id: 'roles', label: 'Admin Management', permission: 'roles', group: 'System', icon: Shield },
  { id: 'settings', label: 'System Settings', permission: 'settings', group: 'System', icon: Settings },
  { id: 'security', label: 'Security & Backup', permission: 'security', group: 'System', icon: ShieldCheck },
  { id: 'logs', label: 'Audit Logs', permission: 'logs', group: 'System', icon: ScrollText },
];

export function AdminPage() {
  const { user, profile, adminRole, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: settings } = usePlatformSettings();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [movieModal, setMovieModal] = useState<{
    open: boolean;
    editing: Movie | null;
    prefill: Partial<Movie> | null;
  }>({ open: false, editing: null, prefill: null });

  const canContent = hasAdminPermission(adminRole, 'content');
  const canUsers = hasAdminPermission(adminRole, 'users');
  const canRequests = hasAdminPermission(adminRole, 'requests');
  const canHomepage = hasAdminPermission(adminRole, 'homepage');
  const canSources = hasAdminPermission(adminRole, 'sources');
  const canModeration = hasAdminPermission(adminRole, 'moderation');
  const canNotifications = hasAdminPermission(adminRole, 'notifications');
  const canAnalytics = hasAdminPermission(adminRole, 'analytics');
  const canRoles = hasAdminPermission(adminRole, 'roles');
  const canSecurity = hasAdminPermission(adminRole, 'security');
  const canLogs = hasAdminPermission(adminRole, 'logs');
  const canMonetization = hasAdminPermission(adminRole, 'monetization');
  const canPayments = hasAdminPermission(adminRole, 'payments');
  const canChatMod = hasAdminPermission(adminRole, 'chat_moderation');
  const canCopyright = hasAdminPermission(adminRole, 'copyright');

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => hasAdminPermission(adminRole, item.permission)),
    [adminRole]
  );

  const roleMeta = adminRole ? ADMIN_ROLE_META[adminRole] : ADMIN_ROLE_META.ADMIN;

  // Live Firestore queries (gated by role permissions to minimize permission errors)
  const { data: movies = [] } = useQuery({
    queryKey: ['admin-movies'],
    queryFn: () => fetchAllMoviesAdmin(200),
    enabled: canContent || canHomepage || canSources || canRequests || canAnalytics || tab === 'overview',
  });
  const { data: series = [] } = useQuery({
    queryKey: ['admin-series'],
    queryFn: () => fetchAllSeriesAdmin(120),
    enabled: canContent || canHomepage || canRequests || canAnalytics || tab === 'overview',
  });
  const { data: episodes = [] } = useQuery({
    queryKey: ['admin-all-episodes'],
    queryFn: () => fetchAllEpisodesAdmin(250),
    enabled: canContent || canSources || tab === 'overview',
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: fetchCategories,
    enabled: canContent || tab === 'overview',
  });
  const { data: banners = [] } = useQuery({
    queryKey: ['admin-banners'],
    queryFn: fetchAllBannersAdmin,
    enabled: canHomepage || tab === 'overview',
  });
  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => fetchAllUsersAdmin(250),
    enabled: canUsers || canRoles || canNotifications || canAnalytics || tab === 'overview',
  });
  const { data: logs = [] } = useQuery({
    queryKey: ['admin-logs'],
    queryFn: () => fetchAdminLogs(120),
    enabled: canLogs || canSecurity || tab === 'overview',
  });
  const { data: requests = [] } = useQuery({
    queryKey: ['admin-requests'],
    queryFn: () => fetchAllMovieRequestsAdmin(200),
    enabled: canRequests || canAnalytics || tab === 'overview',
  });
  const { data: adminRoles = [] } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: fetchAdminRoles,
    enabled: canRoles || canUsers,
  });
  const { data: homepageSections = [] } = useQuery({
    queryKey: ['admin-homepage-sections'],
    queryFn: fetchAllHomepageSectionsAdmin,
    enabled: canHomepage,
  });
  const { data: streamingSources = [] } = useQuery({
    queryKey: ['admin-streaming-sources'],
    queryFn: fetchAllStreamingSourcesAdmin,
    enabled: canSources,
  });
  const { data: reviews = [] } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: fetchAllReviewsAdmin,
    enabled: canModeration || tab === 'overview',
  });
  const { data: reports = [] } = useQuery({
    queryKey: ['admin-reports'],
    queryFn: fetchAllReportsAdmin,
    enabled: canModeration || canUsers || tab === 'overview',
  });
  const { data: watchProgress = [] } = useQuery({
    queryKey: ['admin-watch-progress'],
    queryFn: () => fetchAllWatchProgressAdmin(300),
    enabled: canAnalytics || tab === 'overview',
  });
  const { data: downloadLogs = [] } = useQuery({
    queryKey: ['admin-download-logs'],
    queryFn: () => fetchAllDownloadLogsAdmin(300),
    enabled: canAnalytics || tab === 'overview',
  });
  const { data: analyticsEvents = [] } = useQuery({
    queryKey: ['admin-analytics-events'],
    queryFn: () => fetchAnalyticsEventsAdmin(300),
    enabled: canAnalytics || canSources || canSecurity,
  });
  const { data: notificationHistory = [] } = useQuery({
    queryKey: ['admin-notifications-history'],
    queryFn: () => fetchAllNotificationsAdmin(120),
    enabled: canNotifications,
  });
  const { data: backups = [] } = useQuery({
    queryKey: ['admin-backups'],
    queryFn: fetchBackupRecords,
    enabled: canSecurity,
  });
  const { data: previewSettings = DEFAULT_FREE_PREVIEW_SETTINGS } = useQuery({
    queryKey: ['monetization', 'freePreviewSettings'],
    queryFn: fetchFreePreviewSettings,
    enabled: canMonetization,
  });
  const { data: previewOverrides = [] } = useQuery({
    queryKey: ['monetization', 'contentPreviewOverrides'],
    queryFn: fetchContentPreviewOverrides,
    enabled: canMonetization,
  });
  const { data: membershipPlans = [DEFAULT_PREMIUM_PLAN] } = useQuery({
    queryKey: ['monetization', 'membershipPlans'],
    queryFn: fetchMembershipPlans,
    enabled: canMonetization || canPayments,
  });
  const { data: upiSettings = DEFAULT_UPI_SETTINGS } = useQuery({
    queryKey: ['monetization', 'upiSettings'],
    queryFn: fetchUpiPaymentSettings,
    enabled: canMonetization || canPayments,
  });
  const { data: paymentRequests = [] } = useQuery({
    queryKey: ['admin-payment-requests'],
    queryFn: fetchAllPaymentRequestsAdmin,
    enabled: canMonetization || canPayments,
  });
  const { data: allMemberships = [] } = useQuery({
    queryKey: ['admin-memberships'],
    queryFn: fetchAllMembershipsAdmin,
    enabled: canMonetization || canPayments,
  });
  const { data: previewUsageAll = [] } = useQuery({
    queryKey: ['admin-preview-usage'],
    queryFn: fetchFreePreviewUsageAllAdmin,
    enabled: canMonetization,
  });
  const { data: monetizationLogs = [] } = useQuery({
    queryKey: ['admin-monetization-logs'],
    queryFn: fetchMonetizationLogsAdmin,
    enabled: canMonetization || canPayments,
  });
  const { data: chatSettings = DEFAULT_CHAT_SETTINGS } = useQuery({
    queryKey: ['admin-chat-settings'],
    queryFn: fetchChatSettings,
    enabled: canChatMod,
  });
  const { data: userReports = [] } = useQuery({
    queryKey: ['admin-user-reports'],
    queryFn: fetchUserReportsAdmin,
    enabled: canChatMod,
  });
  const { data: chatModLogs = [] } = useQuery({
    queryKey: ['admin-chat-mod-logs'],
    queryFn: fetchChatModerationLogsAdmin,
    enabled: canChatMod,
  });
  const { data: copyrightComplaints = [] } = useQuery({
    queryKey: ['admin-copyright-complaints'],
    queryFn: fetchAllCopyrightComplaintsAdmin,
    enabled: canCopyright,
  });
  const { data: legalAuditLogs = [] } = useQuery({
    queryKey: ['admin-legal-audit-logs'],
    queryFn: fetchLegalAuditLogsAdmin,
    enabled: canCopyright,
  });

  const refreshAll = () => {
    const keys = [
      'admin-movies',
      'admin-series',
      'admin-all-episodes',
      'admin-categories',
      'admin-banners',
      'admin-users',
      'admin-logs',
      'admin-requests',
      'admin-roles',
      'admin-homepage-sections',
      'admin-streaming-sources',
      'admin-reviews',
      'admin-reports',
      'admin-watch-progress',
      'admin-download-logs',
      'admin-analytics-events',
      'admin-notifications-history',
      'admin-backups',
      'movies',
      'series',
      'banners',
      'categories',
      'homepageSections',
      'platformSettings',
      'notifications',
      'monetization',
      'admin-payment-requests',
      'admin-memberships',
      'admin-preview-usage',
      'admin-monetization-logs',
      'admin-chat-settings',
      'admin-user-reports',
      'admin-chat-mod-logs',
      'admin-copyright-complaints',
      'admin-legal-audit-logs',
    ];
    keys.forEach((k) => {
      void queryClient.invalidateQueries({ queryKey: [k] });
    });
  };

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'Pending').length,
    [requests]
  );
  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports]
  );
  const pendingChatReportsCount = useMemo(
    () => userReports.filter((r) => r.status === 'pending' || r.status === 'reviewing').length,
    [userReports]
  );
  const openCopyrightCount = useMemo(
    () =>
      copyrightComplaints.filter(
        (c) => c.status === 'Submitted' || c.status === 'Under Review' || c.status === 'Action Required'
      ).length,
    [copyrightComplaints]
  );
  const playbackErrors = useMemo(
    () => analyticsEvents.filter((e) => e.eventType === 'playback_error'),
    [analyticsEvents]
  );
  const securityEvents = useMemo(
    () =>
      analyticsEvents.filter(
        (e) =>
          e.eventType === 'admin_login' ||
          e.eventType === 'admin_logout' ||
          e.eventType === 'failed_login'
      ),
    [analyticsEvents]
  );

  // Global quick search across Movies, Series, Users, Requests
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; label: string; sub: string; targetTab: AdminTab; badge: string }> = [];
    if (canContent) {
      movies
        .filter((m) => m.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((m) =>
          results.push({ id: `m-${m.id}`, label: m.title, sub: `${m.year} · ${m.language}`, targetTab: 'content', badge: 'Movie' })
        );
      series
        .filter((s) => s.title.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((s) =>
          results.push({ id: `s-${s.id}`, label: s.title, sub: `${s.year} · ${s.language}`, targetTab: 'content', badge: 'Series' })
        );
    }
    if (canUsers) {
      users
        .filter((u) => (u.displayName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((u) =>
          results.push({ id: `u-${u.uid}`, label: u.fullName || u.displayName, sub: u.email, targetTab: 'users', badge: 'User' })
        );
    }
    if (canRequests) {
      requests
        .filter((r) => r.title.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((r) =>
          results.push({ id: `r-${r.requestId}`, label: r.title, sub: `${r.status} · ${r.releaseYear}`, targetTab: 'requests', badge: 'Request' })
        );
    }
    return results.slice(0, 10);
  }, [globalSearch, movies, series, users, requests, canContent, canUsers, canRequests]);

  const handleSeed = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const res = await seedStarterCatalog(user.uid, user.email || '');
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'ADMIN',
        action: 'Seeded Starter Catalog',
        targetType: 'catalog',
        details: `${res.movies} movies, ${res.series} series`,
        result: 'success',
      });
      refreshAll();
      showToast('Starter catalog published', `Added ${res.movies} movies and ${res.series} web series.`, 'success');
    } catch (err) {
      showToast('Seed failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveMovie = async (
    data: Omit<Movie, 'id' | 'createdAt' | 'updatedAt' | 'views'>,
    existingId?: string
  ) => {
    if (!user) return;
    const id = await saveMovie(data, existingId);
    await logSuperAdminAction({
      adminUid: user.uid,
      adminEmail: user.email || '',
      actorRole: adminRole || 'ADMIN',
      action: existingId ? 'Updated Movie' : 'Created Movie',
      targetType: 'movie',
      targetId: id,
      details: `${data.title} (${data.status})`,
      result: 'success',
    });
    refreshAll();
    showToast(existingId ? 'Movie updated' : 'Movie created', data.title, 'success');
  };

  const handleCreateMovieFromRequest = (req: MovieRequest) => {
    setMovieModal({
      open: true,
      editing: null,
      prefill: {
        title: req.title,
        year: req.releaseYear,
        language: req.language,
        description: req.description || '',
        genres: req.genre ? [req.genre] : ['General'],
        posterUrl: req.posterURL || '',
        status: 'draft',
      },
    });
  };

  const handleLogout = async () => {
    try {
      if (user) {
        await logSuperAdminAction({
          adminUid: user.uid,
          adminEmail: user.email || '',
          actorRole: adminRole || 'ADMIN',
          action: 'Admin Logout',
          targetType: 'session',
          details: 'Signed out from Super Admin Control Centre',
          result: 'success',
        });
      }
      await logout();
      navigate('/');
    } catch {
      navigate('/');
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === tab);
  const canNavigateTo = (target: string) => {
    const found = NAV_ITEMS.find((n) => n.id === target);
    if (found && hasAdminPermission(adminRole, found.permission)) {
      setTab(found.id);
    }
  };

  const renderSidebarLinks = (mobile = false) => {
    const groups: Array<'Core' | 'Monetization' | 'Engagement' | 'System'> = ['Core', 'Monetization', 'Engagement', 'System'];
    const pendingPaymentsCount = paymentRequests.filter(
      (p) => p.status === 'Pending' || p.status === 'Under Review'
    ).length;
    return (
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {groups.map((group) => {
          const items = visibleNavItems.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              {(!sidebarCollapsed || mobile) && (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666680]">
                  {group}
                </p>
              )}
              {items.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                const badgeCount =
                  id === 'requests'
                    ? pendingRequestsCount
                    : id === 'moderation'
                    ? pendingReportsCount
                    : id === 'chat_moderation'
                    ? pendingChatReportsCount
                    : id === 'copyright'
                    ? openCopyrightCount
                    : id === 'payments'
                    ? pendingPaymentsCount
                    : 0;
                return (
                  <button
                    key={id}
                    type="button"
                    title={sidebarCollapsed && !mobile ? label : undefined}
                    onClick={() => {
                      setTab(id);
                      setMobileMenuOpen(false);
                    }}
                    className={`group relative w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#E50914] text-white shadow-lg shadow-[#E50914]/20'
                        : 'text-[#A1A1B5] hover:bg-white/[0.06] hover:text-white'
                    } ${sidebarCollapsed && !mobile ? 'justify-center' : ''}`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#8D8DA6] group-hover:text-white'}`} />
                    {(!sidebarCollapsed || mobile) && (
                      <>
                        <span className="truncate flex-1 text-left">{label}</span>
                        {badgeCount > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              active ? 'bg-black/30 text-white' : 'bg-[#E50914]/20 text-[#FCA5A5]'
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="min-h-screen bg-[#09090F] text-[#F5F5FA] flex">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#0D0D15] border-r border-white/[0.07] sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#E50914] flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="font-display text-sm font-bold tracking-wide text-white truncate">
                  {settings?.siteName || 'OTT HUB'}
                </p>
                <p className="text-[10px] text-[#E50914] font-semibold tracking-[0.12em] uppercase">
                  Control Centre
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-[#A1A1B5]"
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {renderSidebarLinks(false)}

        <div className="p-3 border-t border-white/[0.07]">
          <Link
            to="/"
            className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[#A1A1B5] hover:bg-white/[0.06] hover:text-white ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Back to Viewer App</span>}
          </Link>
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[85vw] bg-[#0D0D15] border-r border-white/[0.08] flex flex-col h-full z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-[#E50914] flex items-center justify-center">
                  <Activity className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-white">{settings?.siteName || 'OTT HUB'}</p>
                  <p className="text-[10px] text-[#E50914] font-semibold uppercase tracking-widest">Control Centre</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-lg text-[#A1A1B5] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
            <div className="p-3 border-t border-white/[0.07]">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-[#A1A1B5] hover:bg-white/[0.06] hover:text-white"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Back to Viewer App</span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Control Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#09090F]/90 backdrop-blur-xl border-b border-white/[0.07] px-4 sm:px-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg bg-white/[0.05] text-white hover:bg-white/[0.1]"
          >
            <Menu className="h-4 w-4" />
          </button>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search movies, series, users, requests..."
              className="w-full rounded-xl bg-[#11111A] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#666680] focus:outline-none focus:border-[#8B5CF6]"
            />
            {searchFocused && globalSearch.trim() && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[#141420] border border-white/10 shadow-2xl overflow-hidden z-40">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[#8D8DA6]">No matching records found.</p>
                ) : (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={() => {
                        setTab(item.targetTab);
                        setGlobalSearch('');
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.05] border-b border-white/[0.04] last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{item.label}</p>
                        <p className="text-[11px] text-[#8D8DA6] truncate">{item.sub}</p>
                      </div>
                      <span className="shrink-0 rounded-md bg-white/[0.08] px-2 py-0.5 text-[10px] text-[#C4B5FD]">
                        {item.badge}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {/* Quick Actions */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Quick Action</span>
              </button>
              {quickOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setQuickOpen(false)} />
                  <div className="absolute right-0 mt-2 w-48 rounded-xl bg-[#141420] border border-white/10 shadow-2xl py-1.5 z-40 text-xs">
                    {canContent && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickOpen(false);
                          setMovieModal({ open: true, editing: null, prefill: null });
                        }}
                        className="w-full px-3.5 py-2 text-left text-white hover:bg-white/[0.06] flex items-center gap-2"
                      >
                        <Film className="h-3.5 w-3.5 text-[#8B5CF6]" /> Add Movie
                      </button>
                    )}
                    {canHomepage && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickOpen(false);
                          setTab('homepage');
                        }}
                        className="w-full px-3.5 py-2 text-left text-white hover:bg-white/[0.06] flex items-center gap-2"
                      >
                        <LayoutTemplate className="h-3.5 w-3.5 text-sky-400" /> Edit Homepage
                      </button>
                    )}
                    {canNotifications && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickOpen(false);
                          setTab('notifications');
                        }}
                        className="w-full px-3.5 py-2 text-left text-white hover:bg-white/[0.06] flex items-center gap-2"
                      >
                        <Bell className="h-3.5 w-3.5 text-amber-400" /> Send Notification
                      </button>
                    )}
                    <Link
                      to="/"
                      onClick={() => setQuickOpen(false)}
                      className="w-full px-3.5 py-2 text-left text-[#D4D4E4] hover:bg-white/[0.06] flex items-center gap-2"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open Live Site
                    </Link>
                  </div>
                </>
              )}
            </div>

            {/* Notification Bell */}
            {(canRequests || canModeration) && (
              <button
                type="button"
                onClick={() => setTab(pendingRequestsCount > 0 && canRequests ? 'requests' : 'moderation')}
                aria-label="Pending admin alerts"
                className="relative p-2 rounded-lg bg-[#11111A] border border-white/[0.07] text-[#A1A1B5] hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {pendingRequestsCount + pendingReportsCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#E50914] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {pendingRequestsCount + pendingReportsCount}
                  </span>
                )}
              </button>
            )}

            {/* Admin Profile & Role Badge */}
            <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-white/[0.08]">
              <UserAvatar
                src={profile?.photoURL || user?.photoURL || ''}
                name={profile?.fullName || profile?.displayName || user?.displayName || 'Admin'}
                size="sm"
              />
              <div className="leading-tight">
                <p className="text-xs font-semibold text-white truncate max-w-[120px]">
                  {profile?.fullName || profile?.displayName || 'Admin'}
                </p>
                <span
                  className={`inline-block mt-0.5 rounded px-1.5 py-[1px] text-[9px] font-bold tracking-wider border ${roleMeta.badgeClass}`}
                >
                  {roleMeta.shortLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Logout"
              title="Sign out"
              className="p-2 rounded-lg bg-[#11111A] border border-white/[0.07] text-[#A1A1B5] hover:text-[#FCA5A5] hover:border-[#E50914]/30"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8B5CF6]">
                {activeNav?.group || 'Control Centre'}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                {activeNav?.label || 'Dashboard'}
              </h1>
            </div>
            <span className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border md:hidden ${roleMeta.badgeClass}`}>
              {roleMeta.shortLabel}
            </span>
          </div>

          {tab === 'overview' && (
            <AdminOverviewTab
              users={users}
              movies={movies}
              series={series}
              episodes={episodes}
              requests={requests}
              reviews={reviews}
              watchProgress={watchProgress}
              downloadLogs={downloadLogs}
              logs={logs}
              onRefresh={refreshAll}
              onNavigate={canNavigateTo}
            />
          )}

          {tab === 'content' && canContent && (
            <AdminContentTab
              movies={movies}
              series={series}
              categories={categories}
              approvedDomains={settings?.approvedEmbedDomains || []}
              onAddMovie={() => setMovieModal({ open: true, editing: null, prefill: null })}
              onEditMovie={(m) => setMovieModal({ open: true, editing: m, prefill: null })}
              onSeedStarter={() => void handleSeed()}
              seeding={seeding}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'users' && canUsers && (
            <AdminUsersTab
              users={users}
              adminRoles={adminRoles}
              reports={reports}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'requests' && canRequests && (
            <AdminRequestsTab
              movies={movies}
              series={series}
              onCreateMovieFromRequest={canContent ? handleCreateMovieFromRequest : undefined}
            />
          )}

          {tab === 'homepage' && canHomepage && (
            <AdminHomepageEditorTab
              sections={homepageSections}
              banners={banners}
              movies={movies}
              series={series}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'sources' && canSources && (
            <AdminStreamingSourcesTab
              sources={streamingSources}
              movies={movies}
              episodes={episodes}
              settings={settings}
              playbackErrors={playbackErrors}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'moderation' && canModeration && (
            <AdminReviewsTab reviews={reviews} reports={reports} onRefresh={refreshAll} />
          )}

          {tab === 'notifications' && canNotifications && (
            <AdminNotificationsTab
              history={notificationHistory}
              users={users}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'analytics' && canAnalytics && (
            <AdminAnalyticsTab
              users={users}
              movies={movies}
              series={series}
              requests={requests}
              watchProgress={watchProgress}
              downloadLogs={downloadLogs}
              analyticsEvents={analyticsEvents}
            />
          )}

          {tab === 'roles' && canRoles && (
            <AdminRolesTab roles={adminRoles} users={users} onRefresh={refreshAll} />
          )}

          {tab === 'settings' && hasAdminPermission(adminRole, 'settings') && (
            <AdminSettingsTab settings={settings} onRefresh={refreshAll} />
          )}

          {tab === 'security' && canSecurity && (
            <AdminSecurityBackupTab
              backups={backups}
              logs={logs}
              securityEvents={securityEvents}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'logs' && canLogs && <AdminAuditLogsTab logs={logs} />}

          {tab === 'monetization' && canMonetization && (
            <AdminMonetizationOverviewTab
              users={users}
              memberships={allMemberships}
              payments={paymentRequests}
              previewUsage={previewUsageAll}
              logs={monetizationLogs}
            />
          )}

          {tab === 'preview_timer' && canMonetization && (
            <AdminTimerSettingsTab
              settings={previewSettings}
              overrides={previewOverrides}
              movies={movies}
              episodes={episodes}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'plans_upi' && canMonetization && (
            <AdminPlansUpiTab
              plans={membershipPlans}
              upiSettings={upiSettings}
              isSuperAdmin={adminRole === 'SUPER_ADMIN'}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'payments' && canPayments && (
            <AdminPaymentsTab
              payments={paymentRequests}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'free_grants' && canMonetization && (
            <AdminGrantPremiumTab
              users={users}
              plans={membershipPlans}
              memberships={allMemberships}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'chat_moderation' && canChatMod && (
            <AdminChatModerationTab
              settings={chatSettings}
              reports={userReports}
              moderationLogs={chatModLogs}
              users={users}
              canEditSettings={adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN'}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'copyright' && canCopyright && (
            <AdminCopyrightTab
              complaints={copyrightComplaints}
              auditLogs={legalAuditLogs}
              movies={movies}
              settings={settings}
              actor={{
                uid: user?.uid || '',
                email: user?.email || '',
                role: adminRole || 'ADMIN',
              }}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>

      {movieModal.open && (
        <MovieFormModal
          initial={movieModal.editing}
          prefill={movieModal.prefill}
          approvedDomains={settings?.approvedEmbedDomains || []}
          onApproveDomain={async (domain) => {
            if (!user) return;
            const current = settings?.approvedEmbedDomains || [];
            const next = Array.from(new Set([...current, domain.toLowerCase()]));
            await savePlatformSettings(
              {
                siteName: settings?.siteName || 'OTT HUB',
                tagline: settings?.tagline || 'Your Entertainment. Your Universe.',
                description: settings?.description || '',
                announcement: settings?.announcement || '',
                approvedEmbedDomains: next,
                maxSimultaneousDownloads: settings?.maxSimultaneousDownloads || 2,
              },
              user.uid
            );
            refreshAll();
            showToast('Domain approved', `${domain} added to allowed embed domains.`, 'success');
          }}
          onClose={() => setMovieModal({ open: false, editing: null, prefill: null })}
          onSave={handleSaveMovie}
        />
      )}
    </div>
  );
}
