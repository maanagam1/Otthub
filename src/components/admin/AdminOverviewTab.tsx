import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Clock,
  Download,
  Eye,
  Film,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  Star,
  Tv,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { getMillis } from '../../services/admin';
import { formatRelativeTime, formatViews } from '../../utils/format';
import type {
  AdminLog,
  DownloadLogItem,
  Episode,
  Movie,
  MovieRequest,
  ReviewItem,
  Series,
  UserProfile,
  WatchProgressItem,
} from '../../types';

type DateRangeKey = 'today' | '7d' | '30d' | '90d' | 'custom';

interface AdminOverviewTabProps {
  users: UserProfile[];
  movies: Movie[];
  series: Series[];
  episodes: Episode[];
  requests: MovieRequest[];
  reviews: ReviewItem[];
  watchProgress: WatchProgressItem[];
  downloadLogs: DownloadLogItem[];
  logs: AdminLog[];
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
}

function getCutoffMs(range: DateRangeKey, customStart: string, customEnd: string): { start: number; end: number } {
  const now = Date.now();
  const end = range === 'custom' && customEnd ? new Date(customEnd + 'T23:59:59').getTime() : now;
  if (range === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return { start: d.getTime(), end };
  }
  if (range === '7d') return { start: now - 7 * 86400_000, end };
  if (range === '30d') return { start: now - 30 * 86400_000, end };
  if (range === '90d') return { start: now - 90 * 86400_000, end };
  const start = customStart ? new Date(customStart + 'T00:00:00').getTime() : 0;
  return { start, end };
}

function formatWatchTime(seconds: number): string {
  if (!seconds || seconds <= 0) return '0m';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function AdminOverviewTab({
  users,
  movies,
  series,
  episodes,
  requests,
  reviews,
  watchProgress,
  downloadLogs,
  logs,
  onRefresh,
  onNavigate,
}: AdminOverviewTabProps) {
  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { start, end } = useMemo(
    () => getCutoffMs(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const metrics = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const newUsersToday = users.filter((u) => getMillis(u.createdAt) >= todayMs).length;
    const activeUsers = users.filter((u) => {
      const last = getMillis(u.lastLoginAt) || getMillis(u.updatedAt);
      return u.status === 'active' && last >= start && last <= end;
    }).length;
    const pendingRequests = requests.filter((r) => r.status === 'Pending' || r.status === 'Under Review').length;
    const totalViews =
      movies.reduce((s, m) => s + (m.views || 0), 0) +
      series.reduce((s, sr) => s + (sr.views || 0), 0);
    const totalWatchSeconds = watchProgress.reduce((s, p) => s + (p.progressSeconds || 0), 0);
    const completedDownloads = downloadLogs.filter((d) => d.status === 'completed').length;

    return {
      totalUsers: users.length,
      activeUsers,
      newUsersToday,
      totalMovies: movies.length,
      totalSeries: series.length,
      totalEpisodes: episodes.length,
      totalRequests: requests.length,
      pendingRequests,
      totalReviews: reviews.length,
      totalViews,
      totalWatchSeconds,
      completedDownloads,
      totalDownloadLogs: downloadLogs.length,
    };
  }, [users, movies, series, episodes, requests, reviews, watchProgress, downloadLogs, start, end]);

  const registrationTrend = useMemo(() => {
    const buckets = new Map<string, number>();
    users.forEach((u) => {
      const ms = getMillis(u.createdAt);
      if (!ms || ms < start || ms > end) return;
      const day = new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.set(day, (buckets.get(day) || 0) + 1);
    });
    return Array.from(buckets.entries()).map(([date, count]) => ({ date, count }));
  }, [users, start, end]);

  const topContentData = useMemo(() => {
    return [...movies, ...series]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 7)
      .map((item) => ({
        name: item.title.length > 14 ? `${item.title.slice(0, 14)}…` : item.title,
        views: item.views || 0,
      }));
  }, [movies, series]);

  const topCategories = useMemo(() => {
    const map = new Map<string, number>();
    [...movies, ...series].forEach((item) => {
      (item.genres || []).forEach((g) => {
        if (!g) return;
        map.set(g, (map.get(g) || 0) + 1);
      });
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));
  }, [movies, series]);

  const mostRequested = useMemo(() => {
    return [...requests]
      .filter((r) => r.status !== 'Cancelled')
      .sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0))
      .slice(0, 5);
  }, [requests]);

  const mostActiveUsers = useMemo(() => {
    const counts = new Map<string, number>();
    watchProgress.forEach((wp) => {
      counts.set(wp.userId, (counts.get(wp.userId) || 0) + Math.round((wp.progressSeconds || 0) / 60));
    });
    return users
      .map((u) => ({ user: u, minutes: counts.get(u.uid) || 0 }))
      .filter((x) => x.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 5);
  }, [users, watchProgress]);

  const kpis = [
    { label: 'Total Users', value: metrics.totalUsers, icon: Users, accent: 'text-white', bg: 'bg-white/5', tab: 'users' },
    { label: 'Active Users', value: metrics.activeUsers, icon: UserCheck, accent: 'text-emerald-300', bg: 'bg-emerald-500/10', tab: 'users' },
    { label: 'New Users Today', value: metrics.newUsersToday, icon: UserPlus, accent: 'text-sky-300', bg: 'bg-sky-500/10', tab: 'users' },
    { label: 'Total Movies', value: metrics.totalMovies, icon: Film, accent: 'text-[#FCA5A5]', bg: 'bg-[#E50914]/15', tab: 'content' },
    { label: 'Web Series', value: metrics.totalSeries, icon: Tv, accent: 'text-[#C4B5FD]', bg: 'bg-[#8B5CF6]/15', tab: 'content' },
    { label: 'Total Episodes', value: metrics.totalEpisodes, icon: Activity, accent: 'text-[#DDD6FE]', bg: 'bg-[#8B5CF6]/10', tab: 'content' },
    { label: 'Movie Requests', value: metrics.totalRequests, icon: MessageSquarePlus, accent: 'text-white', bg: 'bg-white/5', tab: 'requests' },
    { label: 'Pending Requests', value: metrics.pendingRequests, icon: ShieldAlert, accent: 'text-amber-300', bg: 'bg-amber-500/15', tab: 'requests' },
    { label: 'Total Reviews', value: metrics.totalReviews, icon: Star, accent: 'text-amber-200', bg: 'bg-amber-500/10', tab: 'reviews' },
    { label: 'Video Views', value: formatViews(metrics.totalViews), icon: Eye, accent: 'text-[#FCA5A5]', bg: 'bg-[#E50914]/15', tab: 'analytics' },
    { label: 'Watch Time', value: formatWatchTime(metrics.totalWatchSeconds), icon: Clock, accent: 'text-sky-300', bg: 'bg-sky-500/10', tab: 'analytics' },
    { label: 'Auth Downloads', value: `${metrics.completedDownloads}/${metrics.totalDownloadLogs}`, icon: Download, accent: 'text-emerald-300', bg: 'bg-emerald-500/10', tab: 'analytics' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Control Centre Overview</h2>
          <p className="text-xs text-[#8D8DA6] mt-0.5">Live metrics computed strictly from Cloud Firestore records.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#11111A] border border-white/[0.08] p-1">
            {(
              [
                ['today', 'Today'],
                ['7d', '7D'],
                ['30d', '30D'],
                ['90d', '90D'],
                ['custom', 'Custom'],
              ] as Array<[DateRangeKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  range === key ? 'bg-[#E50914] text-white' : 'text-[#A1A1B5] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg bg-[#11111A] border border-white/10 px-2 py-1.5 text-xs text-white"
              />
              <span className="text-[#707089] text-xs">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg bg-[#11111A] border border-white/10 px-2 py-1.5 text-xs text-white"
              />
            </div>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] px-3 py-2 text-xs font-medium text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => onNavigate(k.tab)}
              className="text-left rounded-xl bg-[#11111A] hover:bg-[#161623] border border-white/[0.06] hover:border-white/[0.14] p-4 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#8D8DA6] truncate pr-1">{k.label}</span>
                <span className={`p-1.5 rounded-lg ${k.bg}`}>
                  <Icon className={`h-3.5 w-3.5 ${k.accent}`} />
                </span>
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-white tabular-nums">{k.value}</p>
            </button>
          );
        })}
      </div>

      {/* Primary Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-base font-semibold text-white mb-1">Popular Movies & Series</h3>
          <p className="text-[11px] text-[#707089] mb-4">Cumulative views from catalog records</p>
          {topContentData.length === 0 ? (
            <div className="h-[230px] flex items-center justify-center text-xs text-[#8D8DA6]">
              Publish movies or web series to populate view statistics.
            </div>
          ) : (
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topContentData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#171724', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="views" fill="#E50914" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-base font-semibold text-white mb-1">User Registrations ({range.toUpperCase()})</h3>
          <p className="text-[11px] text-[#707089] mb-4">New accounts created within the selected period</p>
          {registrationTrend.length === 0 ? (
            <div className="h-[230px] flex items-center justify-center text-xs text-[#8D8DA6]">
              No registrations recorded in this date range.
            </div>
          ) : (
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={registrationTrend}>
                  <defs>
                    <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#171724', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, fontSize: 12 }} />
                  <Area type="monotone" dataKey="count" stroke="#8B5CF6" fillOpacity={1} fill="url(#regGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Lower Detail Grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Top Categories */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Top Categories</h3>
          {topCategories.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] py-6">No genres assigned yet.</p>
          ) : (
            <div className="space-y-2.5">
              {topCategories.map((c) => {
                const maxCount = topCategories[0]?.count || 1;
                return (
                  <div key={c.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#D4D4E4]">{c.name}</span>
                      <span className="text-[#8D8DA6] tabular-nums">{c.count} titles</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${Math.round((c.count / maxCount) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Most Requested */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Most Requested</h3>
          {mostRequested.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] py-6">No movie requests submitted yet.</p>
          ) : (
            <div className="space-y-2.5">
              {mostRequested.map((r) => (
                <div key={r.requestId} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-white/[0.05] last:border-0">
                  <div className="min-w-0">
                    <p className="text-white font-medium truncate">{r.title}</p>
                    <p className="text-[#707089]">{r.language} · {r.status}</p>
                  </div>
                  <span className="text-[#FCA5A5] font-semibold tabular-nums shrink-0">{r.voteCount || 0} votes</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Most Active Users */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Most Active Viewers</h3>
          {mostActiveUsers.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] py-6">No playback progress recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {mostActiveUsers.map(({ user: u, minutes }) => (
                <div key={u.uid} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-white/[0.05] last:border-0">
                  <span className="text-white truncate">{u.fullName || u.displayName}</span>
                  <span className="text-emerald-300 font-semibold tabular-nums shrink-0">{minutes}m</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Admin Activity */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Recent Activity</h3>
          {logs.length === 0 ? (
            <p className="text-xs text-[#8D8DA6] py-6">No admin logs recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {logs.slice(0, 5).map((l) => (
                <div key={l.id} className="flex items-start justify-between gap-2 text-xs pb-2 border-b border-white/[0.05] last:border-0">
                  <div className="min-w-0">
                    <p className="text-white font-medium truncate">{l.action}</p>
                    <p className="text-[#707089] truncate">{l.details || l.targetType}</p>
                  </div>
                  <span className="text-[#707089] shrink-0">{formatRelativeTime(l.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
